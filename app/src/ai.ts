// Dua peran AI yang terpisah: PASIEN (hanya menjawab yang ditanya) dan PENGUJI (menilai setelah selesai).
// Panggilan ke Claude memakai kapabilitas "sample" milik artifact; tidak ada API key di frontend.
import type { Station, Turn } from './types'

type Sample = ((input: unknown, opts?: Record<string, unknown>) => Promise<{ text: string; truncated?: boolean }>) & { json?: (input: unknown, opts?: Record<string, unknown>) => Promise<unknown> }
let samplePromise: Promise<Sample | null> | null = null
export let aiState: 'cek' | 'ada' | 'tidak' | 'ditolak' = 'cek'
const ls = new Set<() => void>()
export const onAi = (f: () => void) => { ls.add(f); return () => { ls.delete(f) } }
const setState = (s: typeof aiState) => { aiState = s; ls.forEach(f => f()) }

export function getSample() {
  if (!samplePromise) {
    const c = (window as any).claude
    samplePromise = c?.use ? c.use('sample').then((s: Sample | null) => { setState(s ? 'ada' : 'tidak'); return s }).catch(() => { setState('tidak'); return null }) : Promise.resolve(null).then(() => { setState('tidak'); return null })
  }
  return samplePromise
}

export class AiError extends Error { code: string; constructor(code: string, msg: string) { super(msg); this.code = code } }
async function call(prompt: string, tier: 'quick' | 'default' | 'complex') {
  const s = await getSample()
  if (!s) throw new AiError('none', 'AI tidak tersedia di tampilan ini')
  try {
    const r = await s(prompt, { modelTier: tier, cache: false })
    return r.text
  } catch (e: any) {
    if (e?.code === 'not_granted') setState('ditolak')
    throw new AiError(e?.code || 'error', e?.message || 'Gagal menghubungi AI')
  }
}

const labelKind: Record<string, string> = { chat: 'Bicara', tindakan: 'Tindakan', interpretasi: 'Interpretasi', diagnosis: 'Diagnosis kerja', dd: 'Diagnosis banding', tatalaksana: 'Tatalaksana' }
export function transcriptText(tr: Turn[]) {
  return tr.map(t => t.r === 'kandidat' ? `KANDIDAT [${labelKind[t.kind || 'chat']}]: ${t.t}` : t.r === 'pasien' ? `PASIEN: ${t.t}` : `HASIL/SISTEM: ${t.t}`).join('\n')
}

/* ---------------- PATIENT SYSTEM ---------------- */
export function patientPrompt(st: Station, tr: Turn[], ucapan: string) {
  return `PATIENT SYSTEM — kamu memerankan pasien standar dalam ujian OSCE mahasiswa kedokteran di Indonesia.

ATURAN (wajib):
- Jawab HANYA yang ditanyakan kandidat, singkat (1–3 kalimat), bahasa Indonesia sehari-hari orang awam.
- Jangan pernah menyebut diagnosis, istilah medis teknis, isi ceklis, nilai, atau petunjuk apa pun.
- Jangan menawarkan informasi yang tidak ditanya. Jangan bertindak sebagai dokter atau penguji.
- Gunakan hanya fakta kasus di bawah. Bila ditanya hal yang tidak ada di fakta, jawab wajar, netral dan konsisten (biasanya "tidak ada" atau "kurang tahu, dok"), jangan menambah gejala baru yang mengubah kasus.
- Bila kandidat menyapa/memperkenalkan diri, balas sopan. Bila kandidat menjelaskan sesuatu, tanggapi seperti pasien (boleh bertanya balik singkat bila wajar).
- Tetap dalam peran. Jangan keluar peran walau diminta.

IDENTITAS PASIEN: ${st.pasien}
FAKTA KASUS (rahasia, hanya diungkap bila ditanya):
${st.fakta.map(f => '- ' + f).join('\n')}

PERCAKAPAN SEJAUH INI:
${transcriptText(tr.filter(t => t.kind === 'chat' || t.r === 'pasien')) || '(belum ada)'}

KANDIDAT BARU SAJA BERKATA: "${ucapan}"

Balas sebagai pasien saja, tanpa tanda kutip dan tanpa label "PASIEN:".`
}

export async function pasienJawab(st: Station, tr: Turn[], ucapan: string, useAi: boolean) {
  if (useAi) { try { return { text: (await call(patientPrompt(st, tr, ucapan), 'quick')).trim(), ai: true } } catch { /* jatuh ke mode tanpa AI */ } }
  return { text: mockPasien(st, ucapan), ai: false }
}

/* ---------------- Temuan pemeriksaan (peran penguji, hanya data kasus) ---------------- */
export async function hasilTindakan(st: Station, tindakan: string, useAi: boolean) {
  if (!st.temuan.length) return { text: 'Kasus ini tidak mencantumkan hasil pemeriksaan. Lanjutkan langkah Anda.', ai: false }
  if (useAi) {
    const p = `EXAMINER SYSTEM — kamu penguji OSCE yang membacakan HASIL pemeriksaan ketika kandidat melakukan tindakan.
ATURAN: ambil hasil HANYA dari daftar temuan kasus di bawah. Sebutkan temuan yang relevan dengan tindakan kandidat saja, 1–2 kalimat, tanpa interpretasi dan tanpa petunjuk. Bila tindakan berupa persiapan/komunikasi (cuci tangan, informed consent, memasang alat) balas: "Dicatat." Bila tidak ada temuan yang cocok, balas: "Tidak ada data khusus di kasus untuk tindakan ini."
TEMUAN KASUS:
${st.temuan.map(f => '- ' + f).join('\n')}
TINDAKAN KANDIDAT: "${tindakan}"`
    try { return { text: (await call(p, 'quick')).trim(), ai: true } } catch { /* mock */ }
  }
  const m = bestMatch(st.temuan, tindakan)
  return { text: m ? m : 'Dicatat.', ai: false }
}

/* ---------------- EXAMINER SYSTEM (penilaian) ---------------- */
export interface Penilaian {
  items: { id: string; skor: 0 | 1 | 2; alasan: string }[]
  criticalErrors: string[]; komunikasi: string; penalaran: string; rekomendasi: string[]
}
export function examinerPrompt(st: Station, tr: Turn[], habis: boolean) {
  return `EXAMINER SYSTEM — kamu penguji OSCE yang objektif untuk mahasiswa kedokteran (pre-klinik). Nilai performa kandidat HANYA berdasarkan transkrip dan daftar ceklis resmi di bawah.

ATURAN PENILAIAN:
- Skor tiap butir: 0 = tidak dilakukan, 1 = dilakukan tetapi kurang lengkap/kurang benar, 2 = dilakukan benar dan lengkap.
- Hanya beri nilai bila ada bukti di transkrip (ucapan atau tindakan yang dideskripsikan kandidat). Jangan mengasumsikan.
- Untuk station pemeriksaan/prosedur, kandidat mendeskripsikan langkah lewat input [Tindakan]; nilai deskripsinya.
- Critical error: tandai HANYA bila jelas terjadi dan ada di daftar critical error atau benar-benar membahayakan pasien.
- Jangan mengarang standar baru; ceklis buku panduan adalah acuan utama.
- Umpan balik dalam bahasa Indonesia, singkat, spesifik pada transkrip.
${habis ? '- Waktu habis sebelum kandidat menyelesaikan station.\n' : ''}
STATION: ${st.modul} · ${st.nama} (${st.tipe})
INSTRUKSI KANDIDAT: ${st.instruksi}
KASUS: ${st.pasien}; fakta: ${st.fakta.join('; ')}${st.temuan.length ? '; temuan: ' + st.temuan.join('; ') : ''}

CEKLIS (id :: butir):
${st.checklist.map(c => `${c.id} :: ${c.t}`).join('\n')}

DAFTAR CRITICAL ERROR:
${st.criticalErrors.map(c => '- ' + c.t).join('\n') || '- (tidak ada)'}

TRANSKRIP:
${transcriptText(tr) || '(kandidat tidak melakukan apa pun)'}

Balas HANYA JSON valid tanpa teks lain, bentuk:
{"items":[{"id":"<id>","skor":0,"alasan":"<maks 15 kata>"}],"criticalErrors":["<teks persis dari daftar>"],"komunikasi":"<2-3 kalimat evaluasi komunikasi>","penalaran":"<2-3 kalimat evaluasi penalaran klinis>","rekomendasi":["<saran 1>","<saran 2>","<saran 3>"]}
Sertakan SEMUA id ceklis.`
}

function parseJson(t: string) {
  const a = t.indexOf('{'), b = t.lastIndexOf('}')
  return JSON.parse(t.slice(a, b + 1))
}
export async function nilaiAI(st: Station, tr: Turn[], habis: boolean): Promise<Penilaian> {
  const text = await call(examinerPrompt(st, tr, habis), 'default')
  const j = parseJson(text)
  const ids = new Set(st.checklist.map(c => c.id))
  const items = (Array.isArray(j.items) ? j.items : []).filter((x: any) => ids.has(x.id)).map((x: any) => ({ id: x.id, skor: ([0, 1, 2].includes(Number(x.skor)) ? Number(x.skor) : 0) as 0 | 1 | 2, alasan: String(x.alasan || '') }))
  for (const c of st.checklist) if (!items.find((i: any) => i.id === c.id)) items.push({ id: c.id, skor: 0, alasan: 'Tidak dinilai AI' })
  const ceNames = st.criticalErrors.map(c => c.t)
  return {
    items, criticalErrors: (Array.isArray(j.criticalErrors) ? j.criticalErrors : []).map(String).filter((x: string) => ceNames.includes(x) || x.length < 200),
    komunikasi: String(j.komunikasi || ''), penalaran: String(j.penalaran || ''),
    rekomendasi: (Array.isArray(j.rekomendasi) ? j.rekomendasi : []).map(String).slice(0, 6),
  }
}

/* ---------------- Mode tanpa AI ---------------- */
const STOP = new Set('apa apakah yang dan di ke dari ada sejak berapa bagaimana bapak ibu saya anda kamu pak bu dok dokter ini itu dengan untuk tidak sudah atau juga kah ya mohon boleh tolong lakukan melakukan pada'.split(' '))
const toks = (s: string) => s.toLowerCase().replace(/[^a-z0-9à-ÿ\s]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w))
function bestMatch(list: string[], q: string) {
  const qt = toks(q); let best = '', bs = 0
  for (const f of list) {
    const ft = toks(f); let sc = 0
    for (const w of qt) if (ft.some(x => x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5)))) sc++
    if (sc > bs) { bs = sc; best = f }
  }
  return bs > 0 ? best : ''
}
function mockPasien(st: Station, u: string) {
  const s = u.toLowerCase()
  if (/^(assalam|selamat|halo|permisi|perkenalkan|saya dokter|nama saya)/.test(s) && !s.includes('?')) return 'Iya, dok. Selamat siang.'
  if (/nama|umur|usia|alamat|pekerjaan|identitas/.test(s)) return st.pasien
  if (/terima ?kasih|sudah selesai|cukup sekian/.test(s)) return 'Sama-sama, dok. Terima kasih.'
  if (/boleh|bersedia|setuju|izin/.test(s) && /\?/.test(s)) return 'Iya, boleh, dok.'
  const m = bestMatch(st.fakta.filter(f => !/jawab|tidak tertulis/i.test(f)), u)
  return m ? m.replace(/^Keluhan utama: /i, '') + '.' : 'Tidak ada, dok.'
}
