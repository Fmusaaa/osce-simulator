import { AlarmClock, Bot, CheckSquare, Hand, Lightbulb, Loader2, MessageSquare, Pill, Search, Send, Square, Stethoscope, Target } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { hasilTindakan, nilaiAI, pasienJawab } from '../ai'
import { hitungSkor, predikat, uid } from '../store'
import type { Attempt, Kind, Turn } from '../types'
import { fmtTime, go, useStore } from '../ui'

const KINDS: { k: Kind; l: string; i: any; ph: string }[] = [
  { k: 'chat', l: 'Bicara', i: MessageSquare, ph: 'Ucapkan ke pasien… (mis. "Selamat pagi, Pak. Saya dokter muda Musa…")' },
  { k: 'tindakan', l: 'Tindakan', i: Hand, ph: 'Deskripsikan tindakan… (mis. "Saya mencuci tangan lalu memakai sarung tangan")' },
  { k: 'interpretasi', l: 'Interpretasi', i: Search, ph: 'Tulis interpretasi hasil pemeriksaan…' },
  { k: 'diagnosis', l: 'Diagnosis', i: Target, ph: 'Diagnosis kerja Anda…' },
  { k: 'dd', l: 'DD', i: Stethoscope, ph: 'Diagnosis banding…' },
  { k: 'tatalaksana', l: 'Tatalaksana', i: Pill, ph: 'Rencana tatalaksana / resep / edukasi…' },
]

export default function Sim({ sid, mode, dur }: { sid: string; mode: 'latihan' | 'ujian'; dur: number }) {
  const s = useStore(); const x = s.station(sid)!
  const batas = dur * 60
  const [tr, setTr] = useState<Turn[]>([])
  const [kind, setKind] = useState<Kind>(x?.tipe === 'pemeriksaan' || x?.tipe === 'prosedur' ? 'tindakan' : 'chat')
  const [txt, setTxt] = useState('')
  const [busy, setBusy] = useState(false)
  const [t0] = useState(Date.now())
  const [now, setNow] = useState(Date.now())
  const [phase, setPhase] = useState<'jalan' | 'konfirmasi' | 'menilai'>('jalan')
  const [self, setSelf] = useState<Record<string, boolean>>({})
  const [hint, setHint] = useState('')
  const [offline, setOffline] = useState(false)
  const ended = useRef(false); const trRef = useRef(tr); trRef.current = tr
  const bottom = useRef<HTMLDivElement>(null)
  const sisa = Math.max(0, batas - Math.floor((now - t0) / 1000))

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(i) }, [])
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [tr.length, busy])
  useEffect(() => { if (sisa === 0 && !ended.current) finish(true) }, [sisa]) // eslint-disable-line

  const kinds = useMemo(() => KINDS, [])
  if (!x) return <p>Station tidak ditemukan.</p>

  async function send() {
    const t = txt.trim(); if (!t || busy || ended.current) return
    const turn: Turn = { r: 'kandidat', t, kind, at: Date.now() }
    const prev = trRef.current
    setTr([...prev, turn]); setTxt('')
    if (kind === 'chat') {
      setBusy(true)
      const r = await pasienJawab(x, prev, t, s.settings.aiPasien)
      if (!r.ai) setOffline(true)
      if (!ended.current) setTr(v => [...v, { r: 'pasien', t: r.text, at: Date.now() }])
      setBusy(false)
    } else if (kind === 'tindakan') {
      setBusy(true)
      const r = await hasilTindakan(x, t, s.settings.aiPasien)
      if (!ended.current) setTr(v => [...v, { r: 'sistem', t: r.text, at: Date.now() }])
      setBusy(false)
    }
  }

  async function finish(habis: boolean) {
    if (ended.current) return
    ended.current = true; setPhase('menilai')
    const end = Date.now(); const transcript = trRef.current
    const base: Attempt = {
      id: uid(), sid, mode, start: t0, end, durasiDetik: Math.round((end - t0) / 1000), batasDetik: batas, habisWaktu: habis,
      transcript, scores: {}, alasan: {}, ce: [], skor: 0, lulus: false, predikat: '', evalKom: '', evalKlinis: '', rekomendasi: [],
      penilai: 'mandiri', ambang: s.settings.passMark,
    }
    if (transcript.some(t => t.r === 'kandidat')) {
      try {
        const p = await nilaiAI(x, transcript, habis)
        for (const i of p.items) { base.scores[i.id] = i.skor; base.alasan[i.id] = i.alasan }
        base.ce = p.criticalErrors; base.evalKom = p.komunikasi; base.evalKlinis = p.penalaran; base.rekomendasi = p.rekomendasi; base.penilai = 'ai'
      } catch {
        // tanpa AI: nilai awal dari centang mandiri (mode latihan), sisanya diisi di halaman hasil
        for (const c of x.checklist) base.scores[c.id] = self[c.id] ? 2 : 0
      }
    } else for (const c of x.checklist) base.scores[c.id] = 0
    base.skor = hitungSkor(x, base.scores); base.predikat = predikat(base.skor)
    base.lulus = base.skor >= base.ambang && !(s.settings.ceFail && base.ce.length > 0)
    s.addAttempt(base)
    go('/hasil/' + base.id + (base.penilai === 'mandiri' ? '/nilai' : ''))
  }

  const warn = sisa <= 60
  const kc = kinds.find(k => k.k === kind)!
  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col">
      <div className={'sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between gap-3 border-b px-4 py-2.5 sm:-mx-6 sm:px-6 ' + (warn ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-white/95 backdrop-blur')}>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-navy-900">{x.modul} · {x.nama}</div>
          <div className="text-xs text-slate-500">{mode === 'ujian' ? 'Mode ujian' : 'Mode latihan'} · {x.pasien}</div>
        </div>
        <div className="flex items-center gap-2">
          <div className={'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-lg font-bold tabular-nums ' + (warn ? 'animate-pulse text-rose-600' : 'text-navy-800')}><AlarmClock size={18} />{fmtTime(sisa)}</div>
          {phase === 'jalan' && <button className="btn-ghost" onClick={() => setPhase('konfirmasi')}>Akhiri</button>}
          {phase === 'konfirmasi' && <><button className="btn-danger" onClick={() => finish(false)}>Ya, akhiri</button><button className="btn-ghost" onClick={() => setPhase('jalan')}>Batal</button></>}
        </div>
      </div>
      {warn && phase !== 'menilai' && <div className="mb-3 rounded-lg bg-rose-100 px-3 py-2 text-sm font-medium text-rose-800">Waktu hampir habis. Station berakhir otomatis saat timer 0:00.</div>}

      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card flex min-h-[60dvh] min-w-0 flex-col lg:col-span-2">
          <div className="border-b border-slate-100 px-4 py-3 text-sm text-slate-700"><b className="text-navy-900">Instruksi:</b> {x.instruksi}</div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {!tr.length && <p className="text-center text-sm text-slate-400">Mulailah seperti di station sungguhan: sapa pasien, perkenalkan diri, lalu lanjutkan.</p>}
            {tr.map((t, i) => (
              <div key={i} className={'flex ' + (t.r === 'kandidat' ? 'justify-end' : 'justify-start')}>
                <div className={'max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ' + (t.r === 'kandidat' ? 'bg-navy-700 text-white' : t.r === 'pasien' ? 'bg-slate-100 text-slate-800' : 'border border-teal-200 bg-teal-50 text-teal-900')}>
                  {t.r === 'kandidat' && t.kind !== 'chat' && <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-navy-200">{KINDS.find(k => k.k === t.kind)?.l}</div>}
                  {t.r === 'sistem' && <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal-700">Hasil</div>}
                  <span className="whitespace-pre-wrap">{t.t}</span>
                </div>
              </div>
            ))}
            {busy && <div className="flex items-center gap-2 text-xs text-slate-400"><Loader2 size={14} className="animate-spin" />{kind === 'tindakan' ? 'Penguji membacakan hasil…' : 'Pasien menjawab…'}</div>}
            {phase === 'menilai' && <div className="flex items-center justify-center gap-2 rounded-lg bg-navy-50 p-4 text-sm text-navy-800"><Loader2 size={16} className="animate-spin" />Penguji sedang menilai performa Anda…</div>}
            <div ref={bottom} />
          </div>
          {phase !== 'menilai' && (
            <div className="border-t border-slate-100 p-3">
              <div className="mb-2 flex gap-1 overflow-x-auto">
                {kinds.map(k => <button key={k.k} onClick={() => setKind(k.k)} className={'chip shrink-0 px-2.5 py-1 text-xs ' + (kind === k.k ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}><k.i size={13} />{k.l}</button>)}
              </div>
              <div className="flex gap-2">
                <textarea value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} rows={2} placeholder={kc.ph} className="inp resize-none" />
                <button className="btn-primary self-end" onClick={send} disabled={!txt.trim() || busy} aria-label="Kirim"><Send size={16} /></button>
              </div>
              {offline && <div className="mt-2 flex items-center gap-1.5 text-xs text-amber-700"><Bot size={13} />Mode tanpa AI: jawaban pasien diambil sederhana dari fakta kasus.</div>}
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          {mode === 'latihan' ? (
            <div className="card p-4">
              <div className="mb-2 flex items-center justify-between"><div className="lbl mb-0">Ceklis (latihan)</div><button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => { const n = x.checklist.find(c => !self[c.id]); setHint(n ? n.t : 'Semua butir sudah Anda centang. Tutup station dengan rapi.') }}><Lightbulb size={13} />Petunjuk</button></div>
              {hint && <div className="mb-3 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900"><b>Langkah berikutnya:</b> {hint}</div>}
              <p className="mb-2 text-xs text-slate-500">Centang yang sudah Anda lakukan. Centang ini hanya alat bantu; nilai akhir dari penguji.</p>
              <ul className="max-h-[55dvh] space-y-1 overflow-y-auto pr-1">
                {x.checklist.map((c, i) => (
                  <li key={c.id}>
                    {c.sec && <div className="mt-2 text-[11px] font-semibold uppercase text-teal-700">{c.sec}</div>}
                    <button onClick={() => setSelf(v => ({ ...v, [c.id]: !v[c.id] }))} className="flex w-full items-start gap-2 rounded-md p-1.5 text-left text-xs hover:bg-slate-50">
                      {self[c.id] ? <CheckSquare size={15} className="mt-px shrink-0 text-teal-600" /> : <Square size={15} className="mt-px shrink-0 text-slate-400" />}
                      <span className={self[c.id] ? 'text-slate-400 line-through' : 'text-slate-700'}>{i + 1}. {c.t}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="card p-4 text-sm text-slate-600"><div className="lbl">Mode ujian</div>Ceklis disembunyikan dan tidak ada petunjuk. Evaluasi muncul setelah station berakhir dan tersimpan di riwayat.</div>
          )}
          {x.temuan.length > 0 && <div className="card p-4 text-xs text-slate-500">Hasil pemeriksaan muncul saat Anda menulis tindakan di tab <b>Tindakan</b>.</div>}
        </div>
      </div>
    </div>
  )
}
