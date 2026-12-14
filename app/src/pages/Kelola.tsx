import { ArrowDown, ArrowUp, FileUp, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { BASE, MODULS } from '../store'
import type { CheckItem, Station, Tipe } from '../types'
import { PageHead, TIPE_LABEL, go, useStore } from '../ui'

const KATS = ['Pembukaan & penutupan', 'Komunikasi & persetujuan', 'Anamnesis', 'Pemeriksaan fisik', 'Teknik prosedur', 'Keselamatan & PPI', 'Penalaran klinis & interpretasi', 'Edukasi & penyampaian hasil']

export function KelolaList() {
  const s = useStore()
  return (
    <div>
      <PageHead title="Kelola data" sub="Edit modul, kasus, ceklis, bobot, durasi dan critical error. Perubahan hanya untuk akun Anda." />
      {MODULS.map(m => (
        <div key={m.id} className="mb-4">
          <h2 className="mb-2 text-sm font-semibold text-navy-900">{m.nama} · {m.judul}</h2>
          <div className="card divide-y divide-slate-100">
            {s.stations().filter(x => x.modul === m.id).map(x => (
              <a key={x.id} href={'#/kelola/' + x.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-slate-50">
                <span className="text-slate-800">{x.no}. {x.nama}</span>
                <span className="flex gap-1.5">{x.kasusSumber === 'latihan' && <span className="chip bg-amber-50 text-amber-700">kasus latihan</span>}{x.diedit && <span className="chip bg-navy-50 text-navy-700">diedit</span>}<span className="chip bg-slate-100 text-slate-600">{x.checklist.length} butir</span></span>
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

async function fileText(f: File): Promise<string> {
  const n = f.name.toLowerCase()
  if (n.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist')
    const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    pdfjs.GlobalWorkerOptions.workerSrc = worker
    const doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise
    let out = ''
    for (let p = 1; p <= doc.numPages; p++) {
      const c = await (await doc.getPage(p)).getTextContent()
      let line = '', lastY: number | null = null
      for (const it of c.items as any[]) { const y = it.transform?.[5]; if (lastY != null && Math.abs(y - lastY) > 2) { out += line.trim() + '\n'; line = '' } line += it.str + ' '; lastY = y }
      out += line.trim() + '\n\n'
    }
    return out
  }
  if (n.endsWith('.pptx')) {
    const JSZip = (await import('jszip')).default
    const z = await JSZip.loadAsync(await f.arrayBuffer())
    const slides = Object.keys(z.files).filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
    let out = ''
    for (const k of slides) {
      const xml = await z.files[k].async('string')
      const doc = new DOMParser().parseFromString(xml, 'application/xml')
      doc.querySelectorAll('p').forEach(p => { const t = Array.from(p.getElementsByTagName('a:t')).map(e => e.textContent).join(''); if (t.trim()) out += t.trim() + '\n' })
      out += '\n'
    }
    return out
  }
  return await f.text()
}
function parseItems(t: string, sid: string): CheckItem[] {
  const lines = t.split('\n').map(l => l.trim()).filter(Boolean)
  const items: string[] = []
  for (const l of lines) {
    const m = l.match(/^(\d{1,2})\s*[.)\\]+\s*(.+)$/)
    if (m) items.push(m[2])
    else if (items.length && !/^(skor|nilai|no\b|aspek)/i.test(l)) items[items.length - 1] += ' ' + l
  }
  const src = items.length ? items : lines
  return src.map((x, i) => ({ id: `${sid}-u${Date.now().toString(36)}${i}`, t: x.replace(/\s+/g, ' '), kat: 'Teknik prosedur', bobot: 1 }))
}

export function KelolaEdit({ sid }: { sid: string }) {
  const s = useStore(); const cur = s.station(sid)
  const [d, setD] = useState<Station | null>(cur ? structuredClone(cur) : null)
  const [imp, setImp] = useState(''); const [impMsg, setImpMsg] = useState(''); const [saved, setSaved] = useState(''); const [askReset, setAskReset] = useState(false)
  const f = useRef<HTMLInputElement>(null)
  if (!d || !cur) return <p>Station tidak ditemukan.</p>
  const set = (p: Partial<Station>) => { setD({ ...d, ...p }); setSaved('') }
  const setItem = (i: number, p: Partial<CheckItem>) => set({ checklist: d.checklist.map((c, j) => j === i ? { ...c, ...p } : c) })
  const move = (i: number, dir: -1 | 1) => { const a = [...d.checklist]; const j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set({ checklist: a }) }
  const lines = (v: string) => v.split('\n').map(x => x.trim()).filter(Boolean)

  return (
    <div>
      <PageHead title={'Edit: ' + d.nama} sub={`Modul ${d.modul} · skill lab ${d.no}`} back="/kelola"
        right={<div className="flex gap-2">
          {cur.diedit && (askReset
            ? <><button className="btn-danger" onClick={() => { s.resetStation(sid); go('/kelola') }}>Ya, kembalikan</button><button className="btn-ghost" onClick={() => setAskReset(false)}>Batal</button></>
            : <button className="btn-ghost" onClick={() => setAskReset(true)}><RotateCcw size={15} />Kembalikan ke data buku</button>)}
          <button className="btn-accent" onClick={() => { s.saveStation(d); setSaved('Tersimpan') }}><Save size={15} />Simpan</button>
        </div>} />
      {saved && <div className="mb-3 rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">{saved}.</div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-3 p-5">
          <div><label className="lbl">Nama skill lab</label><input className="inp" value={d.nama} onChange={e => set({ nama: e.target.value })} /></div>
          <div><label className="lbl">Deskripsi</label><textarea className="inp" rows={2} value={d.deskripsi} onChange={e => set({ deskripsi: e.target.value })} /></div>
          <div className="grid grid-cols-3 gap-2">
            <div><label className="lbl">Jenis</label><select className="inp" value={d.tipe} onChange={e => set({ tipe: e.target.value as Tipe })}>{Object.entries(TIPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div><label className="lbl">Kesulitan</label><select className="inp" value={d.kesulitan} onChange={e => set({ kesulitan: e.target.value })}>{['Mudah', 'Sedang', 'Sulit'].map(v => <option key={v}>{v}</option>)}</select></div>
            <div><label className="lbl">Durasi (menit)</label><input type="number" min={3} max={30} className="inp" value={d.durasi} onChange={e => set({ durasi: Number(e.target.value) || 10 })} /></div>
          </div>
          <div><label className="lbl">Instruksi kandidat</label><textarea className="inp" rows={3} value={d.instruksi} onChange={e => set({ instruksi: e.target.value })} /></div>
          <div><label className="lbl">Identitas pasien</label><input className="inp" value={d.pasien} onChange={e => set({ pasien: e.target.value })} /></div>
          <div><label className="lbl">Fakta kasus (rahasia, satu per baris)</label><textarea className="inp font-mono text-xs" rows={6} value={d.fakta.join('\n')} onChange={e => set({ fakta: lines(e.target.value) })} /></div>
          <div><label className="lbl">Temuan pemeriksaan (satu per baris)</label><textarea className="inp font-mono text-xs" rows={4} value={d.temuan.join('\n')} onChange={e => set({ temuan: lines(e.target.value) })} /></div>
          <div><label className="lbl">Sumber kasus</label><select className="inp" value={d.kasusSumber} onChange={e => set({ kasusSumber: e.target.value as Station['kasusSumber'] })}><option value="buku">Buku panduan</option><option value="dosen">Dari dosen</option><option value="latihan">Kasus latihan (belum divalidasi)</option></select></div>
          <div><label className="lbl">Critical error (satu per baris)</label><textarea className="inp text-sm" rows={4} value={d.criticalErrors.map(c => c.t).join('\n')} onChange={e => set({ criticalErrors: lines(e.target.value).map(t => ({ t, src: d.criticalErrors.find(c => c.t === t)?.src || 'dosen' })) })} /></div>
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <div className="mb-2 flex items-center justify-between"><div className="lbl mb-0">Ceklis ({d.checklist.length} butir · skor maks {d.checklist.reduce((t, c) => t + 2 * c.bobot, 0)})</div>
              <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => set({ checklist: [...d.checklist, { id: `${sid}-u${Date.now().toString(36)}`, t: '', kat: KATS[0], bobot: 1 }] })}><Plus size={13} />Butir</button></div>
            <ol className="space-y-2">
              {d.checklist.map((c, i) => (
                <li key={c.id} className="rounded-lg border border-slate-200 p-2">
                  <div className="flex gap-1.5"><span className="pt-2 text-xs text-slate-400">{i + 1}</span><textarea className="inp text-sm" rows={2} value={c.t} onChange={e => setItem(i, { t: e.target.value })} /></div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-4">
                    <select className="inp w-auto py-1 text-xs" value={c.kat} onChange={e => setItem(i, { kat: e.target.value })}>{KATS.map(k => <option key={k}>{k}</option>)}</select>
                    <label className="flex items-center gap-1 text-xs text-slate-500">Bobot <input type="number" min={0.5} max={5} step={0.5} className="inp w-16 py-1 text-xs" value={c.bobot} onChange={e => setItem(i, { bobot: Number(e.target.value) || 1 })} /></label>
                    <input className="inp w-36 py-1 text-xs" placeholder="Subjudul (opsional)" value={c.sec || ''} onChange={e => setItem(i, { sec: e.target.value || null })} />
                    <span className="ml-auto flex gap-0.5">
                      <button className="rounded p-1 text-slate-400 hover:bg-slate-100" onClick={() => move(i, -1)} aria-label="Naik"><ArrowUp size={14} /></button>
                      <button className="rounded p-1 text-slate-400 hover:bg-slate-100" onClick={() => move(i, 1)} aria-label="Turun"><ArrowDown size={14} /></button>
                      <button className="rounded p-1 text-rose-400 hover:bg-rose-50" onClick={() => set({ checklist: d.checklist.filter((_, j) => j !== i) })} aria-label="Hapus"><Trash2 size={14} /></button>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="card p-5">
            <div className="lbl">Impor ceklis dari PDF / PPTX / teks</div>
            <p className="mb-2 text-xs text-slate-500">Teks diambil di browser Anda. Rapikan dulu (hapus coretan, gabungkan baris), lalu jadikan ceklis. Baris bernomor "1." menjadi butir.</p>
            <button className="btn-ghost" onClick={() => f.current?.click()}><FileUp size={15} />Pilih file</button>
            <input ref={f} type="file" accept=".pdf,.pptx,.txt,.md" className="hidden" onChange={async e => { const fl = e.target.files?.[0]; if (!fl) return; setImpMsg('Membaca ' + fl.name + '…'); try { setImp(await fileText(fl)); setImpMsg('Teks dari ' + fl.name + ' siap dirapikan.') } catch (er: any) { setImpMsg('Gagal membaca file: ' + er.message) } e.target.value = '' }} />
            {impMsg && <p className="mt-2 text-xs text-slate-600">{impMsg}</p>}
            <textarea className="inp mt-2 font-mono text-xs" rows={8} value={imp} onChange={e => setImp(e.target.value)} placeholder={'1. Memberi salam\n2. Menjelaskan tujuan pemeriksaan\n…'} />
            <div className="mt-2 flex flex-wrap gap-2">
              <button className="btn-primary" disabled={!imp.trim()} onClick={() => { const it = parseItems(imp, sid); set({ checklist: it }); setImpMsg(`Ceklis diganti dengan ${it.length} butir. Tekan Simpan untuk menyimpan.`) }}>Ganti ceklis</button>
              <button className="btn-ghost" disabled={!imp.trim()} onClick={() => { const it = parseItems(imp, sid); set({ checklist: [...d.checklist, ...it] }); setImpMsg(`${it.length} butir ditambahkan. Tekan Simpan untuk menyimpan.`) }}>Tambahkan ke ceklis</button>
            </div>
          </div>
          <p className="text-xs text-slate-500">Data awal: {BASE.find(b => b.id === sid)?.sumber}.</p>
        </div>
      </div>
    </div>
  )
}
