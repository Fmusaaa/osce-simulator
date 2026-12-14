import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { MODULS } from '../store'
import { PageHead, ScoreBadge, fmtDate, useStore } from '../ui'

export default function Riwayat() {
  const s = useStore()
  const [mod, setMod] = useState('semua'); const [mode, setMode] = useState('semua')
  const [del, setDel] = useState<string | null>(null)
  const list = s.attempts().slice().reverse().filter(a => {
    const x = s.station(a.sid); if (!x) return false
    return (mod === 'semua' || x.modul === mod) && (mode === 'semua' || a.mode === mode)
  })
  return (
    <div>
      <PageHead title="Riwayat" sub={`${s.attempts().length} percobaan tersimpan ${s.mode === 'cloud' ? 'di akun Claude Anda' : 'di browser ini'}`} />
      <div className="mb-3 flex flex-wrap gap-2">
        <select className="inp w-auto" value={mod} onChange={e => setMod(e.target.value)}><option value="semua">Semua modul</option>{MODULS.map(m => <option key={m.id} value={m.id}>{m.nama}</option>)}</select>
        <select className="inp w-auto" value={mode} onChange={e => setMode(e.target.value)}><option value="semua">Semua mode</option><option value="latihan">Latihan</option><option value="ujian">Ujian</option></select>
      </div>
      <div className="card divide-y divide-slate-100">
        {list.length ? list.map(a => { const x = s.station(a.sid)!; return (
          <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <a href={'#/hasil/' + a.id} className="min-w-0 flex-1 hover:underline">
              <div className="truncate text-sm font-medium text-slate-800">{x.modul} · {x.nama}</div>
              <div className="text-xs text-slate-500">{fmtDate(a.end)} · {a.mode === 'ujian' ? 'Ujian' : 'Latihan'} · {a.predikat}{a.ce.length ? ' · critical error' : ''}</div>
            </a>
            <ScoreBadge n={a.skor} pass={a.ambang} />
            {del === a.id
              ? <span className="flex gap-1"><button className="btn-danger px-2 py-1 text-xs" onClick={() => { s.deleteAttempt(a.id); setDel(null) }}>Hapus</button><button className="btn-ghost px-2 py-1 text-xs" onClick={() => setDel(null)}>Batal</button></span>
              : <button className="text-slate-400 hover:text-rose-600" onClick={() => setDel(a.id)} aria-label="Hapus"><Trash2 size={16} /></button>}
          </div>) }) : <p className="p-4 text-sm text-slate-500">Belum ada riwayat untuk filter ini.</p>}
      </div>
    </div>
  )
}
