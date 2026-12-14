import { AlertOctagon, Bot, Brain, CheckCircle2, ChevronDown, ListChecks, Play, RotateCcw, Shuffle, User, XCircle } from 'lucide-react'
import { useState } from 'react'
import { numbered } from '../ai'
import { domainBerlaku, kunciTeks, skorPenalaran, varianLabel } from '../engine'
import { hitungSkor, predikat } from '../store'
import type { Attempt, Domain } from '../types'
import { DOMAIN_LABEL } from '../types'
import { PageHead, SRC_CLS, SRC_LABEL, fmtDate, fmtTime, go, useStore } from '../ui'

const SK = ['Tidak tercatat', 'Kurang lengkap', 'Benar & lengkap']
const SK_CLS = ['bg-rose-100 text-rose-700', 'bg-amber-100 text-amber-800', 'bg-teal-100 text-teal-800']
const ST_CLS: Record<string, string> = { benar: 'bg-teal-100 text-teal-800', kurang: 'bg-amber-100 text-amber-800', salah: 'bg-rose-100 text-rose-700', 'tidak terkait': 'bg-slate-100 text-slate-600', ulang: 'bg-slate-100 text-slate-500' }

export default function Hasil({ aid, manual }: { aid: string; manual: boolean }) {
  const s = useStore()
  const a = s.attempts().find(z => z.id === aid)
  const [edit, setEdit] = useState(manual)
  const [showTr, setShowTr] = useState(false)
  if (!a) return <p>Hasil tidak ditemukan.</p>
  const x = s.station(a.sid)
  if (!x) return <p>Station sudah dihapus.</p>
  const k = a.kasus
  const ds = domainBerlaku(k.kunci)

  function update(f: (cur: Attempt) => Partial<Attempt>) {
    const cur = s.attempts().find(z => z.id === aid)!
    const n = { ...cur, ...f(cur) }
    n.skor = hitungSkor(x!, n.scores); n.predikat = predikat(n.skor)
    n.rSkor = skorPenalaran(k.kunci, n.rScores)
    n.lulus = n.skor >= n.ambang && !(s.settings.ceFail && n.ce.length > 0)
    if (n.penilai === 'ai') n.penilai = 'ai+edit'; if (n.penilai === 'otomatis') n.penilai = 'otomatis+edit'
    s.addAttempt(n)
  }
  const miss = x.checklist.filter(c => (a.scores[c.id] || 0) === 0)
  const kurang = x.checklist.filter(c => a.scores[c.id] === 1)
  const cats = Array.from(new Set(x.checklist.map(c => c.kat)))
  const ulang = (baru: boolean) => go(`/sim/${x.id}/${a.mode}/${Math.round(a.batasDetik / 60) || 10}/${encodeURIComponent(baru ? (x.kasus.find(v => v.id !== a.kasus.vid)?.id || a.kasus.vid) : a.kasus.vid)}/${baru ? Date.now() % 1e9 : a.kasus.seed}`)
  const prev = s.attempts(a.sid).filter(z => z.end < a.end)
  const last = prev[prev.length - 1]

  return (
    <div>
      <PageHead title="Hasil station" sub={`${x.modul} · ${x.nama} · ${fmtDate(a.end)}`} back={'/station/' + x.id}
        right={<div className="flex flex-wrap gap-2"><button className="btn-ghost" onClick={() => ulang(false)}><RotateCcw size={15} />Ulangi kasus sama</button><button className="btn-accent" onClick={() => ulang(true)}><Shuffle size={15} />Kasus baru</button><button className="btn-primary" onClick={() => go('/modul/' + x.modul)}><Play size={15} />Station lain</button></div>} />

      {a.penilai.startsWith('otomatis') && (
        <div className="mb-4 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <User size={18} className="mt-0.5 shrink-0" />
          <div><b>Penilaian otomatis, perlu verifikasi.</b> {a.catatanPenilai || ''} Skor berasal dari pelacak tindakan (kata kunci) dan bisa keliru. Tekan "Koreksi skor" untuk memperbaiki berdasarkan transkrip.</div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <div className={'card p-5 ' + (a.lulus ? 'border-teal-300' : 'border-rose-300')}>
          <div className="lbl">Nilai ceklis</div>
          <div className="text-5xl font-bold tabular-nums text-navy-900" data-testid="skor">{a.skor}</div>
          <div className="mt-1 text-sm text-slate-600">{a.predikat}{last ? <span className={'ml-2 text-xs ' + (a.skor >= last.skor ? 'text-teal-700' : 'text-rose-600')}>{a.skor >= last.skor ? '▲' : '▼'} {Math.abs(Math.round((a.skor - last.skor) * 10) / 10)} dari percobaan sebelumnya</span> : null}</div>
          <div className={'mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ' + (a.lulus ? 'bg-teal-100 text-teal-800' : 'bg-rose-100 text-rose-700')}>
            {a.lulus ? <CheckCircle2 size={16} /> : <XCircle size={16} />}{a.lulus ? 'Lulus' : 'Belum lulus'} (ambang {a.ambang})
          </div>
          <div className="mt-3 space-y-0.5 text-xs text-slate-500">
            <div>Penalaran klinis: <b className="text-slate-700">{a.rSkor == null ? 'tidak dinilai' : a.rSkor}</b></div>
            <div>Mode {a.mode} · waktu {fmtTime(a.durasiDetik)} / {fmtTime(a.batasDetik)}{a.habisWaktu ? ' (habis)' : ''}</div>
            <div className="flex items-center gap-1">{a.penilai.startsWith('otomatis') ? <User size={12} /> : <Bot size={12} />}Penilai: {{ ai: 'Penguji AI', 'ai+edit': 'Penguji AI, dikoreksi Anda', otomatis: 'Mesin lokal (perlu verifikasi)', 'otomatis+edit': 'Mesin lokal, diverifikasi Anda' }[a.penilai]}</div>
            <div>Rubrik #{a.rubrik} · {miss.length} terlewat · {kurang.length} kurang</div>
          </div>
        </div>
        <div className="card p-5 md:col-span-2">
          <div className="lbl">Kasus</div>
          <p className="text-sm text-slate-700">{varianLabel(x, k.vid)} · {k.label} <span className={'chip ml-1 ' + SRC_CLS[k.src]}>{SRC_LABEL[k.src]}</span></p>
          <p className="mt-1 text-xs text-slate-500">Fakta kasus tergali: {a.faktaTergali.length}/{k.fakta.length}</p>
          <div className="lbl mt-3">Per kategori</div>
          <div className="space-y-2">
            {cats.map(c => {
              const it = x.checklist.filter(z => z.kat === c)
              const got = it.reduce((t, z) => t + (a.scores[z.id] || 0) * z.bobot, 0), max = it.reduce((t, z) => t + 2 * z.bobot, 0)
              const v = max ? (got / max) * 100 : 0
              return <div key={c}><div className="mb-0.5 flex justify-between text-xs"><span className="text-slate-700">{c}</span><span className="tabular-nums text-slate-500">{Math.round(v)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={'h-full ' + (v >= 70 ? 'bg-teal-600' : v >= 40 ? 'bg-amber-500' : 'bg-rose-500')} style={{ width: v + '%' }} /></div></div>
            })}
          </div>
        </div>
      </div>

      <div className="card mt-4 p-5">
        <div className="lbl flex items-center gap-1.5"><AlertOctagon size={14} className="text-rose-600" />Critical error</div>
        {a.ce.length ? <ul className="mb-2 space-y-1 text-sm">{a.ce.map(id => { const c = x.criticalErrors.find(z => z.id === id); return <li key={id} className="text-rose-700"><b>{c?.t || id}</b> — {a.ceAlasan[id]}</li> })}</ul> : <p className="mb-2 text-sm text-teal-700">Tidak ada critical error tercatat.</p>}
        <details className="text-xs text-slate-500"><summary className="cursor-pointer">Definisi critical error station ini</summary><ul className="mt-1 list-disc pl-5">{x.criticalErrors.map(c => <li key={c.id}><b>{c.t}</b>: {c.definisi} <i>({c.src === 'dosen' ? 'dari dosen' : 'usulan latihan'})</i></li>)}</ul></details>
        {edit && <div className="mt-2 flex flex-wrap gap-2">{x.criticalErrors.map(c => { const on = a.ce.includes(c.id); return <button key={c.id} onClick={() => update(cur => ({ ce: on ? cur.ce.filter(z => z !== c.id) : [...cur.ce, c.id], ceAlasan: { ...cur.ceAlasan, [c.id]: on ? '' : 'Ditandai manual saat verifikasi.' } }))} className={'chip px-2.5 py-1 ' + (on ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600')}>{c.t}</button> })}</div>}
      </div>

      {ds.length > 0 && (
        <div className="card mt-4 p-5">
          <div className="lbl flex items-center gap-1.5"><Brain size={14} className="text-navy-700" />Penalaran klinis · {a.rSkor ?? '—'}</div>
          <div className="space-y-3">
            {ds.map(d => {
              const v = (a.rScores[d] ?? 0) as 0 | 1 | 2
              return (
                <div key={d} className="rounded-lg border border-slate-100 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><b className="text-sm text-navy-900">{DOMAIN_LABEL[d]}</b>
                    {edit ? <div className="flex gap-1">{[0, 1, 2].map(n => <button key={n} onClick={() => update(cur => ({ rScores: { ...cur.rScores, [d]: n as 0 | 1 | 2 }, rAlasan: { ...cur.rAlasan, [d]: 'Dikoreksi manual saat verifikasi.' } }))} className={'h-7 w-7 rounded-md text-xs font-semibold ' + (v === n ? SK_CLS[n] + ' ring-2 ring-slate-300' : 'bg-slate-50 text-slate-400')}>{n}</button>)}</div>
                      : <span className={'chip ' + SK_CLS[v]}>{v}/2</span>}</div>
                  <div className="mt-1 text-sm text-slate-700"><span className="text-xs text-slate-500">Jawaban Anda: </span>{a.lembar[d as Domain] || <i className="text-slate-400">kosong</i>}</div>
                  <div className="mt-0.5 text-sm text-slate-700"><span className="text-xs text-slate-500">Kunci {k.src === 'latihan' ? 'latihan' : k.src === 'buku' ? 'latihan (data kasus dari buku)' : ''}: </span>{kunciTeks(k.kunci, d)}</div>
                  <div className="mt-0.5 text-xs text-slate-500">{a.rAlasan[d]}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {(a.evalKom || a.evalKlinis || a.rekomendasi.length > 0) && (
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="card p-5"><div className="lbl">Komunikasi</div><p className="text-sm text-slate-700">{a.evalKom || '—'}</p></div>
          <div className="card p-5"><div className="lbl">Penalaran klinis</div><p className="text-sm text-slate-700">{a.evalKlinis || '—'}</p></div>
          <div className="card p-5"><div className="lbl">Rekomendasi</div><ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{a.rekomendasi.map((r, i) => <li key={i}>{r}</li>)}</ul></div>
        </div>
      )}

      <div className="card mt-4 p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="lbl mb-0">Ceklis ({x.sumber})</div>
          <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => setEdit(!edit)}>{edit ? 'Selesai mengoreksi' : 'Koreksi skor'}</button>
        </div>
        {miss.length > 0 && <p className="mb-3 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-800"><b>Terlewat ({miss.length}):</b> {miss.map(c => x.checklist.indexOf(c) + 1).join(', ')}</p>}
        <ol className="space-y-1.5">
          {x.checklist.map((c, i) => {
            const v = (a.scores[c.id] ?? 0) as 0 | 1 | 2
            return (
              <li key={c.id}>
                {c.sec && <div className="mt-3 text-[11px] font-semibold uppercase text-teal-700">{c.sec}</div>}
                <div className="flex flex-col gap-1.5 rounded-lg border border-slate-100 p-2.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="text-sm text-slate-800"><span className="mr-1 text-slate-400">{i + 1}.</span>{c.t}{c.bobot !== 1 && <span className="ml-1 text-xs text-slate-400">(bobot {c.bobot})</span>}
                    <div className="mt-0.5 text-xs text-slate-500">{(a.bukti[c.id] || []).length ? 'Bukti: ' + a.bukti[c.id].map(n => 'T' + n).join(', ') + ' · ' : ''}{a.alasan[c.id]}</div></div>
                  {edit ? (
                    <div className="flex shrink-0 gap-1">{[0, 1, 2].map(n => <button key={n} onClick={() => update(cur => ({ scores: { ...cur.scores, [c.id]: n as 0 | 1 | 2 }, alasan: { ...cur.alasan, [c.id]: n === 2 ? 'Diverifikasi manual: lengkap.' : n === 1 ? 'Diverifikasi manual: kurang lengkap.' : 'Diverifikasi manual: tidak dilakukan.' } }))} title={SK[n]} className={'h-8 w-8 rounded-md text-sm font-semibold ' + (v === n ? SK_CLS[n] + ' ring-2 ring-offset-1 ring-slate-300' : 'bg-slate-50 text-slate-400')}>{n}</button>)}</div>
                  ) : <span className={'chip shrink-0 ' + SK_CLS[v]}>{v} · {SK[v]}</span>}
                </div>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="card mt-4 p-5">
        <div className="lbl flex items-center gap-1.5"><ListChecks size={14} />Log tindakan ({a.actions.length})</div>
        {a.actions.length ? (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 pr-2">T#</th><th className="pr-2">Ucapan/tindakan</th><th className="pr-2">Butir</th><th>Status</th></tr></thead>
            <tbody>{a.actions.map(l => (
              <tr key={l.turn} className="border-t border-slate-100 align-top"><td className="py-1.5 pr-2 text-slate-400">T{l.turn}</td><td className="pr-2 text-slate-700">{l.t}{l.catatan && <div className="text-xs text-slate-500">{l.catatan}</div>}</td><td className="pr-2 text-xs text-slate-500">{l.items.map(id => x.checklist.findIndex(c => c.id === id) + 1).filter(n => n > 0).join(', ') || '—'}</td><td><span className={'chip ' + (ST_CLS[l.status] || '')}>{l.status}</span></td></tr>
            ))}</tbody></table></div>
        ) : <p className="text-sm text-slate-500">Tidak ada tindakan tercatat.</p>}
      </div>

      <div className="card mt-4 p-5">
        <button className="flex w-full items-center justify-between text-left" onClick={() => setShowTr(!showTr)}><span className="lbl mb-0">Transkrip bernomor</span><ChevronDown size={16} className={'transition ' + (showTr ? 'rotate-180' : '')} /></button>
        {showTr && <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{numbered(a.transcript) || '(kosong)'}</pre>}
      </div>
      <p className="mt-4 text-xs text-slate-500">Nilai simulasi ini untuk latihan dan tidak setara dengan penilaian OSCE resmi atau sertifikasi kompetensi.</p>
    </div>
  )
}
