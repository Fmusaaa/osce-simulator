// Ekstraksi teks dan tabel dari PDF/PPTX/teks di browser, plus penyusun draf station tanpa AI.
import type { Draft, Tipe } from './types'

export interface Halaman { no: number; teks: string; tabel: string[][][] }
export interface Ekstraksi { file: string; halaman: Halaman[] }

export async function ekstrak(f: File): Promise<Ekstraksi> {
  const n = f.name.toLowerCase()
  if (n.endsWith('.pdf')) return { file: f.name, halaman: await ekstrakPdf(await f.arrayBuffer()) }
  if (n.endsWith('.pptx')) return { file: f.name, halaman: await ekstrakPptx(await f.arrayBuffer()) }
  if (n.endsWith('.ppt')) throw new Error('Format .ppt lama tidak didukung; simpan ulang sebagai .pptx atau PDF.')
  const t = await f.text()
  return { file: f.name, halaman: [{ no: 1, teks: t, tabel: tabelDariTeks(t) }] }
}

/** Kelompokkan item teks PDF per baris (y), lalu pecah sel bila jarak x besar; ≥2 baris berturut dengan ≥3 sel = tabel. */
export function barisKeTabel(rows: { cells: string[] }[]) {
  const tabel: string[][][] = []; let cur: string[][] = []
  for (const r of rows) {
    if (r.cells.length >= 3) cur.push(r.cells)
    else { if (cur.length >= 2) tabel.push(cur); cur = [] }
  }
  if (cur.length >= 2) tabel.push(cur)
  return tabel
}
async function ekstrakPdf(buf: ArrayBuffer): Promise<Halaman[]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const doc = await pdfjs.getDocument({ data: buf }).promise
  const out: Halaman[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const c = await (await doc.getPage(p)).getTextContent()
    const items = (c.items as any[]).filter(i => i.str?.trim()).map(i => ({ s: i.str as string, x: i.transform[4] as number, y: i.transform[5] as number, w: (i.width as number) || 0 }))
    items.sort((a, b) => b.y - a.y || a.x - b.x)
    const lines: { y: number; it: typeof items }[] = []
    for (const it of items) { const l = lines.find(l => Math.abs(l.y - it.y) < 3); if (l) l.it.push(it); else lines.push({ y: it.y, it: [it] }) }
    const rows = lines.map(l => {
      const it = l.it.sort((a, b) => a.x - b.x); const cells: string[] = []; let cur = '', lastEnd = -1e9
      for (const i of it) { if (cur && i.x - lastEnd > 7) { cells.push(cur.trim()); cur = '' } cur += (cur ? ' ' : '') + i.s; lastEnd = i.x + i.w }
      if (cur) cells.push(cur.trim())
      return { cells }
    })
    out.push({ no: p, teks: rows.map(r => r.cells.join('  ')).join('\n'), tabel: barisKeTabel(rows) })
  }
  return out
}
async function ekstrakPptx(buf: ArrayBuffer): Promise<Halaman[]> {
  const JSZip = (await import('jszip')).default
  const z = await JSZip.loadAsync(buf)
  const slides = Object.keys(z.files).filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
  const out: Halaman[] = []
  for (const [i, k] of slides.entries()) {
    const doc = new DOMParser().parseFromString(await z.files[k].async('string'), 'application/xml')
    const txt = (el: Element) => Array.from(el.getElementsByTagName('a:t')).map(e => e.textContent).join('')
    const tabel: string[][][] = Array.from(doc.getElementsByTagName('a:tbl')).map(t => Array.from(t.getElementsByTagName('a:tr')).map(r => Array.from(r.getElementsByTagName('a:tc')).map(c => txt(c).trim())))
    const paras = Array.from(doc.getElementsByTagName('a:p')).filter(p => !p.closest?.('a\\:tbl')).map(txt).filter(t => t.trim())
    out.push({ no: i + 1, teks: paras.join('\n'), tabel })
  }
  return out
}
export function tabelDariTeks(t: string) {
  const rows = t.split('\n').map(l => ({ cells: l.includes('\t') ? l.split('\t').map(s => s.trim()) : l.includes('|') ? l.split('|').map(s => s.trim()).filter(Boolean) : [l] }))
  return barisKeTabel(rows)
}
export const teksUntukAI = (e: Ekstraksi) => e.halaman.map(h => `[Hal ${h.no}]\n${h.teks}${h.tabel.map(t => '\n[Tabel]\n' + t.map(r => r.join(' | ')).join('\n')).join('')}`).join('\n\n')

const tebakTipe = (s: string): Tipe => /anamnes/i.test(s) ? 'anamnesis' : /resep|kalori|hitung/i.test(s) ? 'resep' : /edukasi|konseling|komunikasi|berita/i.test(s) ? 'komunikasi' : /pemeriksaan|periksa|refleks|palpasi/i.test(s) ? 'pemeriksaan' : 'prosedur'
/** Penyusun tanpa AI: cari blok daftar bernomor (atau tabel ceklis) yang diawali judul CEKLIS/DAFTAR TILIK/PENUNTUN. */
export function draftOtomatis(e: Ekstraksi, modul: string): Draft[] {
  const out: Draft[] = []
  const HEAD = /(ceklis|ceklist|checklist|daftar tilik|penuntun|aspek yang dinilai)/i
  e.halaman.forEach(h => {
    const lines = h.teks.split('\n').map(l => l.trim()).filter(Boolean)
    for (let i = 0; i < lines.length; i++) {
      if (!HEAD.test(lines[i])) continue
      const judul = lines[i].replace(HEAD, '').replace(/^[\s:–-]+/, '').trim() || lines[i - 1] || 'Keterampilan dari ' + e.file
      const items: string[] = []
      for (let j = i + 1; j < lines.length; j++) {
        const m = lines[j].match(/^(\d{1,2})\s*[.)]\s*(.+?)(\s+[0-2](\s+[0-2]){1,2})?$/)
        if (m) items.push(m[2].trim())
        else if (items.length && !/^(no\b|skor|nilai|aspek|total|keterangan)/i.test(lines[j]) && lines[j].length > 3 && !HEAD.test(lines[j])) items[items.length - 1] += ' ' + lines[j]
        if (HEAD.test(lines[j])) break
      }
      for (const t of h.tabel) for (const r of t) { const c = r.find(x => x.length > 8 && !/^\d+$/.test(x)); if (c && /^\d/.test(r[0] || '') && !items.includes(c)) items.push(c) }
      if (items.length >= 3) out.push(blank(e.file, modul, judul, items, `${h.no}`, lines[i]))
    }
  })
  return out
}
export function blank(file: string, modul: string, nama: string, checklist: string[], halaman: string, kutipan: string): Draft {
  return {
    id: 'dr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), dibuat: Date.now(), file, modul,
    nama: nama.slice(0, 80), tipe: tebakTipe(nama), deskripsi: '', checklist,
    kasus: { instruksi: 'Lakukan ' + nama.toLowerCase() + ' pada pasien {pasien}.', jk: 'P', usia: 30, fakta: [], temuan: [] },
    kunci: {}, materi: [{ file, halaman, kutipan: kutipan.slice(0, 140) }], cekCeklis: false, cekKasus: false, verifikator: '', asal: 'otomatis',
  }
}
