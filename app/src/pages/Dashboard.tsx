import { Activity, Award, ClipboardCheck, RotateCcw, Target, Trophy } from 'lucide-react'
import { MODULS } from '../store'
import { Bar, PageHead, ScoreBadge, StatusChip, fmtDate, useStore } from '../ui'

export default function Dashboard() {
  const s = useStore()
  const st = s.stations(); const att = s.attempts(); const pass = s.settings.passMark
  const done = st.filter(x => s.status(x.id) === 'Sudah dikerjakan').length
  const rem = st.filter(x => s.status(x.id) === 'Perlu remedial')
  const avg = att.length ? att.reduce((a, b) => a + b.skor, 0) / att.length : null
  const bestAll = att.length ? att.reduce((a, b) => (b.skor > a.skor ? b : a)) : null
  const last = [...att].reverse().slice(0, 6)
  const cards = [
    { i: ClipboardCheck, l: 'Total station', v: String(st.length), sub: st.length > 30 ? `30 inti + ${st.length - 30} dari materi` : '3 modul × 10 skill lab' },
    { i: Activity, l: 'Total percobaan', v: String(att.length), sub: att.filter(a => a.mode === 'ujian').length + ' mode ujian' },
    { i: Target, l: 'Rata-rata nilai', v: avg == null ? '—' : avg.toFixed(1), sub: 'Ambang lulus ' + pass },
    { i: Trophy, l: 'Station lulus', v: `${done}/${st.length}`, sub: rem.length + ' perlu remedial' },
  ]
  return (
    <div>
      <PageHead title={s.settings.nama ? `Halo, ${s.settings.nama}` : 'Dashboard OSCE'} sub="Latihan OSCE Modul 3.1, 3.2 dan 3.3 berbasis ceklis buku panduan." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(c => (
          <div key={c.l} className="card p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500"><c.i size={15} className="text-teal-600" />{c.l}</div>
            <div className="mt-2 text-2xl font-bold text-navy-900 tabular-nums">{c.v}</div>
            <div className="text-xs text-slate-500">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <div className="card p-4 lg:col-span-2">
          <h2 className="mb-3 font-semibold text-navy-900">Progres per modul</h2>
          <div className="space-y-4">
            {MODULS.filter(m => st.some(x => x.modul === m.id)).map(m => {
              const ms = st.filter(x => x.modul === m.id)
              const ok = ms.filter(x => s.status(x.id) === 'Sudah dikerjakan').length
              const touched = ms.filter(x => s.status(x.id) !== 'Belum dikerjakan').length
              return (
                <a key={m.id} href={'#/modul/' + m.id} className="block rounded-lg p-2 hover:bg-slate-50">
                  <div className="mb-1 flex justify-between text-sm"><span className="font-medium text-slate-800">{m.nama} <span className="font-normal text-slate-500">· {m.judul}</span></span><span className="tabular-nums text-slate-600">{ok}/{ms.length} lulus</span></div>
                  <Bar v={ok / ms.length * 100} />
                  <div className="mt-1 text-xs text-slate-500">{touched}/{ms.length} sudah disentuh</div>
                </a>
              )
            })}
          </div>
        </div>
        <div className="card p-4">
          <h2 className="mb-3 flex items-center gap-2 font-semibold text-navy-900"><Award size={17} className="text-teal-600" />Nilai terbaik</h2>
          {bestAll ? (() => { const x = s.station(bestAll.sid)!; return (
            <a href={'#/hasil/' + bestAll.id} className="block rounded-lg bg-navy-50 p-3 hover:bg-navy-100">
              <div className="text-3xl font-bold text-navy-800 tabular-nums">{bestAll.skor}</div>
              <div className="text-sm font-medium text-slate-800">{x.modul} · {x.nama}</div>
              <div className="text-xs text-slate-500">{fmtDate(bestAll.end)} · {bestAll.mode}</div>
            </a>) })() : <p className="text-sm text-slate-500">Belum ada percobaan. Mulai dari daftar modul.</p>}
          <h3 className="mb-2 mt-5 flex items-center gap-2 text-sm font-semibold text-navy-900"><RotateCcw size={15} className="text-rose-500" />Perlu diulang</h3>
          {rem.length ? <ul className="space-y-1.5">{rem.map(x => <li key={x.id}><a className="text-sm text-rose-700 hover:underline" href={'#/station/' + x.id}>{x.modul} · {x.nama}</a></li>)}</ul> : <p className="text-sm text-slate-500">Tidak ada station remedial.</p>}
        </div>
      </div>

      <div className="card mt-4 p-4">
        <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-navy-900">Riwayat terakhir</h2><a href="#/riwayat" className="text-sm text-teal-700 hover:underline">Lihat semua</a></div>
        {last.length ? (
          <div className="divide-y divide-slate-100">
            {last.map(a => { const x = s.station(a.sid)!; return (
              <a key={a.id} href={'#/hasil/' + a.id} className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50">
                <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-800">{x.modul} · {x.nama}</div><div className="text-xs text-slate-500">{fmtDate(a.end)} · {a.mode === 'ujian' ? 'Ujian' : 'Latihan'} · {a.predikat}</div></div>
                <div className="flex items-center gap-2"><StatusChip s={s.status(a.sid)} /><ScoreBadge n={a.skor} pass={a.ambang} /></div>
              </a>) })}
          </div>
        ) : <p className="text-sm text-slate-500">Riwayat akan muncul setelah Anda menyelesaikan station.</p>}
      </div>
    </div>
  )
}
