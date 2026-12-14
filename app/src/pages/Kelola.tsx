import { ArrowDown, ArrowUp, FileUp, Plus, RotateCcw, Save, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { draftDariMateri } from '../ai'
import { blank, draftOtomatis, ekstrak, teksUntukAI, type Ekstraksi } from '../materi'
import { BASE, MODULS } from '../store'
import type { CheckItem, Draft, Kunci, Station, Tipe, Variant } from '../types'
import { PageHead, SRC_CLS, SRC_LABEL, TIPE_LABEL, go, useAiState, useStore } from '../ui'

const KATS = ['Pembukaan & penutupan', 'Komunikasi & persetujuan', 'Anamnesis', 'Pemeriksaan fisik', 'Teknik prosedur', 'Keselamatan & PPI', 'Penalaran klinis & interpretasi', 'Edukasi & penyampaian hasil']
const lines = (v: string) => v.split('\n').map(x => x.trim()).filter(Boolean)

function Tabs({ cur }: { cur: 'station' | 'materi' }) {
  return <div className="mb-4 flex gap-1 rounded-lg bg-slate-100 p-1 text-sm sm:w-80">
    <a href="#/kelola" className={'flex-1 rounded-md px-3 py-1.5 text-center ' + (cur === 'station' ? 'bg-white font-medium shadow-sm' : 'text-slate-600')}>Station</a>
    <a href="#/kelola/materi" className={'flex-1 rounded-md px-3 py-1.5 text-center ' + (cur === 'materi' ? 'bg-white font-medium shadow-sm' : 'text-slate-600')}>Impor materi</a>
  </div>
}

export function KelolaList() {
  const s = useStore()
  return (
    <div>
      <PageHead title="Kelola data" sub="Edit ceklis, bobot, durasi, kasus dan critical error. Perubahan hanya untuk akun Anda." />
      <Tabs cur="station" />
      {MODULS.map(m => { const list = s.stations().filter(x => x.modul === m.id); if (!list.length) return null; return (
        <div key={m.id} className="mb-4">
          <h2 className="mb-2 text-sm font-semibold text-navy-900">{m.nama} · {m.judul}</h2>
          <div className="card divide-y divide-slate-100">
            {list.map(x => (
              <a key={x.id} href={'#/kelola/' + x.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-slate-50">
                <span className="text-slate-800">{x.no}. {x.nama}</span>
                <span className="flex flex-wrap justify-end gap-1.5">{x.custom && <span className="chip bg-sky-50 text-sky-800">dari materi</span>}{x.diedit && <span className="chip bg-navy-50 text-navy-700">diedit</span>}<span className="chip bg-slate-100 text-slate-600">{x.kasus.length} kasus</span><span className="chip bg-slate-100 text-slate-600">{x.checklist.length} butir</span></span>
              </a>
            ))}
          </div>
        </div>) })}
    </div>
  )
}

export function KelolaEdit({ sid }: { sid: string }) {
  const s = useStore(); const cur = s.station(sid)
  const [d, setD] = useState<Station | null>(cur ? structuredClone(cur) : null)
  const [vj, setVj] = useState<string[]>(() => (cur?.kasus || []).map(v => JSON.stringify(v, null, 1)))
  const [err, setErr] = useState(''); const [saved, setSaved] = useState(''); const [askReset, setAskReset] = useState(false)
  if (!d || !cur) return <p>Station tidak ditemukan.</p>
  const set = (p: Partial<Station>) => { setD({ ...d, ...p }); setSaved('') }
  const setItem = (i: number, p: Partial<CheckItem>) => set({ checklist: d.checklist.map((c, j) => j === i ? { ...c, ...p } : c) })
  const move = (i: number, dir: -1 | 1) => { const a = [...d.checklist]; const j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set({ checklist: a }) }
  function simpan() {
    const kasus: Variant[] = []
    for (const [i, t] of vj.entries()) {
      try { const v = JSON.parse(t); if (!v.id || !v.instruksi || !Array.isArray(v.fakta) || !Array.isArray(v.usia)) throw new Error('wajib ada id, instruksi, fakta[], usia[min,maks]'); kasus.push({ temuan: [], penunjang: [], kunci: {}, karakter: 'kooperatif', kerja: null, jk: 'P', src: 'dosen', ...v }) }
      catch (e: any) { setErr(`Varian ${String.fromCharCode(65 + i)} tidak valid: ${e.message}`); return }
    }
    if (!kasus.length) { setErr('Minimal satu varian kasus.'); return }
    if (d!.checklist.some(c => !c.t.trim())) { setErr('Ada butir ceklis kosong.'); return }
    setErr(''); s.saveStation({ ...d!, kasus }); setSaved('Tersimpan')
  }
  return (
    <div>
      <PageHead title={'Edit: ' + d.nama} sub={`Modul ${d.modul} · skill lab ${d.no}`} back="/kelola"
        right={<div className="flex flex-wrap gap-2">
          {cur.custom ? (askReset ? <><button className="btn-danger" onClick={() => { s.deleteCustom(sid); go('/kelola') }}>Ya, hapus station</button><button className="btn-ghost" onClick={() => setAskReset(false)}>Batal</button></> : <button className="btn-ghost" onClick={() => setAskReset(true)}><Trash2 size={15} />Hapus station</button>)
            : cur.diedit && (askReset ? <><button className="btn-danger" onClick={() => { s.resetStation(sid); go('/kelola') }}>Ya, kembalikan</button><button className="btn-ghost" onClick={() => setAskReset(false)}>Batal</button></> : <button className="btn-ghost" onClick={() => setAskReset(true)}><RotateCcw size={15} />Kembalikan ke data awal</button>)}
          <button className="btn-accent" onClick={simpan}><Save size={15} />Simpan</button>
        </div>} />
      {saved && <div className="mb-3 rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">{saved}. Percobaan berikutnya memakai rubrik baru; riwayat lama tetap tersimpan.</div>}
      {err && <div className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{err}</div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="card space-y-3 p-5">
            <div><label className="lbl">Nama skill lab</label><input className="inp" value={d.nama} onChange={e => set({ nama: e.target.value })} /></div>
            <div><label className="lbl">Deskripsi</label><textarea className="inp" rows={2} value={d.deskripsi} onChange={e => set({ deskripsi: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-2">
              <div><label className="lbl">Jenis</label><select className="inp" value={d.tipe} onChange={e => set({ tipe: e.target.value as Tipe })}>{Object.entries(TIPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div><label className="lbl">Kesulitan</label><select className="inp" value={d.kesulitan} onChange={e => set({ kesulitan: e.target.value })}>{['Mudah', 'Sedang', 'Sulit'].map(v => <option key={v}>{v}</option>)}</select></div>
              <div><label className="lbl">Durasi (menit)</label><input type="number" min={3} max={30} className="inp" value={d.durasi} onChange={e => set({ durasi: Number(e.target.value) || 10 })} /></div>
            </div>
            <div><label className="lbl">Critical error (satu per baris: nama | definisi eksplisit)</label>
              <textarea className="inp text-sm" rows={4} value={d.criticalErrors.map(c => `${c.t} | ${c.definisi}`).join('\n')} onChange={e => set({ criticalErrors: lines(e.target.value).map((l, i) => { const [t, ...rest] = l.split('|'); const old = d.criticalErrors.find(c => c.t === t.trim()); return { id: old?.id || 'ce-u' + i, t: t.trim(), definisi: rest.join('|').trim() || t.trim(), src: old?.src || 'dosen' } }) })} /></div>
          </div>
          <div className="card space-y-3 p-5">
            <div className="flex items-center justify-between"><div className="lbl mb-0">Varian kasus ({vj.length})</div><button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => setVj([...vj, JSON.stringify({ id: d.id + '-' + String.fromCharCode(65 + vj.length), src: 'dosen', jk: 'P', usia: [25, 40], kerja: null, karakter: 'kooperatif', instruksi: 'Lakukan … pada {pasien}.', fakta: ['keluhan utama | …'], temuan: [], penunjang: [], kunci: {} }, null, 1)])}><Plus size={13} />Varian</button></div>
            <p className="text-xs text-slate-500">Format JSON. fakta/temuan: "topik | isi". {'{pasien}'} diganti identitas acak. src: buku, dosen, atau latihan. kunci: dx, dd[], alasan[], interpretasi[], tambahan[], tatalaksana[].</p>
            {vj.map((t, i) => (
              <div key={i}><div className="mb-1 flex items-center justify-between"><span className="text-xs font-semibold text-slate-600">Varian {String.fromCharCode(65 + i)} {(() => { try { const v = JSON.parse(t); return <span className={'chip ml-1 ' + (SRC_CLS[v.src] || '')}>{SRC_LABEL[v.src] || v.src}</span> } catch { return <span className="chip ml-1 bg-rose-50 text-rose-700">JSON tidak valid</span> } })()}</span>
                {vj.length > 1 && <button className="text-xs text-rose-600 hover:underline" onClick={() => setVj(vj.filter((_, j) => j !== i))}>hapus</button>}</div>
                <textarea className="inp font-mono text-[11px]" rows={8} value={t} onChange={e => setVj(vj.map((z, j) => j === i ? e.target.value : z))} /></div>
            ))}
          </div>
        </div>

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
                    <button className="rounded p-1 text-rose-400 hover:bg-rose-50" onClick={() => set({ checklist: d.checklist.filter((_, j) => j !== i) })} aria-label="Hapus butir"><Trash2 size={14} /></button>
                  </span>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-slate-500">Data awal: {BASE.find(b => b.id === sid)?.sumber || d.sumber}. Untuk mengganti ceklis dari PDF/PPTX, pakai tab Impor materi.</p>
        </div>
      </div>
    </div>
  )
}

/* ======================= Impor materi ======================= */
export function Materi() {
  const s = useStore(); const ai = useAiState()
  const [ex, setEx] = useState<Ekstraksi | null>(null)
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const [modul, setModul] = useState('materi')
  const f = useRef<HTMLInputElement>(null)
  async function pilih(fl: File) {
    setBusy(true); setMsg('Membaca ' + fl.name + '…')
    try { const e = await ekstrak(fl); setEx(e); setMsg(`Terbaca ${e.halaman.length} halaman/slide, ${e.halaman.reduce((t, h) => t + h.tabel.length, 0)} tabel.`) }
    catch (er: any) { setMsg('Gagal membaca: ' + er.message) } finally { setBusy(false) }
  }
  async function susun(pakaiAI: boolean) {
    if (!ex) return
    setBusy(true)
    try {
      let ds: Draft[] = []
      if (pakaiAI) {
        try {
          const sk = await draftDariMateri(teksUntukAI(ex), ex.file)
          ds = sk.filter((k: any) => Array.isArray(k.checklist) && k.checklist.length).map((k: any) => {
            const d = blank(ex.file, modul, String(k.nama || 'Keterampilan'), k.checklist.map(String), String(k.halaman || '?'), String(k.kutipan || ''))
            d.asal = 'ai'; d.tipe = (['anamnesis', 'pemeriksaan', 'prosedur', 'komunikasi', 'resep'].includes(k.tipe) ? k.tipe : d.tipe); d.deskripsi = String(k.deskripsi || '')
            if (k.kasus) d.kasus = { instruksi: String(k.kasus.instruksi || d.kasus.instruksi), jk: k.kasus.jk === 'L' ? 'L' : 'P', usia: Number(k.kasus.usia) || 30, fakta: (k.kasus.fakta || []).map(String), temuan: (k.kasus.temuan || []).map(String) }
            if (k.kunci) d.kunci = { dx: k.kunci.dx || undefined, dd: k.kunci.dd || [], interpretasi: k.kunci.interpretasi || [], tambahan: k.kunci.tambahan || [], tatalaksana: k.kunci.tatalaksana || [] }
            return d
          })
        } catch (e: any) { setMsg('AI gagal (' + (e.code || e.message) + '); memakai penyusun otomatis.'); ds = draftOtomatis(ex, modul) }
      } else ds = draftOtomatis(ex, modul)
      ds.forEach(d => s.saveDraft(d))
      setMsg(ds.length ? `${ds.length} draf dibuat. Verifikasi setiap draf sebelum dipublikasikan.` : 'Tidak menemukan daftar ceklis bernomor. Coba susun dengan AI atau buat draf manual.')
    } finally { setBusy(false) }
  }
  return (
    <div>
      <PageHead title="Impor materi" sub="PDF atau PPTX → teks & tabel → draf station → verifikasi manusia → publikasi." />
      <Tabs cur="materi" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-3 p-5">
          <div className="lbl">1 · Pilih berkas</div>
          <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy} onClick={() => f.current?.click()}><FileUp size={15} />Pilih PDF / PPTX / TXT</button>
            <select className="inp w-auto" value={modul} onChange={e => setModul(e.target.value)} aria-label="Modul tujuan">{MODULS.map(m => <option key={m.id} value={m.id}>Tujuan: {m.nama}</option>)}</select></div>
          <input ref={f} data-testid="file-materi" type="file" accept=".pdf,.pptx,.txt,.md" className="hidden" onChange={e => { const fl = e.target.files?.[0]; if (fl) pilih(fl); e.target.value = '' }} />
          {msg && <p className="text-sm text-slate-600" data-testid="materi-msg">{msg}</p>}
          {ex && <>
            <div className="lbl mt-2">2 · Susun keterampilan</div>
            <div className="flex flex-wrap gap-2">
              <button className="btn-accent" disabled={busy || ai !== 'ada'} onClick={() => susun(true)}><Sparkles size={15} />Susun dengan AI</button>
              <button className="btn-ghost" disabled={busy} onClick={() => susun(false)}><Wand2 size={15} />Susun otomatis (tanpa AI)</button>
              <button className="btn-ghost" disabled={busy} onClick={() => s.saveDraft(blank(ex.file, modul, 'Keterampilan baru', [], '?', ''))}><Plus size={15} />Draf kosong</button>
            </div>
            {ai !== 'ada' && <p className="text-xs text-slate-500">AI tidak tersedia; penyusun otomatis mencari blok "Ceklis/Daftar tilik" bernomor.</p>}
          </>}
        </div>
        <div className="card max-h-[28rem] overflow-y-auto p-5">
          <div className="lbl">Hasil ekstraksi</div>
          {ex ? ex.halaman.map(h => (
            <div key={h.no} className="mb-3 border-b border-slate-100 pb-3 last:border-0">
              <div className="text-xs font-semibold text-teal-700">Hal {h.no}</div>
              <pre className="whitespace-pre-wrap text-xs text-slate-700">{h.teks.slice(0, 1500)}{h.teks.length > 1500 ? '…' : ''}</pre>
              {h.tabel.map((t, i) => <table key={i} className="mt-2 w-full border text-[11px]" data-testid="tabel-ekstrak"><tbody>{t.map((r, j) => <tr key={j} className="border-t">{r.map((c, q) => <td key={q} className="border-l px-1 py-0.5">{c}</td>)}</tr>)}</tbody></table>)}
            </div>)) : <p className="text-sm text-slate-500">Belum ada berkas.</p>}
        </div>
      </div>

      <h2 className="mb-2 mt-6 font-semibold text-navy-900">Draf menunggu verifikasi ({s.drafts().length})</h2>
      <div className="space-y-4">{s.drafts().map(d => <DraftCard key={d.id} d={d} />)}</div>
    </div>
  )
}

function DraftCard({ d: d0 }: { d: Draft }) {
  const s = useStore()
  const [d, setD] = useState(d0); const [ok, setOk] = useState('')
  const set = (p: Partial<Draft>) => setD({ ...d, ...p, cekCeklis: 'checklist' in p ? false : (p.cekCeklis ?? d.cekCeklis), cekKasus: ('kasus' in p || 'kunci' in p) ? false : (p.cekKasus ?? d.cekKasus) })
  const siap = d.cekCeklis && d.cekKasus && d.verifikator.trim().length >= 2 && d.checklist.length >= 3 && d.nama.trim()
  function publikasi() {
    const tpl = BASE.find(b => b.tipe === d.tipe) || BASE[0]
    const n = s.stations().filter(x => x.modul === d.modul).length + 1
    const id = 'mt-' + d.id
    const k: Kunci = Object.fromEntries(Object.entries(d.kunci).filter(([, v]) => Array.isArray(v) ? v.length : v)) as Kunci
    const st: Station = {
      id, modul: d.modul, no: n, nama: d.nama.trim(), tipe: d.tipe, deskripsi: d.deskripsi || `Station dari materi ${d.file}.`, kesulitan: 'Sedang', durasi: 10,
      sumber: `${d.file}, hlm. ${d.materi.map(m => m.halaman).join(', ')} (diverifikasi oleh ${d.verifikator.trim()})`, catatanSumber: null,
      checklist: d.checklist.map((t, i) => ({ id: `${id}-c${i + 1}`, t, kat: tpl.checklist[0]?.kat || 'Teknik prosedur', bobot: 1 })),
      criticalErrors: tpl.criticalErrors.map(c => ({ ...c })),
      kasus: [{ id: id + '-A', src: 'materi', jk: d.kasus.jk, usia: [d.kasus.usia, d.kasus.usia], kerja: null, karakter: 'kooperatif', instruksi: d.kasus.instruksi.includes('{pasien}') ? d.kasus.instruksi : d.kasus.instruksi + ' Pasien: {pasien}.', fakta: d.kasus.fakta, temuan: d.kasus.temuan, penunjang: [], kunci: k, catatan: 'Kasus dari materi impor, diverifikasi pengguna.' }],
      video: [], materi: d.materi, custom: true,
    }
    s.saveStation(st); s.deleteDraft(d.id); setOk(st.id)
  }
  if (ok) return null
  return (
    <div className="card p-5" data-testid="draft">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><span className="chip bg-amber-50 text-amber-800">Draf · belum dipublikasikan</span><span className="chip bg-slate-100 text-slate-600">{d.asal === 'ai' ? 'disusun AI' : 'disusun otomatis'}</span></div>
        <div className="flex gap-2"><button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => s.saveDraft(d)}>Simpan draf</button><button className="btn-ghost px-2.5 py-1 text-xs text-rose-600" onClick={() => s.deleteDraft(d.id)}>Buang</button></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <div><label className="lbl">Nama</label><input className="inp" value={d.nama} onChange={e => set({ nama: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="lbl">Jenis</label><select className="inp" value={d.tipe} onChange={e => set({ tipe: e.target.value as Tipe })}>{Object.entries(TIPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div><label className="lbl">Modul</label><select className="inp" value={d.modul} onChange={e => set({ modul: e.target.value })}>{MODULS.map(m => <option key={m.id} value={m.id}>{m.nama}</option>)}</select></div>
          </div>
          <div><label className="lbl">Sumber</label>{d.materi.map((m, i) => <p key={i} className="text-xs text-slate-600">{m.file}, hlm. {m.halaman}{m.kutipan ? ` — "${m.kutipan}"` : ''}</p>)}</div>
          <div><label className="lbl">Ceklis (satu per baris)</label><textarea className="inp text-sm" rows={8} value={d.checklist.join('\n')} onChange={e => set({ checklist: lines(e.target.value) })} /></div>
        </div>
        <div className="space-y-2">
          <div><label className="lbl">Instruksi kasus ({'{pasien}'} = identitas acak)</label><textarea className="inp text-sm" rows={2} value={d.kasus.instruksi} onChange={e => set({ kasus: { ...d.kasus, instruksi: e.target.value } })} /></div>
          <div className="grid grid-cols-2 gap-2"><div><label className="lbl">JK</label><select className="inp" value={d.kasus.jk} onChange={e => set({ kasus: { ...d.kasus, jk: e.target.value as 'L' | 'P' } })}><option value="P">Perempuan</option><option value="L">Laki-laki</option></select></div><div><label className="lbl">Usia</label><input type="number" className="inp" value={d.kasus.usia} onChange={e => set({ kasus: { ...d.kasus, usia: Number(e.target.value) || 30 } })} /></div></div>
          <div><label className="lbl">Fakta pasien (topik | isi)</label><textarea className="inp text-xs" rows={3} value={d.kasus.fakta.join('\n')} onChange={e => set({ kasus: { ...d.kasus, fakta: lines(e.target.value) } })} /></div>
          <div><label className="lbl">Temuan (topik | isi)</label><textarea className="inp text-xs" rows={2} value={d.kasus.temuan.join('\n')} onChange={e => set({ kasus: { ...d.kasus, temuan: lines(e.target.value) } })} /></div>
          <div><label className="lbl">Kunci: diagnosis kerja / interpretasi (satu per baris)</label><textarea className="inp text-xs" rows={2} value={[d.kunci.dx || '', ...(d.kunci.interpretasi || [])].filter(Boolean).join('\n')} onChange={e => { const l = lines(e.target.value); set({ kunci: { ...d.kunci, dx: d.tipe === 'anamnesis' ? l[0] : d.kunci.dx, interpretasi: d.tipe === 'anamnesis' ? l.slice(1) : l } }) }} /></div>
        </div>
      </div>
      <div className="mt-4 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        <b>Verifikasi manusia (wajib)</b>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 accent-teal-600" checked={d.cekCeklis} onChange={e => setD({ ...d, cekCeklis: e.target.checked })} />Saya sudah mencocokkan setiap butir ceklis dengan materi sumber.</label>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 accent-teal-600" checked={d.cekKasus} onChange={e => setD({ ...d, cekKasus: e.target.checked })} />Kasus dan kunci sudah saya periksa; tidak ada isi klinis yang dikarang di luar materi.</label>
        <div className="flex flex-wrap items-center gap-2"><input className="inp w-56 bg-white" placeholder="Nama verifikator" value={d.verifikator} onChange={e => setD({ ...d, verifikator: e.target.value })} />
          <button className="btn-accent" disabled={!siap} onClick={publikasi}>Publikasikan station</button></div>
        {!siap && <p className="text-xs">Butuh: kedua centang, nama verifikator, nama station, dan minimal 3 butir ceklis. Mengubah ceklis/kasus membatalkan centang terkait.</p>}
      </div>
    </div>
  )
}
