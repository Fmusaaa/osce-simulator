import { AlertOctagon, Bot, CheckCircle2, ChevronDown, Play, RotateCcw, User, XCircle } from 'lucide-react'
import { useState } from 'react'
import { transcriptText } from '../ai'
import { hitungSkor, predikat } from '../store'
import type { Attempt } from '../types'
import { PageHead, fmtDate, fmtTime, go, useStore } from '../ui'

const SK = ['Tidak dilakukan', 'Kurang lengkap', 'Benar & lengkap']
const SK_CLS = ['bg-rose-100 text-rose-700', 'bg-amber-100 text-amber-800', 'bg-teal-100 text-teal-800']

export default function Hasil({ aid, manual }: { aid: string; manual: boolean }) {
  const s = useStore()
  const a0 = s.attempts().find(a => a.id === aid)
  const [edit, setEdit] = useState(manual)
  const [showTr, setShowTr] = useState(false)
  if (!a0) return <p>Hasil tidak ditemukan.</p>
  const x = s.station(a0.sid)!
  const a = a0

  function update(p: Partial<Attempt> | ((cur: Attempt) => Partial<Attempt>)) {
    const cur = s.attempts().find(z => z.id === aid) || a
    const n = { ...cur, ...(typeof p === 'function' ? p(cur) : p) }
    n.skor = hitungSkor(x, n.scores); n.predikat = predikat(n.skor)
    n.lulus = n.skor >= n.ambang && !(s.settings.ceFail && n.ce.length > 0)
    if (n.penilai === 'ai') n.penilai = 'ai+edit'
    s.addAttempt(n)
  }
  const done = x.checklist.filter(c => (a.scores[c.id] || 0) > 0)
  const miss = x.checklist.filter(c => (a.scores[c.id] || 0) < 2)
  const cats = Array.from(new Set(x.checklist.map(c => c.kat)))

  return (
    <div>
      <PageHead title="Hasil station" sub={`${x.modul} · ${x.nama} · ${fmtDate(a.end)}`} back={'/station/' + x.id}
        right={<div className="flex gap-2"><a className="btn-ghost" href={'#/station/' + x.id}><RotateCcw size={15} />Ulangi</a><button className="btn-primary" onClick={() => go('/modul/' + x.modul)}><Play size={15} />Station lain</button></div>} />

      {a.penilai === 'mandiri' && (
        <div className="mb-4 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <User size={18} className="mt-0.5 shrink-0" />
          <div><b>Penilaian mandiri.</b> Penguji AI tidak tersedia, jadi nilai di bawah berasal dari centang Anda. Isi skor tiap butir dengan jujur berdasarkan transkrip, lalu nilai akan dihitung ulang otomatis.</div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <div className={'card p-5 ' + (a.lulus ? 'border-teal-300' : 'border-rose-300')}>
          <div className="lbl">Nilai</div>
          <div className="text-5xl font-bold tabular-nums text-navy-900">{a.skor}</div>
          <div className="mt-1 text-sm text-slate-600">{a.predikat}</div>
          <div className={'mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ' + (a.lulus ? 'bg-teal-100 text-teal-800' : 'bg-rose-100 text-rose-700')}>
            {a.lulus ? <CheckCircle2 size={16} /> : <XCircle size={16} />}{a.lulus ? 'Lulus' : 'Belum lulus'} (ambang {a.ambang})
          </div>
          <div className="mt-3 space-y-0.5 text-xs text-slate-500">
            <div>Mode {a.mode} · waktu {fmtTime(a.durasiDetik)} / {fmtTime(a.batasDetik)}{a.habisWaktu ? ' (habis)' : ''}</div>
            <div className="flex items-center gap-1">{a.penilai === 'mandiri' ? <User size={12} /> : <Bot size={12} />}Penilai: {a.penilai === 'ai' ? 'Penguji AI' : a.penilai === 'ai+edit' ? 'Penguji AI, dikoreksi Anda' : 'Mandiri'}</div>
            <div>{done.length}/{x.checklist.length} butir dilakukan · {x.checklist.length - miss.length} sempurna</div>
          </div>
        </div>
        <div className="card p-5 md:col-span-2">
          <div className="lbl">Per kategori</div>
          <div className="space-y-2">
            {cats.map(k => {
              const it = x.checklist.filter(c => c.kat === k)
              const got = it.reduce((t, c) => t + (a.scores[c.id] || 0) * c.bobot, 0), max = it.reduce((t, c) => t + 2 * c.bobot, 0)
              const v = max ? (got / max) * 100 : 0
              return <div key={k}><div className="mb-0.5 flex justify-between text-xs"><span className="text-slate-700">{k}</span><span className="tabular-nums text-slate-500">{Math.round(v)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={'h-full ' + (v >= 70 ? 'bg-teal-600' : v >= 40 ? 'bg-amber-500' : 'bg-rose-500')} style={{ width: v + '%' }} /></div></div>
            })}
          </div>
        </div>
      </div>

      {(a.ce.length > 0 || x.criticalErrors.length > 0) && (
        <div className="card mt-4 p-5">
          <div className="lbl flex items-center gap-1.5"><AlertOctagon size={14} className="text-rose-600" />Critical error</div>
          {a.ce.length ? <ul className="mb-2 list-disc pl-5 text-sm text-rose-700">{a.ce.map(c => <li key={c}>{c}</li>)}</ul> : <p className="mb-2 text-sm text-teal-700">Tidak ada critical error tercatat.</p>}
          {edit && <div className="mt-2 flex flex-wrap gap-2">{x.criticalErrors.map(c => { const on = a.ce.includes(c.t); return <button key={c.t} onClick={() => update(cur => ({ ce: on ? cur.ce.filter(z => z !== c.t) : [...cur.ce, c.t] }))} className={'chip px-2.5 py-1 ' + (on ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600')}>{c.t}</button> })}</div>}
          <p className="mt-2 text-xs text-slate-500">Daftar critical error adalah usulan latihan, bukan ketentuan resmi Prodi.{s.settings.ceFail ? ' Pengaturan sekarang: critical error = belum lulus.' : ''}</p>
        </div>
      )}

      {(a.evalKom || a.evalKlinis || a.rekomendasi.length > 0) && (
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="card p-5"><div className="lbl">Komunikasi</div><p className="text-sm text-slate-700">{a.evalKom || '—'}</p></div>
          <div className="card p-5"><div className="lbl">Penalaran klinis</div><p className="text-sm text-slate-700">{a.evalKlinis || '—'}</p></div>
          <div className="card p-5"><div className="lbl">Rekomendasi belajar</div><ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{a.rekomendasi.map((r, i) => <li key={i}>{r}</li>)}</ul></div>
        </div>
      )}

      <div className="card mt-4 p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="lbl mb-0">Ceklis ({x.sumber})</div>
          <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => setEdit(!edit)}>{edit ? 'Selesai mengoreksi' : 'Koreksi skor'}</button>
        </div>
        <ol className="space-y-1.5">
          {x.checklist.map((c, i) => {
            const v = (a.scores[c.id] ?? 0) as 0 | 1 | 2
            return (
              <li key={c.id}>
                {c.sec && <div className="mt-3 text-[11px] font-semibold uppercase text-teal-700">{c.sec}</div>}
                <div className="flex flex-col gap-1.5 rounded-lg border border-slate-100 p-2.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="text-sm text-slate-800"><span className="mr-1 text-slate-400">{i + 1}.</span>{c.t}{a.alasan[c.id] && <div className="mt-0.5 text-xs text-slate-500">{a.alasan[c.id]}</div>}</div>
                  {edit ? (
                    <div className="flex shrink-0 gap-1">{[0, 1, 2].map(n => <button key={n} onClick={() => update(cur => ({ scores: { ...cur.scores, [c.id]: n as 0 | 1 | 2 } }))} title={SK[n]} className={'h-8 w-8 rounded-md text-sm font-semibold ' + (v === n ? SK_CLS[n] + ' ring-2 ring-offset-1 ring-slate-300' : 'bg-slate-50 text-slate-400')}>{n}</button>)}</div>
                  ) : <span className={'chip shrink-0 ' + SK_CLS[v]}>{v} · {SK[v]}</span>}
                </div>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="card mt-4 p-5">
        <button className="flex w-full items-center justify-between text-left" onClick={() => setShowTr(!showTr)}><span className="lbl mb-0">Transkrip</span><ChevronDown size={16} className={'transition ' + (showTr ? 'rotate-180' : '')} /></button>
        {showTr && <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{transcriptText(a.transcript) || '(kosong)'}</pre>}
      </div>
      <p className="mt-4 text-xs text-slate-500">Nilai simulasi ini untuk latihan. Tidak setara dengan penilaian OSCE resmi atau sertifikasi kompetensi.</p>
    </div>
  )
}
