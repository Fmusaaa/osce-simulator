import { AlarmClock, Bot, CheckCircle2, Circle, ClipboardList, FlaskConical, Hand, Lightbulb, Loader2, MessageSquare, Send } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { nilaiAI, pasienAI, temuanAI } from '../ai'
import { buatKasus, ceOtomatis, domainBerlaku, faktaTersentuh, lacakTindakan, nilaiOtomatis, nilaiPenalaranOtomatis, pasienLokal, rubrikId, skorPenalaran, temuanLokal, varianLabel } from '../engine'
import { hitungSkor, predikat, uid } from '../store'
import type { Attempt, Domain, Kind, Turn } from '../types'
import { DOMAIN_LABEL } from '../types'
import { SRC_CLS, SRC_LABEL, fmtTime, go, useStore } from '../ui'

export default function Sim({ sid, mode, dur, vid, seed }: { sid: string; mode: 'latihan' | 'ujian'; dur: number; vid: string; seed: number }) {
  const s = useStore(); const x = s.station(sid)
  const v = x?.kasus.find(k => k.id === vid) || x?.kasus[0]
  const k = useMemo(() => (x && v ? buatKasus(x, v, seed) : null), [x?.id, v?.id, seed]) // eslint-disable-line
  const batas = Math.round(dur * 60)
  const [tr, setTr] = useState<Turn[]>([])
  const [kind, setKind] = useState<Kind>(x?.tipe === 'pemeriksaan' || x?.tipe === 'prosedur' ? 'tindakan' : 'chat')
  const [txt, setTxt] = useState('')
  const [busy, setBusy] = useState(false)
  const [t0] = useState(Date.now())
  const [now, setNow] = useState(Date.now())
  const [phase, setPhase] = useState<'jalan' | 'konfirmasi' | 'menilai'>('jalan')
  const [panel, setPanel] = useState<'ceklis' | 'lembar'>('ceklis')
  const [lembar, setLembar] = useState<Partial<Record<Domain, string>>>({})
  const [hint, setHint] = useState('')
  const [offline, setOffline] = useState(false)
  const ended = useRef(false); const trRef = useRef(tr); trRef.current = tr
  const lembarRef = useRef(lembar); lembarRef.current = lembar
  const memo = useRef<Record<string, string>>({})
  const bottom = useRef<HTMLDivElement>(null)
  const sisa = Math.max(0, batas - Math.floor((now - t0) / 1000))
  const domains = k ? domainBerlaku(k.kunci) : []
  const log = useMemo(() => (x ? lacakTindakan(tr, x.checklist) : []), [tr, x])
  const terdeteksi = useMemo(() => new Set(log.flatMap(a => a.items)), [log])

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(i) }, [])
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [tr.length, busy])
  useEffect(() => { if (sisa === 0 && !ended.current) finish(true) }, [sisa]) // eslint-disable-line
  if (!x || !k) return <p>Station tidak ditemukan.</p>

  const push = (t: Turn) => { if (!ended.current) setTr(vv => [...vv, t]) }
  async function send(text?: string, kd?: Kind) {
    const t = (text ?? txt).trim(); const kk = kd ?? kind; if (!t || busy || ended.current) return
    const prev = trRef.current
    setTr([...prev, { r: 'kandidat', t, kind: kk, at: Date.now() }]); if (!text) setTxt('')
    setBusy(true)
    try {
      if (kk === 'chat') {
        let ans = ''
        if (s.settings.aiPasien) { try { ans = await pasienAI(k!, prev, t, faktaTersentuh(k!, prev)) } catch { ans = '' } }
        if (!ans) { ans = pasienLokal(k!, t, memo.current).text; setOffline(true) }
        push({ r: 'pasien', t: ans, at: Date.now() })
      } else {
        let ans = ''
        if (s.settings.aiPasien && (k!.temuan.length || k!.penunjang.length)) { try { ans = await temuanAI(k!, t) } catch { ans = '' } }
        if (!ans) { ans = k!.temuan.length || k!.penunjang.length ? temuanLokal(k!, t) : 'Dicatat.'; if (s.settings.aiPasien) setOffline(true) }
        push({ r: 'sistem', t: ans, at: Date.now() })
      }
    } finally { setBusy(false) }
  }

  async function finish(habis: boolean) {
    if (ended.current) return
    ended.current = true; setPhase('menilai')
    const end = Date.now()
    const lem = lembarRef.current
    const transcript: Turn[] = [...trRef.current, ...domains.filter(d => (lem[d] || '').trim()).map(d => ({ r: 'kandidat' as const, t: lem[d]!.trim(), kind: 'lembar' as const, ref: d, at: end }))]
    const a: Attempt = {
      id: uid(), sid, mode, start: t0, end, durasiDetik: Math.round((end - t0) / 1000), batasDetik: batas, habisWaktu: habis,
      kasus: k!, rubrik: rubrikId(x!, k!.kunci), transcript, actions: [], scores: {}, alasan: {}, bukti: {}, ce: [], ceAlasan: {},
      lembar: lem, rScores: {}, rAlasan: {}, rSkor: null, faktaTergali: faktaTersentuh(k!, transcript),
      skor: 0, lulus: false, predikat: '', evalKom: '', evalKlinis: '', rekomendasi: [], penilai: 'otomatis', ambang: s.settings.passMark,
    }
    let aiOk = false
    if (transcript.some(t => t.r === 'kandidat')) {
      try {
        const p = await nilaiAI(x!, k!, transcript, habis)
        for (const i of p.items) { a.scores[i.id] = i.skor; a.alasan[i.id] = i.alasan; a.bukti[i.id] = i.bukti }
        a.actions = p.actions
        for (const c of p.ce) { a.ce.push(c.id); a.ceAlasan[c.id] = c.alasan }
        for (const d of domains) { a.rScores[d] = p.reasoning[d]?.skor ?? 0; a.rAlasan[d] = p.reasoning[d]?.alasan ?? '' }
        a.evalKom = p.komunikasi; a.evalKlinis = p.penalaran; a.rekomendasi = p.rekomendasi; a.penilai = 'ai'; aiOk = true
      } catch (e: any) { a.catatanPenilai = 'Penguji AI tidak dapat dipakai (' + (e?.code || 'error') + '); skor dihitung mesin lokal dan perlu Anda verifikasi.' }
    } else a.catatanPenilai = 'Tidak ada tindakan kandidat yang tercatat.'
    if (!aiOk) {
      const o = nilaiOtomatis(x!, transcript); a.scores = o.scores; a.alasan = o.alasan; a.bukti = o.bukti; a.actions = o.log
      for (const c of ceOtomatis(x!, transcript)) { a.ce.push(c.id); a.ceAlasan[c.id] = c.alasan }
      const r = nilaiPenalaranOtomatis(k!.kunci, lem); a.rScores = r.sc; a.rAlasan = r.al
    }
    a.rSkor = skorPenalaran(k!.kunci, a.rScores)
    a.skor = hitungSkor(x!, a.scores); a.predikat = predikat(a.skor)
    a.lulus = a.skor >= a.ambang && !(s.settings.ceFail && a.ce.length > 0)
    s.addAttempt(a)
    go('/hasil/' + a.id + (aiOk ? '' : '/nilai'))
  }

  const warn = sisa <= 60
  const KINDS = [{ k: 'chat' as Kind, l: 'Bicara', i: MessageSquare, ph: 'Ucapkan ke pasien… (mis. "Selamat pagi, saya dokter muda…")' }, { k: 'tindakan' as Kind, l: 'Tindakan', i: Hand, ph: 'Deskripsikan tindakan… (mis. "Saya mencuci tangan 6 langkah")' }]
  const kc = KINDS.find(z => z.k === kind)!
  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col">
      <div className={'sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between gap-3 border-b px-4 py-2.5 sm:-mx-6 sm:px-6 ' + (warn ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-white/95 backdrop-blur')}>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-navy-900">{x.modul} · {x.nama}</div>
          <div className="truncate text-xs text-slate-500">{mode === 'ujian' ? 'Mode ujian' : 'Mode latihan'} · {varianLabel(x, k.vid)} · {k.label}</div>
        </div>
        <div className="flex items-center gap-2">
          <div data-testid="timer" className={'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-lg font-bold tabular-nums ' + (warn ? 'animate-pulse text-rose-600' : 'text-navy-800')}><AlarmClock size={18} />{fmtTime(sisa)}</div>
          {phase === 'jalan' && <button className="btn-ghost" onClick={() => setPhase('konfirmasi')}>Akhiri</button>}
          {phase === 'konfirmasi' && <><button className="btn-danger" onClick={() => finish(false)}>Ya, akhiri</button><button className="btn-ghost" onClick={() => setPhase('jalan')}>Batal</button></>}
        </div>
      </div>
      {warn && phase !== 'menilai' && <div className="mb-3 rounded-lg bg-rose-100 px-3 py-2 text-sm font-medium text-rose-800">Waktu hampir habis. Station berakhir otomatis saat timer 0:00.</div>}

      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card flex min-h-[60dvh] min-w-0 flex-col lg:col-span-2">
          <div className="border-b border-slate-100 px-4 py-3 text-sm text-slate-700">
            <b className="text-navy-900">Instruksi:</b> {k.instruksi}
            <div className="mt-1.5"><span className={'chip ' + SRC_CLS[k.src]}>{SRC_LABEL[k.src]}</span></div>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {!tr.length && <p className="text-center text-sm text-slate-400">Mulailah seperti di station sungguhan: sapa pasien, perkenalkan diri, lalu lanjutkan.</p>}
            {tr.map((t, i) => (
              <div key={i} className={'flex ' + (t.r === 'kandidat' ? 'justify-end' : 'justify-start')}>
                <div className={'max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ' + (t.r === 'kandidat' ? 'bg-navy-700 text-white' : t.r === 'pasien' ? 'bg-slate-100 text-slate-800' : 'border border-teal-200 bg-teal-50 text-teal-900')}>
                  <div className={'mb-0.5 text-[10px] font-semibold uppercase tracking-wide ' + (t.r === 'kandidat' ? 'text-navy-200' : t.r === 'sistem' ? 'text-teal-700' : 'text-slate-400')}>T{i + 1} · {t.r === 'kandidat' ? (t.kind === 'tindakan' ? 'Tindakan' : 'Anda') : t.r === 'pasien' ? 'Pasien' : 'Hasil'}</div>
                  <span className="whitespace-pre-wrap" data-role={t.r}>{t.t}</span>
                </div>
              </div>
            ))}
            {busy && <div className="flex items-center gap-2 text-xs text-slate-400"><Loader2 size={14} className="animate-spin" />Menunggu jawaban…</div>}
            {phase === 'menilai' && <div className="flex items-center justify-center gap-2 rounded-lg bg-navy-50 p-4 text-sm text-navy-800"><Loader2 size={16} className="animate-spin" />Penguji sedang menilai…</div>}
            <div ref={bottom} />
          </div>
          {phase !== 'menilai' && (
            <div className="border-t border-slate-100 p-3">
              <div className="mb-2 flex flex-wrap gap-1">
                {KINDS.map(z => <button key={z.k} onClick={() => setKind(z.k)} className={'chip shrink-0 px-2.5 py-1 text-xs ' + (kind === z.k ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}><z.i size={13} />{z.l}</button>)}
                {k.penunjang.length > 0 && <button disabled={busy} onClick={() => send('Meminta hasil pemeriksaan penunjang/laboratorium', 'tindakan')} className="chip shrink-0 bg-sky-50 px-2.5 py-1 text-xs text-sky-800 hover:bg-sky-100"><FlaskConical size={13} />Minta hasil penunjang</button>}
              </div>
              <div className="flex gap-2">
                <textarea value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} rows={2} placeholder={kc.ph} className="inp resize-none" />
                <button className="btn-primary self-end" onClick={() => send()} disabled={!txt.trim() || busy} aria-label="Kirim"><Send size={16} /></button>
              </div>
              {offline && <div className="mt-2 flex items-center gap-1.5 text-xs text-amber-700"><Bot size={13} />Mesin lokal dipakai: AI tidak tersedia atau gagal.</div>}
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-sm">
            <button onClick={() => setPanel('ceklis')} className={'flex-1 rounded-md px-2 py-1.5 ' + (panel === 'ceklis' ? 'bg-white font-medium shadow-sm' : 'text-slate-600')}><ClipboardList size={14} className="mr-1 inline" />{mode === 'latihan' ? 'Ceklis' : 'Pelacak'}</button>
            <button onClick={() => setPanel('lembar')} className={'flex-1 rounded-md px-2 py-1.5 ' + (panel === 'lembar' ? 'bg-white font-medium shadow-sm' : 'text-slate-600')}>Penalaran klinis{domains.length ? ` (${domains.filter(d => lembar[d]?.trim()).length}/${domains.length})` : ''}</button>
          </div>
          {panel === 'ceklis' ? (mode === 'latihan' ? (
            <div className="card p-4">
              <div className="mb-2 flex items-center justify-between"><div className="lbl mb-0">Ceklis · {terdeteksi.size}/{x.checklist.length} terdeteksi</div><button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => { const n = x.checklist.find(c => !terdeteksi.has(c.id)); setHint(n ? n.t : 'Semua butir sudah terdeteksi. Tutup station dengan rapi.') }}><Lightbulb size={13} />Petunjuk</button></div>
              {hint && <div className="mb-3 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900"><b>Langkah yang belum terdeteksi:</b> {hint}</div>}
              <p className="mb-2 text-xs text-slate-500">Tanda centang berasal dari pelacak tindakan otomatis (perkiraan). Nilai akhir dari penguji berbasis bukti.</p>
              <ul className="max-h-[55dvh] space-y-1 overflow-y-auto pr-1">
                {x.checklist.map((c, i) => (
                  <li key={c.id}>
                    {c.sec && <div className="mt-2 text-[11px] font-semibold uppercase text-teal-700">{c.sec}</div>}
                    <div className="flex items-start gap-2 rounded-md p-1.5 text-xs">
                      {terdeteksi.has(c.id) ? <CheckCircle2 size={15} className="mt-px shrink-0 text-teal-600" /> : <Circle size={15} className="mt-px shrink-0 text-slate-300" />}
                      <span className={terdeteksi.has(c.id) ? 'text-slate-400' : 'text-slate-700'}>{i + 1}. {c.t}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="card p-4 text-sm text-slate-600"><div className="lbl">Mode ujian</div>Ceklis disembunyikan dan tidak ada petunjuk. Tindakan Anda tetap dicatat ({tr.filter(t => t.r === 'kandidat').length} baris). Evaluasi muncul setelah station berakhir.</div>
          )) : (
            <div className="card space-y-3 p-4">
              {domains.length ? <>
                <p className="text-xs text-slate-500">Isi sebelum mengakhiri station. Jawaban dinilai terhadap kunci kasus.</p>
                {domains.map(d => (
                  <div key={d}><label className="lbl" htmlFor={'lb-' + d}>{x.tipe === 'resep' && d === 'tatalaksana' ? 'Resep (R/ … S. …, pro)' : DOMAIN_LABEL[d]}</label>
                    <textarea id={'lb-' + d} data-domain={d} className="inp text-sm" rows={d === 'tatalaksana' && x.tipe === 'resep' ? 6 : 2} value={lembar[d] || ''} onChange={e => setLembar(l => ({ ...l, [d]: e.target.value }))} /></div>
                ))}
              </> : <p className="text-sm text-slate-500">Station ini tidak memiliki komponen penalaran klinis terpisah; penilaian sepenuhnya dari ceklis.</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
