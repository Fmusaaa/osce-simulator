import { AlertOctagon, ArrowRight, GitCompare, Lightbulb, TrendingDown } from 'lucide-react'
import { useState } from 'react'
import { bandingkan, ceTersering, kesalahanTersering, rekomendasi, skillTerlemah, statKategori, statStation } from '../analytics'
import { varianLabel } from '../engine'
import { MODULS } from '../store'
import { Bar, PageHead, ScoreBadge, Spark, fmtDate, useStore } from '../ui'

export default function Analitik() {
  const s = useStore(); const st = s.stations(); const att = s.attempts(); const pass = s.settings.passMark
  const ss = statStation(st, att)
  const [cmp, setCmp] = useState(() => ss.find(x => x.n >= 2)?.sid || ss.find(x => x.n)?.sid || st[0].id)
  const [mod, setMod] = useState('semua')
  if (!att.length) return <div><PageHead title="Analitik" /><div className="card p-6 text-sm text-slate-500">Analitik muncul setelah Anda menyelesaikan minimal satu station.</div></div>
  const kat = statKategori(st, att); const miss = kesalahanTersering(st, att); const ce = ceTersering(st, att)
  const weak = skillTerlemah(st, ss); const rek = rekomendasi(st, att, pass)
  const cs = st.find(x => x.id === cmp)!; const ca = att.filter(a => a.sid === cmp)
  const diff = ca.length >= 2 ? bandingkan(cs, ca[ca.length - 2], ca[ca.length - 1]) : []
  return (
    <div>
      <PageHead title="Analitik" sub={`${att.length} percobaan di ${ss.filter(x => x.n).length} station`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2" data-testid="rekomendasi">
          <div className="lbl flex items-center gap-1.5"><Lightbulb size={14} className="text-amber-500" />Rekomendasi latihan berikutnya</div>
          <ul className="space-y-2">{rek.map((r, i) => (
            <li key={i} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
              <div><div className="text-sm font-medium text-slate-800">{r.teks}</div><div className="text-xs text-slate-500">{r.alasan}</div></div>
              {r.sid && <a className="btn-ghost shrink-0 px-2.5 py-1 text-xs" href={'#/station/' + r.sid}>Buka <ArrowRight size={13} /></a>}
            </li>))}</ul>
        </div>
        <div className="card p-5">
          <div className="lbl flex items-center gap-1.5"><TrendingDown size={14} className="text-rose-500" />Skill paling lemah</div>
          <ol className="space-y-2">{weak.map(w => <li key={w.sid}><a href={'#/station/' + w.sid} className="flex justify-between gap-2 text-sm hover:underline"><span className="text-slate-700">{w.st.modul} · {w.st.nama}</span><ScoreBadge n={w.avg} pass={pass} /></a></li>)}</ol>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <div className="lbl">Skor per kategori keterampilan</div>
          <div className="space-y-2.5">{kat.map(k => <div key={k.kat}><div className="mb-0.5 flex justify-between text-xs"><span className="text-slate-700">{k.kat}</span><span className="tabular-nums text-slate-500">{k.pct}%</span></div><Bar v={k.pct} cls={k.pct >= 70 ? 'bg-teal-600' : k.pct >= 40 ? 'bg-amber-500' : 'bg-rose-500'} /></div>)}</div>
        </div>
        <div className="card p-5">
          <div className="lbl">Kesalahan paling sering (butir tidak sempurna)</div>
          <ol className="space-y-1.5">{miss.map(m => { const sx = st.find(z => z.id === m.sid)!; return <li key={m.id} className="text-sm"><span className="font-semibold tabular-nums text-rose-600">{m.miss}×</span> <span className="text-slate-700">{m.t}</span> <span className="text-xs text-slate-400">({sx.modul} · {sx.nama}, {Math.round(m.rate * 100)}%)</span></li> })}</ol>
          {ce.length > 0 && <><div className="lbl mt-4 flex items-center gap-1.5"><AlertOctagon size={14} className="text-rose-600" />Critical error tersering</div><ul className="space-y-1">{ce.map(c => <li key={c.t} className="text-sm text-slate-700"><b className="text-rose-600">{c.n}×</b> {c.t}</li>)}</ul></>}
        </div>
      </div>

      <div className="card mt-4 p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div className="lbl mb-0">Skor setiap station</div>
          <select className="inp w-auto py-1 text-sm" value={mod} onChange={e => setMod(e.target.value)}><option value="semua">Semua modul</option>{MODULS.map(m => <option key={m.id} value={m.id}>{m.nama}</option>)}</select></div>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 pr-2">Station</th><th className="pr-2">n</th><th className="pr-2">Rata</th><th className="pr-2">Terbaik</th><th className="pr-2">Terakhir</th><th className="pr-2">Penalaran</th><th>Tren</th></tr></thead>
          <tbody>{st.filter(x => mod === 'semua' || x.modul === mod).map(x => { const z = ss.find(q => q.sid === x.id)!; return (
            <tr key={x.id} className="border-t border-slate-100"><td className="py-1.5 pr-2"><a className="hover:underline" href={'#/station/' + x.id}>{x.modul}-{x.no} {x.nama}</a></td><td className="pr-2 tabular-nums">{z.n}</td>
              <td className="pr-2">{z.n ? <ScoreBadge n={z.avg} pass={pass} /> : '—'}</td><td className="pr-2">{z.n ? <ScoreBadge n={z.best} pass={pass} /> : '—'}</td><td className="pr-2">{z.n ? <ScoreBadge n={z.last} pass={pass} /> : '—'}</td>
              <td className="pr-2 tabular-nums">{z.rAvg ?? '—'}</td><td>{z.n > 1 ? <Spark data={z.trend} w={90} h={26} /> : '—'}</td></tr>) })}</tbody></table></div>
      </div>

      <div className="card mt-4 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div className="lbl mb-0 flex items-center gap-1.5"><GitCompare size={14} />Perbandingan percobaan</div>
          <select className="inp w-auto py-1 text-sm" value={cmp} onChange={e => setCmp(e.target.value)} aria-label="Pilih station">{st.filter(x => ss.find(q => q.sid === x.id)?.n).map(x => <option key={x.id} value={x.id}>{x.modul}-{x.no} {x.nama}</option>)}</select></div>
        {ca.length ? <>
          <Spark data={ca.map(a => a.skor)} pass={pass} w={320} h={70} />
          <div className="mt-3 overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 pr-2">#</th><th className="pr-2">Tanggal</th><th className="pr-2">Mode</th><th className="pr-2">Kasus</th><th className="pr-2">Rubrik</th><th className="pr-2">Ceklis</th><th className="pr-2">Penalaran</th><th>CE</th></tr></thead>
            <tbody>{ca.map((a, i) => <tr key={a.id} className="border-t border-slate-100"><td className="py-1.5 pr-2 text-slate-400">{i + 1}</td><td className="pr-2"><a className="hover:underline" href={'#/hasil/' + a.id}>{fmtDate(a.end)}</a></td><td className="pr-2">{a.mode}</td><td className="pr-2">{varianLabel(cs, a.kasus.vid)}</td><td className="pr-2 font-mono text-xs">{a.rubrik}</td><td className="pr-2"><ScoreBadge n={a.skor} pass={a.ambang} /></td><td className="pr-2 tabular-nums">{a.rSkor ?? '—'}</td><td>{a.ce.length || '—'}</td></tr>)}</tbody></table></div>
          {ca.length >= 2 && <div className="mt-3"><div className="lbl">Butir yang berubah (2 percobaan terakhir)</div>
            {ca[ca.length - 2].rubrik !== ca[ca.length - 1].rubrik && <p className="mb-2 text-xs text-amber-700">Rubrik berbeda (kasus atau ceklis berubah), bandingkan dengan hati-hati.</p>}
            {diff.length ? <ul className="space-y-1">{diff.map(d => <li key={d.id} className="text-sm"><span className={'font-semibold ' + (d.b > d.a ? 'text-teal-700' : 'text-rose-600')}>{d.a} → {d.b}</span> <span className="text-slate-700">{d.t}</span></li>)}</ul> : <p className="text-sm text-slate-500">Tidak ada butir yang berubah skornya.</p>}</div>}
        </> : <p className="text-sm text-slate-500">Pilih station yang sudah dikerjakan.</p>}
      </div>
    </div>
  )
}
