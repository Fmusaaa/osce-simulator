// Logika inti tanpa AI: generator kasus, pelacak tindakan, penilaian otomatis berbasis bukti, rubrik.
import type { ActionLog, CheckItem, Domain, Kasus, Kunci, Station, Turn, Variant } from './types'

/* ---------------- RNG deterministik ---------------- */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)]

const NAMA_L = ['Ahmad Fauzi', 'Budi Santoso', 'Slamet Riyadi', 'Agus Prasetyo', 'Rizky Maulana', 'Dimas Saputra', 'Hendra Wijaya', 'Yusuf Hidayat', 'Bambang Sutrisno', 'Fajar Nugroho', 'Ilham Ramadhan', 'Joko Susilo', 'Hasan Basri', 'Rudi Hartono', 'Arif Setiawan']
const NAMA_P = ['Siti Aminah', 'Dewi Lestari', 'Sri Wahyuni', 'Rina Marlina', 'Fitri Handayani', 'Wulan Sari', 'Lina Kurniasih', 'Nur Aisyah', 'Ratna Sari', 'Tari Puspita', 'Anjar Wati', 'Sumiyati', 'Yuni Astuti', 'Eka Pratiwi', 'Indah Permata']
const NAMA_ANAK_L = ['Bima', 'Raka', 'Fadil', 'Arka', 'Dafa']
const NAMA_ANAK_P = ['Nayla', 'Kirana', 'Salsa', 'Aira', 'Zahra']
const KERJA = { muda: ['mahasiswa', 'pelajar', 'karyawan toko'], dewasa: ['karyawan swasta', 'pedagang', 'guru', 'petani', 'buruh pabrik', 'ibu rumah tangga', 'pegawai negeri', 'sopir'], tua: ['pensiunan', 'petani', 'pedagang', 'ibu rumah tangga'] }

export function sapaanDari(jk: 'L' | 'P', usia: number) { return usia < 12 ? 'An.' : jk === 'L' ? 'Tn.' : usia < 25 ? 'Nn.' : 'Ny.' }

/** Bangun kasus untuk satu percobaan: data klinis dari varian, identitas diacak (seed tersimpan agar dapat diulang). */
export function buatKasus(st: Station, v: Variant, seed: number): Kasus {
  const r = rng(seed)
  const [lo, hi] = v.usia
  const usia = lo + Math.floor(r() * (hi - lo + 1))
  const anak = usia < 12
  const nama = v.nama || (anak ? pick(r, v.jk === 'L' ? NAMA_ANAK_L : NAMA_ANAK_P) : pick(r, v.jk === 'L' ? NAMA_L : NAMA_P.filter(n => usia >= 25 || !['Sumiyati'].includes(n))))
  let kerja = ''
  if (Array.isArray(v.kerja)) kerja = pick(r, v.kerja)
  else if (typeof v.kerja === 'string') kerja = v.kerja
  else if (!anak) {
    const pool = usia < 23 ? KERJA.muda : usia >= 60 ? KERJA.tua : KERJA.dewasa
    kerja = pick(r, pool.filter(k => !(v.jk === 'L' && k === 'ibu rumah tangga')))
  }
  const sapaan = sapaanDari(v.jk, usia)
  const label = `${sapaan} ${nama}, ${usia} tahun${kerja ? ', ' + kerja : ''}`
  const idx = st.kasus.findIndex(x => x.id === v.id)
  return {
    vid: v.id, seed, src: v.src, catatan: v.catatan, nama, sapaan, jk: v.jk, usia, kerja, karakter: v.karakter, label,
    instruksi: v.instruksi.replace(/\{pasien\}/g, label) + (idx >= 0 ? '' : ''),
    fakta: v.fakta, temuan: v.temuan, penunjang: v.penunjang, kunci: v.kunci,
  }
}
/** Pilih varian berikutnya: hindari varian yang dipakai pada percobaan terakhir bila ada pilihan lain. */
export function pilihVarian(st: Station, terakhir: string[], seed: number): Variant {
  const r = rng(seed ^ 0x9e3779b9)
  const belum = st.kasus.filter(v => !terakhir.includes(v.id))
  const pool = belum.length ? belum : st.kasus.filter(v => v.id !== terakhir[terakhir.length - 1])
  return pick(r, pool.length ? pool : st.kasus)
}
export const varianLabel = (st: Station, vid: string) => { const i = st.kasus.findIndex(v => v.id === vid); return i >= 0 ? 'Varian ' + String.fromCharCode(65 + i) : 'Varian ?' }

/* ---------------- Fakta / temuan "topik | isi" ---------------- */
export const splitFakta = (f: string) => { const i = f.indexOf('|'); return i < 0 ? { topik: '', isi: f.trim() } : { topik: f.slice(0, i).trim(), isi: f.slice(i + 1).trim() } }

/* ---------------- Tokenisasi ringan Bahasa Indonesia ---------------- */
const STOP = new Set('atas bawah benar sesuai beberapa kali perlahan segera hati cara baik apa apakah yang dan di ke dari ada sejak berapa bagaimana bapak ibu saya anda kamu pak bu dok dokter ini itu dengan untuk tidak sudah atau juga kah ya mohon boleh tolong lakukan melakukan pada akan kami kita sebelum sesudah setelah saat jika bila lalu kemudian secara serta adalah dapat bisa harus sangat lebih nya pasien'.split(' '))
const SYN: Record<string, string> = { mencuci: 'cuci', mencucikan: 'cuci', dicuci: 'cuci', hygiene: 'cuci', higiene: 'cuci', handrub: 'cuci', sarung: 'sarung', handscoen: 'sarung', glove: 'sarung', salam: 'salam', assalamualaikum: 'salam', selamat: 'salam', perkenalkan: 'kenal', memperkenalkan: 'kenal', nama: 'nama', izin: 'setuju', persetujuan: 'setuju', bersedia: 'setuju', setuju: 'setuju', consent: 'setuju', informed: 'setuju', terimakasih: 'terima', makasih: 'terima', menanyakan: 'tanya', bertanya: 'tanya', keluhan: 'keluh', mengeluh: 'keluh', riwayat: 'riwayat', inspeksi: 'inspeksi', melihat: 'inspeksi', palpasi: 'palpasi', meraba: 'palpasi', perkusi: 'perkusi', menjelaskan: 'jelas', jelaskan: 'jelas', penjelasan: 'jelas', tujuan: 'tujuan', menyampaikan: 'sampai', sampaikan: 'sampai', hasil: 'hasil', interpretasi: 'interpretasi', menginterpretasikan: 'interpretasi', kesimpulan: 'simpul', menyimpulkan: 'simpul', merangkum: 'simpul', resume: 'simpul', umur: 'usia', usia: 'usia', alamat: 'alamat', pekerjaan: 'kerja', bekerja: 'kerja', identitas: 'identitas', torniket: 'torniket', tourniquet: 'torniket', desinfeksi: 'desinfeksi', alkohol: 'desinfeksi', antiseptik: 'desinfeksi', spuit: 'spuit', jarum: 'jarum', label: 'label', identitasnya: 'identitas', refleks: 'refleks', reflek: 'refleks', kaku: 'kaku', kuduk: 'kuduk', demam: 'demam', panas: 'demam', mual: 'mual', muntah: 'muntah', mencret: 'diare', diare: 'diare', obat: 'obat', pengobatan: 'obat', penyakit: 'sakit', sakit: 'sakit', pemasangan: 'pasang', memasang: 'pasang', pasang: 'pasang', dipasang: 'pasang', melepas: 'lepas', melepaskan: 'lepas', dilepas: 'lepas', lepas: 'lepas', membuang: 'buang', dibuang: 'buang', buang: 'buang', menusuk: 'tusuk', ditusukkan: 'tusuk', tusuk: 'tusuk', pungsi: 'tusuk', memeriksa: 'periksa', pemeriksaan: 'periksa', periksa: 'periksa', diperiksa: 'periksa', alergi: 'alergi', keluarga: 'keluarga', imunisasi: 'imunisasi', vaksin: 'imunisasi', kontak: 'kontak', lingkungan: 'lingkungan', bepergian: 'pergi', perjalanan: 'pergi', kejang: 'kejang', batuk: 'batuk', sesak: 'sesak', perdarahan: 'darah', berdarah: 'darah', petekie: 'petekie', bintik: 'petekie', kesempatan: 'kesempatan', edukasi: 'edukasi', menganjurkan: 'edukasi', apd: 'apd', masker: 'masker', goggle: 'apd', spekulum: 'spekulum', litotomi: 'litotomi', kencing: 'kencing', bak: 'kencing', haus: 'haus', lapar: 'lapar', kesemutan: 'kesemutan', menarche: 'menarche', haid: 'haid', menstruasi: 'haid', menyusui: 'menyusui', benjolan: 'benjol', nodul: 'benjol', massa: 'benjol', puting: 'puting', nipple: 'puting', ketiak: 'aksila', aksila: 'aksila', supraklavikula: 'supraklavikula', supraklavikularis: 'supraklavikula' }
export function toks(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9à-ÿ\s]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)).map(w => SYN[w] || w.replace(/^(meng|mem|men|me|ber|di|ter|pe)(?=[a-z]{4,})/, '').replace(/(kan|an|nya|lah)$/, ''))
}
function overlap(a: string[], b: string[]) {
  let n = 0; const used = new Set<number>()
  for (const w of a) { const j = b.findIndex((x, k) => !used.has(k) && (x === w || (x.length >= 5 && w.length >= 5 && (x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5)))))); if (j >= 0) { n++; used.add(j) } }
  return n
}

/* ---------------- Pelacak tindakan (Action Tracking) ---------------- */
const dfCache = new WeakMap<CheckItem[], { tok: string[][]; df: Map<string, number> }>()
function indeks(items: CheckItem[]) {
  let c = dfCache.get(items)
  if (!c) {
    const tok = items.map(i => Array.from(new Set(toks(i.t)))); const df = new Map<string, number>()
    for (const t of tok) for (const w of t) df.set(w, (df.get(w) || 0) + 1)
    c = { tok, df }; dfCache.set(items, c)
  }
  return c
}
const sama = (x: string, w: string) => {
  if (x === w) return true
  const n = Math.min(x.length, w.length); if (n < 4) return false
  const k = Math.max(5, n - 1)
  return (n >= 5 && x.slice(0, k) === w.slice(0, k)) || (n >= 5 && (x.endsWith(w) || w.endsWith(x)))
}
const ROMAWI = (t: string) => (t.match(/\b(iii|ii|iv|i)\b/i)?.[1] || '').toLowerCase()
const WAJIB = new Set(['sampai', 'interpretasi', 'simpul'])
const WAKTU = /\b(sebelum|setelah|sesudah)\b/i
/** Cocokkan satu ucapan/tindakan ke butir ceklis. Bobot kata = 1/df (kata yang muncul di banyak butir, mis. "periksa", dianggap umum). */
export function cocokButir(teks: string, items: CheckItem[]) {
  const tt = toks(teks)
  if (/\?/.test(teks)) tt.push('tanya')
  if (/saya (adalah )?(dokter|dr\.?|mahasiswa|koas|ko-?as)|nama saya/i.test(teks)) tt.push('kenal')
  if (/keluhan apa|ada keluhan|apa (yang )?(dirasa|dikeluhkan)|ada yang bisa (saya )?bantu|kenapa datang|alasan datang/i.test(teks)) tt.push('utama', 'keluh', 'datang')
  if (/pernah (sakit|mengalami|dirawat)|sebelumnya pernah|penyakit dahulu|riwayat (sakit|penyakit)/i.test(teks)) tt.push('riwayat', 'dahulu')
  if (/mimisan|petekie|bintik merah|bab hitam|muntah darah|gusi berdarah/i.test(teks)) tt.push('manifestasi', 'darah')
  if (/kelenjar|kgb|getah bening|limfonodi/i.test(teks)) tt.push('limfonodi', 'kgb')
  if (!tt.length) return [] as string[]
  const { tok, df } = indeks(items)
  const hasil: { id: string; s: number }[] = []
  items.forEach((c, k) => {
    const ct = tok[k]; if (!ct.length) return
    const ri = ROMAWI(c.t), rt = ROMAWI(teks); if (ri && rt && ri !== rt) return
    if (ct.some(w => WAJIB.has(w)) && !tt.some(w => WAJIB.has(w) || w === 'hasil')) return
    let M = 0, T = 0, kuat = 0, n = 0
    for (const w of ct) { const wt = 1 / (df.get(w) || 1); T += wt; if (tt.some(x => sama(x, w))) { M += wt; n++; if (wt >= 0.99 && w.length >= 5) kuat++ } }
    if ((T && M / T >= 0.45 && n >= 1) || kuat >= 1 || (M >= 0.5 && n >= 2) || (M >= 0.35 && n >= 3)) hasil.push({ id: c.id, s: M + M / (T || 1) })
  })
  hasil.sort((a, b) => b.s - a.s)
  return hasil.filter(h => h.s >= hasil[0].s * 0.6).slice(0, 3).map(h => h.id)
}
/** Butir "kembar" yang hanya beda sebelum/setelah (mis. cuci tangan): pilih yang sesuai kata waktu, atau yang belum terpenuhi. */
function pilihKembar(m: string[], items: CheckItem[], sudah: Set<string>, teks: string) {
  const key = (id: string) => items.find(c => c.id === id)!.t.toLowerCase().replace(WAKTU, '').replace(/\s+/g, ' ').trim()
  const grup = new Map<string, string[]>()
  for (const id of m) { const k = key(id); grup.set(k, [...(grup.get(k) || []), id]) }
  const out: string[] = []
  const w = teks.match(WAKTU)?.[1]?.toLowerCase().replace('sesudah', 'setelah')
  for (const ids of grup.values()) {
    if (ids.length === 1) { out.push(ids[0]); continue }
    const byW = w ? ids.find(id => (items.find(c => c.id === id)!.t.toLowerCase().replace('sesudah', 'setelah')).includes(w)) : undefined
    out.push(byW || ids.find(id => !sudah.has(id)) || ids[0])
  }
  return out
}
/** Log tindakan deterministik: setiap ucapan/tindakan kandidat dipetakan ke butir ceklis; butir yang sudah terpenuhi tidak dihitung ulang. */
export function lacakTindakan(tr: Turn[], items: CheckItem[]): ActionLog[] {
  const sudah = new Set<string>(); const log: ActionLog[] = []
  tr.forEach((t, i) => {
    if (t.r !== 'kandidat') return
    const m = pilihKembar(cocokButir(t.t, items), items, sudah, t.t)
    const baru = m.filter(id => !sudah.has(id)); baru.forEach(id => sudah.add(id))
    log.push({ turn: i + 1, t: t.t, items: m, status: m.length === 0 ? 'tidak terkait' : baru.length ? 'benar' : 'ulang', catatan: m.length === 0 ? 'Tidak terhubung ke butir ceklis' : baru.length ? '' : 'Butir sudah terpenuhi sebelumnya, tidak dihitung ulang' })
  })
  return log
}
export function nilaiOtomatis(st: Station, tr: Turn[]) {
  const log = lacakTindakan(tr, st.checklist)
  const scores: Record<string, 0 | 1 | 2> = {}, alasan: Record<string, string> = {}, bukti: Record<string, number[]> = {}
  for (const c of st.checklist) {
    const ev = log.filter(a => a.items.includes(c.id)).map(a => a.turn)
    if (ev.length) { scores[c.id] = 2; bukti[c.id] = ev.slice(0, 3); alasan[c.id] = `Terdeteksi otomatis dari T${ev[0]}; verifikasi kelengkapannya.` }
    else { scores[c.id] = 0; bukti[c.id] = []; alasan[c.id] = 'Tidak tercatat di transkrip.' }
  }
  return { log, scores, alasan, bukti }
}

/* ---------------- Penalaran klinis ---------------- */
export function domainBerlaku(k: Kunci): Domain[] {
  const d: Domain[] = []
  if (k.dx) d.push('dx')
  if (k.dd?.length) d.push('dd')
  if (k.dx && k.alasan?.length) d.push('alasan')
  if (k.interpretasi?.length) d.push('interpretasi')
  if (k.tambahan?.length) d.push('tambahan')
  if (k.tatalaksana?.length) d.push('tatalaksana')
  return d
}
export const kunciTeks = (k: Kunci, d: Domain) => d === 'dx' ? (k.dx || '') : (k[d] || []).join('; ')
export function nilaiPenalaranOtomatis(k: Kunci, lembar: Partial<Record<Domain, string>>) {
  const sc: Partial<Record<Domain, 0 | 1 | 2>> = {}, al: Partial<Record<Domain, string>> = {}
  for (const d of domainBerlaku(k)) {
    const jawab = (lembar[d] || '').trim()
    if (!jawab) { sc[d] = 0; al[d] = 'Tidak diisi.'; continue }
    const poin = d === 'dx' ? [k.dx!] : (k[d] as string[])
    const jt = toks(jawab)
    const kena = poin.filter(p => { const pt = Array.from(new Set(toks(p))).slice(0, 6); return pt.length && overlap(pt, jt) >= Math.max(1, Math.ceil(pt.length * 0.4)) }).length
    const frac = kena / poin.length
    sc[d] = d === 'dx' ? (frac >= 1 ? 2 : jt.length ? 1 : 0) as 0 | 1 | 2 : (frac >= 0.6 ? 2 : kena > 0 ? 1 : 0)
    al[d] = `Cocok otomatis ${kena}/${poin.length} poin kunci; verifikasi.`
  }
  return { sc, al }
}
export function skorPenalaran(k: Kunci, sc: Partial<Record<Domain, number>>) {
  const ds = domainBerlaku(k); if (!ds.length) return null
  return Math.round(ds.reduce((t, d) => t + (sc[d] || 0), 0) / (2 * ds.length) * 1000) / 10
}

/* ---------------- Rubrik ---------------- */
export function hashStr(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return (h >>> 0).toString(36) }
export function rubrikId(st: Station, k: Kunci) {
  return hashStr(JSON.stringify([st.checklist.map(c => [c.id, c.t, c.bobot]), st.criticalErrors.map(c => [c.id, c.definisi]), k]))
}

/* ---------------- Pasien tanpa AI ---------------- */
const MEDIS = /sakit|keluh|rasa|nyeri|riwayat|obat|pernah|ada|demam|batuk|mual|muntah|bab|bak|kencing|makan|tidur|minum|keluarga|berat|kapan|sejak|lama|sering|haid|benjol|alergi|kerja|rokok|alkohol/i
export function pasienLokal(k: Kasus, u: string, riwayat: Record<string, string>) {
  const s = u.toLowerCase().trim()
  const fakta = k.fakta.map(splitFakta)
  if (/^(assalam|selamat|halo|permisi|perkenalkan|saya dokter|nama saya)/.test(s) && !/\?/.test(s)) return { text: 'Iya, dok. ' + (/assalam/.test(s) ? 'Waalaikumsalam.' : 'Selamat siang.'), idx: [] as number[] }
  if (/(nama|identitas)/.test(s) && /(siapa|nama|identitas)/.test(s)) return { text: `Nama saya ${k.nama}, dok.`, idx: [] }
  if (/(umur|usia)/.test(s)) return { text: k.usia < 12 ? `(Pendamping) Anak saya umur ${k.usia} tahun, dok.` : `${k.usia} tahun, dok.`, idx: [] }
  if (/(kerja|pekerjaan)/.test(s) && !fakta.some(f => /kerja/.test(f.topik))) return { text: k.kerja ? `Saya ${k.kerja}, dok.` : 'Belum bekerja, dok.', idx: [] }
  if (/alamat|tinggal di mana/.test(s)) return { text: 'Di daerah sini saja, dok.', idx: [] }
  if (/terima ?kasih|sekian|sudah selesai|cukup/.test(s)) return { text: 'Sama-sama, dok. Terima kasih.', idx: [] }
  if (/(boleh|bersedia|setuju|izin)/.test(s) && /\?|ya|tidak/.test(s)) return { text: 'Iya, boleh, dok.', idx: [] }
  // cocokkan ke satu fakta saja (informasi tidak diberikan sekaligus)
  const qt = toks(u); let best = -1, bs = 0
  fakta.forEach((f, i) => { if (/jawab|tidak tertulis|belum ditanyakan/i.test(f.isi)) return; const sc = overlap(Array.from(new Set(toks(f.topik))), qt) * 2 + overlap(Array.from(new Set(toks(f.isi))), qt); if (sc > bs) { bs = sc; best = i } })
  if (best >= 0) {
    const key = 'f' + best
    if (riwayat[key]) return { text: riwayat[key], idx: [best] }
    const t = fakta[best].isi.replace(/^(Kata [a-z]+: )/i, '') + (/[.!?]$/.test(fakta[best].isi) ? '' : '.')
    riwayat[key] = t; return { text: t, idx: [best] }
  }
  if (MEDIS.test(s)) return { text: 'Tidak ada, dok.', idx: [] }
  return { text: 'Maaf, dok, maksudnya bagaimana ya?', idx: [] }
}
export function temuanLokal(k: Kasus, tindakan: string) {
  const qt = toks(tindakan)
  if (/penunjang|laborator|\blab\b|hasil darah|pemeriksaan darah/i.test(tindakan) && k.penunjang.length) return k.penunjang.join('; ')
  let best = '', bs = 0
  for (const f of k.temuan.map(splitFakta)) { const sc = overlap(Array.from(new Set(toks(f.topik))), qt) * 2 + overlap(Array.from(new Set(toks(f.isi))).slice(0, 6), qt); if (sc > bs) { bs = sc; best = f.isi } }
  return bs >= 2 ? best : 'Dicatat.'
}
/** Fakta mana yang tersentuh oleh pertanyaan kandidat (untuk metrik "fakta tergali"). */
export function faktaTersentuh(k: Kasus, tr: Turn[]) {
  const set = new Set<number>(); const fakta = k.fakta.map(splitFakta)
  for (const t of tr) {
    if (t.r !== 'kandidat' || t.kind !== 'chat') continue
    const qt = toks(t.t)
    fakta.forEach((f, i) => { if (overlap(Array.from(new Set(toks(f.topik))), qt) >= 1) set.add(i) })
  }
  return Array.from(set).sort((a, b) => a - b)
}

/* ---------------- Critical error otomatis (aturan eksplisit, dipakai bila AI tidak tersedia) ---------------- */
export function ceOtomatis(st: Station, tr: Turn[]) {
  const kand = tr.map((t, i) => ({ ...t, n: i + 1 })).filter(t => t.r === 'kandidat')
  const ada = (re: RegExp) => kand.find(t => re.test(t.t.toLowerCase()))
  const out: { id: string; alasan: string }[] = []
  const ids = new Set(st.criticalErrors.map(c => c.id))
  const firstAct = kand.find(t => t.kind === 'tindakan' && !/cuci|sarung|siap|persiap|alat|apd|masker|label|identitas/i.test(t.t))
  const consent = ada(/setuju|izin|bersedia|persetujuan|consent|boleh saya/)
  if (ids.has('ce-km') && kand.length && !ada(/keluh|alasan datang|ada yang bisa|apa yang dirasa|kenapa datang|sakit apa/)) out.push({ id: 'ce-km', alasan: 'Tidak ditemukan pertanyaan keluhan utama di transkrip.' })
  if (ids.has('ce-ic') && firstAct && (!consent || consent.n > firstAct.n)) out.push({ id: 'ce-ic', alasan: `Tindakan T${firstAct.n} dilakukan sebelum ada permintaan persetujuan.` })
  if (ids.has('ce-ppi') && kand.some(t => t.kind === 'tindakan') && !ada(/cuci tangan|hand ?hygiene|handrub|sarung tangan|handscoen/)) out.push({ id: 'ce-ppi', alasan: 'Tidak ada cuci tangan maupun sarung tangan yang tercatat.' })
  if (ids.has('ce-apd') && kand.some(t => t.kind === 'tindakan') && !ada(/apd|masker|n95/)) out.push({ id: 'ce-apd', alasan: 'Tidak ada APD (masker) yang tercatat.' })
  if (ids.has('ce-tanya') && kand.length && !ada(/pertanyaan|bertanya|ada yang ingin|yang belum jelas|ada yang mau ditanyakan/)) out.push({ id: 'ce-tanya', alasan: 'Tidak ada tawaran kepada pasien untuk bertanya.' })
  if (ids.has('ce-pro') && kand.length && !ada(/\bpro\b|pro:|pro\.|untuk an\.|untuk tn\.|untuk ny\./)) out.push({ id: 'ce-pro', alasan: 'Bagian pro (identitas pasien) tidak tercatat pada resep.' })
  if (ids.has('ce-label') && kand.some(t => t.kind === 'tindakan') && !ada(/label|identitas|nama pasien/)) out.push({ id: 'ce-label', alasan: 'Pelabelan identitas spesimen tidak tercatat.' })
  return out
}
