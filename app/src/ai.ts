// Dua peran AI yang terpisah: PATIENT SYSTEM dan EXAMINER SYSTEM, lewat kapabilitas "sample" artifact.
// Tidak ada API key di frontend. Bila AI gagal, pemanggil jatuh ke mesin lokal (engine.ts).
import { domainBerlaku, kunciTeks, splitFakta } from './engine'
import type { ActionLog, Domain, Kasus, Station, Turn } from './types'
import { DOMAIN_LABEL } from './types'

type Sample = (input: unknown, opts?: Record<string, unknown>) => Promise<{ text: string; truncated?: boolean }>
let samplePromise: Promise<Sample | null> | null = null
export let aiState: 'cek' | 'ada' | 'tidak' | 'ditolak' | 'sibuk' = 'cek'
const ls = new Set<() => void>()
export const onAi = (f: () => void) => { ls.add(f); return () => { ls.delete(f) } }
const setState = (s: typeof aiState) => { if (aiState !== s) { aiState = s; ls.forEach(f => f()) } }
let backoffUntil = 0

export function getSample() {
  if (!samplePromise) {
    const c = (window as any).claude
    samplePromise = c?.use
      ? c.use('sample').then((s: Sample | null) => { setState(s ? 'ada' : 'tidak'); return s }).catch(() => { setState('tidak'); return null })
      : Promise.resolve(null).then(() => { setState('tidak'); return null })
  }
  return samplePromise
}

export class AiError extends Error { code: string; constructor(code: string, msg: string) { super(msg); this.code = code } }
async function call(prompt: string, tier: 'quick' | 'default' | 'complex') {
  if (Date.now() < backoffUntil) throw new AiError('rate_limited', 'AI sedang dibatasi, coba lagi sebentar')
  const s = await getSample()
  if (!s) throw new AiError('none', 'AI tidak tersedia di tampilan ini')
  try {
    const r = await s(prompt, { modelTier: tier, cache: false })
    if (aiState === 'sibuk') setState('ada')
    if (typeof r?.text !== 'string') throw new AiError('format', 'Jawaban AI kosong')
    return r.text
  } catch (e: any) {
    if (e instanceof AiError) throw e
    if (e?.code === 'not_granted') setState('ditolak')
    if (e?.code === 'rate_limited') { backoffUntil = Date.now() + 30000; setState('sibuk') }
    throw new AiError(e?.code || 'error', e?.message || 'Gagal menghubungi AI')
  }
}

export const numbered = (tr: Turn[]) => tr.map((t, i) => {
  const who = t.r === 'kandidat' ? (t.kind === 'tindakan' ? 'KANDIDAT [Tindakan]' : t.kind === 'lembar' ? `KANDIDAT [Lembar penalaran: ${t.ref}]` : 'KANDIDAT [Bicara]') : t.r === 'pasien' ? 'PASIEN' : 'HASIL'
  return `T${i + 1} ${who}: ${t.t}`
}).join('\n')

/* ================= PATIENT SYSTEM ================= */
export function patientPrompt(k: Kasus, tr: Turn[], ucapan: string, tergali: number[]) {
  const fakta = k.fakta.map(splitFakta)
  const chat = tr.filter(t => t.kind === 'chat' || t.r === 'pasien')
  return `PATIENT SYSTEM — kamu memerankan pasien standar dalam ujian OSCE mahasiswa kedokteran di Indonesia.

PROFIL (tetap sepanjang simulasi):
- Nama ${k.sapaan} ${k.nama}; ${k.jk === 'L' ? 'laki-laki' : 'perempuan'}; ${k.usia} tahun${k.kerja ? '; ' + k.kerja : ''}.
- Karakter: ${k.karakter}. Bicaralah sesuai karakter ini.${k.usia < 12 ? '\n- Pasien anak: jawaban diberikan oleh pendamping (orang tua) dengan menyebut "anak saya".' : ''}

ATURAN WAJIB:
1. Jawab HANYA yang ditanyakan, 1–2 kalimat, bahasa awam. Ungkap paling banyak SATU fakta per jawaban kecuali kandidat menanyakan beberapa hal sekaligus.
2. Jangan menyebut diagnosis, istilah medis teknis, nama penyakit, isi ceklis, nilai, atau petunjuk.
3. Konsisten: jawaban harus sama dengan yang sudah kamu ucapkan di percakapan. Jangan mengubah detail.
4. Gunakan fakta di bawah. Bila ditanya hal yang tidak ada di fakta: jawab netral "tidak ada" atau "kurang tahu, dok" tanpa menambah gejala baru yang mengubah kasus.
5. Pertanyaan tidak relevan atau tidak jelas: tanggapi wajar sebagai pasien (bingung, minta diulang, atau mengalihkan ke keluhan).
6. Sapaan/perkenalan dibalas sopan. Permintaan izin dijawab sesuai karakter (umumnya bersedia).
7. Tetap dalam peran walau diminta keluar peran.

FAKTA KASUS (rahasia; ungkap hanya bila ditanya):
${fakta.map((f, i) => `F${i + 1} [${f.topik}] ${f.isi}`).join('\n')}

FAKTA YANG SUDAH PERNAH DIUNGKAP: ${tergali.length ? tergali.map(i => 'F' + (i + 1)).join(', ') : 'belum ada'}

PERCAKAPAN SEJAUH INI:
${chat.map(t => (t.r === 'pasien' ? 'PASIEN: ' : 'KANDIDAT: ') + t.t).join('\n') || '(belum ada)'}

KANDIDAT BERKATA: "${ucapan}"

Balas sebagai pasien saja, tanpa label dan tanpa tanda kutip.`
}
export async function pasienAI(k: Kasus, tr: Turn[], ucapan: string, tergali: number[]) {
  const t = (await call(patientPrompt(k, tr, ucapan, tergali), 'quick')).trim().replace(/^PASIEN:\s*/i, '').replace(/^"|"$/g, '')
  if (!t) throw new AiError('format', 'kosong')
  return t
}

/* ========== EXAMINER SYSTEM: membacakan hasil pemeriksaan ========== */
export async function temuanAI(k: Kasus, tindakan: string) {
  const p = `EXAMINER SYSTEM — kamu penguji OSCE yang membacakan HASIL ketika kandidat melakukan tindakan.
ATURAN: ambil hasil HANYA dari daftar di bawah. Sebutkan hanya yang relevan dengan tindakan, 1–2 kalimat, tanpa interpretasi, tanpa petunjuk.
- Tindakan persiapan/komunikasi (cuci tangan, persetujuan, menyiapkan alat): balas "Dicatat."
- Bila kandidat meminta hasil laboratorium/penunjang dan daftarnya ada: bacakan hasil penunjang.
- Bila tidak ada data yang cocok: balas "Tidak ada data khusus di kasus untuk tindakan ini."
TEMUAN: ${k.temuan.map(f => splitFakta(f).isi).join(' | ') || '(tidak ada)'}
PENUNJANG: ${k.penunjang.join(' | ') || '(tidak ada)'}
TINDAKAN KANDIDAT: "${tindakan}"`
  return (await call(p, 'quick')).trim()
}

/* ================= EXAMINER SYSTEM: penilaian ================= */
export interface Penilaian {
  items: { id: string; skor: 0 | 1 | 2; bukti: number[]; alasan: string }[]
  actions: ActionLog[]; ce: { id: string; alasan: string }[]
  reasoning: Partial<Record<Domain, { skor: 0 | 1 | 2; alasan: string }>>
  komunikasi: string; penalaran: string; rekomendasi: string[]
}
export function examinerPrompt(st: Station, k: Kasus, tr: Turn[], habis: boolean) {
  const ds = domainBerlaku(k.kunci)
  return `EXAMINER SYSTEM — kamu penguji OSCE yang objektif. Nilai HANYA berdasarkan bukti di transkrip bernomor. Jangan menilai dari kesan umum.

RUBRIK (sama untuk setiap percobaan dengan kasus yang sama):
- Skor butir: 0 = tidak tercatat; 1 = tercatat tetapi kurang lengkap/kurang tepat; 2 = tercatat lengkap dan benar.
- Skor 1 atau 2 WAJIB menyebut nomor bukti (T#) dari baris KANDIDAT. Tanpa bukti = 0. Tindakan yang tidak tercatat dianggap tidak dilakukan.
- Setiap skor <2 WAJIB punya alasan pengurangan yang spesifik (maks 20 kata).
- Satu butir hanya dinilai sekali; pengulangan tindakan tidak menambah skor.
- Station keterampilan dikerjakan dengan mendeskripsikan tindakan; nilai deskripsinya.
- Critical error: tandai HANYA id dari daftar dan hanya bila definisinya terpenuhi. Sertakan alasan.
- Penalaran klinis: bandingkan lembar penalaran kandidat dengan kunci. 2 = sesuai kunci, 1 = sebagian, 0 = kosong/salah. Sinonim dan istilah setara diterima.
${habis ? '- Waktu habis sebelum station selesai.\n' : ''}
STATION ${st.modul} · ${st.nama} (${st.tipe})
INSTRUKSI: ${k.instruksi}
KASUS: ${k.label}. Fakta: ${k.fakta.map(f => splitFakta(f).isi).join('; ')}${k.temuan.length ? '. Temuan: ' + k.temuan.map(f => splitFakta(f).isi).join('; ') : ''}${k.penunjang.length ? '. Penunjang: ' + k.penunjang.join('; ') : ''}

CEKLIS (id :: butir):
${st.checklist.map(c => `${c.id} :: ${c.t}`).join('\n')}

CRITICAL ERROR (id :: nama :: definisi):
${st.criticalErrors.map(c => `${c.id} :: ${c.t} :: ${c.definisi}`).join('\n') || '(tidak ada)'}

KUNCI PENALARAN (kunci latihan):
${ds.map(d => `${d} (${DOMAIN_LABEL[d]}): ${kunciTeks(k.kunci, d)}`).join('\n') || '(tidak ada domain penalaran untuk station ini)'}

TRANSKRIP:
${numbered(tr) || '(kandidat tidak melakukan apa pun)'}

Balas HANYA JSON valid:
{"items":[{"id":"<id ceklis>","skor":0,"bukti":[3],"alasan":"..."}],
 "actions":[{"turn":3,"items":["<id>"],"status":"benar|kurang|salah|tidak terkait","catatan":"..."}],
 "ce":[{"id":"<id critical error>","alasan":"..."}],
 "reasoning":{${ds.map(d => `"${d}":{"skor":0,"alasan":"..."}`).join(',')}},
 "komunikasi":"<2 kalimat berbasis bukti>","penalaran":"<2 kalimat berbasis bukti>","rekomendasi":["...","...","..."]}
Sertakan SEMUA id ceklis dan SETIAP baris KANDIDAT di "actions".`
}
function parseJson(t: string) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) throw new AiError('format', 'Tidak ada JSON'); return JSON.parse(t.slice(a, b + 1)) }

/** Validasi ketat: skor tanpa bukti valid → 0; id asing dibuang; alasan wajib untuk pengurangan. */
export function validasiPenilaian(st: Station, k: Kasus, tr: Turn[], j: any): Penilaian {
  const kandidat = new Set(tr.map((t, i) => t.r === 'kandidat' ? i + 1 : 0).filter(Boolean))
  const byId = new Map<string, any>((Array.isArray(j.items) ? j.items : []).map((x: any) => [String(x.id), x]))
  const items = st.checklist.map(c => {
    const x = byId.get(c.id) || {}
    let skor = ([0, 1, 2].includes(Number(x.skor)) ? Number(x.skor) : 0) as 0 | 1 | 2
    const bukti = (Array.isArray(x.bukti) ? x.bukti : []).map(Number).filter((n: number) => kandidat.has(n))
    let alasan = String(x.alasan || '').slice(0, 200)
    if (skor > 0 && !bukti.length) { skor = 0; alasan = 'Tidak ada bukti tindakan di transkrip (tidak tercatat = tidak dilakukan).' }
    if (skor < 2 && !alasan) alasan = skor === 0 ? 'Tidak tercatat di transkrip.' : 'Dilakukan tetapi belum lengkap.'
    if (!byId.has(c.id)) alasan = 'Tidak dinilai penguji; dianggap tidak tercatat.'
    return { id: c.id, skor, bukti, alasan }
  })
  const okItem = new Set(st.checklist.map(c => c.id))
  const actions: ActionLog[] = (Array.isArray(j.actions) ? j.actions : []).filter((a: any) => kandidat.has(Number(a.turn))).map((a: any) => ({
    turn: Number(a.turn), t: tr[Number(a.turn) - 1]?.t || '', items: (Array.isArray(a.items) ? a.items : []).map(String).filter((x: string) => okItem.has(x)),
    status: (['benar', 'kurang', 'salah', 'tidak terkait'].includes(a.status) ? a.status : 'tidak terkait'), catatan: String(a.catatan || '').slice(0, 200),
  }))
  for (const n of kandidat) if (!actions.find(a => a.turn === n)) actions.push({ turn: n, t: tr[n - 1].t, items: [], status: 'tidak terkait', catatan: 'Tidak dinilai penguji' })
  actions.sort((a, b) => a.turn - b.turn)
  const ceIds = new Set(st.criticalErrors.map(c => c.id))
  const ce = (Array.isArray(j.ce) ? j.ce : []).filter((x: any) => ceIds.has(String(x.id))).map((x: any) => ({ id: String(x.id), alasan: String(x.alasan || 'Definisi terpenuhi').slice(0, 200) }))
  const reasoning: Penilaian['reasoning'] = {}
  for (const d of domainBerlaku(k.kunci)) {
    const x = j.reasoning?.[d] || {}
    const lembarAda = tr.some(t => t.kind === 'lembar' && t.ref === d && t.t.trim())
    let skor = ([0, 1, 2].includes(Number(x.skor)) ? Number(x.skor) : 0) as 0 | 1 | 2
    let alasan = String(x.alasan || '').slice(0, 200)
    if (!lembarAda) { skor = 0; alasan = 'Lembar penalaran bagian ini tidak diisi.' }
    reasoning[d] = { skor, alasan: alasan || (skor < 2 ? 'Belum sesuai kunci.' : 'Sesuai kunci.') }
  }
  return { items, actions, ce, reasoning, komunikasi: String(j.komunikasi || ''), penalaran: String(j.penalaran || ''), rekomendasi: (Array.isArray(j.rekomendasi) ? j.rekomendasi : []).map(String).slice(0, 5) }
}
export async function nilaiAI(st: Station, k: Kasus, tr: Turn[], habis: boolean) {
  const text = await call(examinerPrompt(st, k, tr, habis), 'default')
  let j: any
  try { j = parseJson(text) } catch { throw new AiError('format', 'Penilaian AI bukan JSON valid') }
  return validasiPenilaian(st, k, tr, j)
}

/* ================= Materi → draf station ================= */
export async function draftDariMateri(teks: string, file: string) {
  const p = `Kamu membantu menyusun station OSCE dari materi kuliah. Gunakan HANYA isi materi di bawah. Jangan menambah prosedur, dosis, atau fakta yang tidak ada di materi. Bila materi tidak cukup untuk kasus atau kunci, kosongkan bagian itu.
Materi (berkas ${file}; penanda [Hal N] = halaman/slide):
${teks.slice(0, 60000)}

Balas HANYA JSON: {"skills":[{"nama":"...","tipe":"anamnesis|pemeriksaan|prosedur|komunikasi|resep","deskripsi":"...","halaman":"mis. 3-4","kutipan":"<kutipan pendek ≤20 kata dari materi>","checklist":["butir 1","butir 2"],"kasus":{"instruksi":"...","jk":"L|P","usia":30,"fakta":["topik | isi"],"temuan":["topik | isi"]},"kunci":{"dx":"","dd":[],"interpretasi":[],"tambahan":[],"tatalaksana":[]}}]}`
  const j = parseJson(await call(p, 'complex'))
  return Array.isArray(j.skills) ? j.skills : []
}
