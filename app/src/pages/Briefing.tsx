import { AlertTriangle, Bot, Clock, GraduationCap, Info, Play, Timer } from 'lucide-react'
import { useState } from 'react'
import { LV_CLS, PageHead, ScoreBadge, StatusChip, TIPE_LABEL, fmtDate, go, useAiState, useStore } from '../ui'
import { getSample } from '../ai'

export default function Briefing({ sid }: { sid: string }) {
  const s = useStore(); const ai = useAiState(); getSample()
  const x = s.station(sid)
  const [mode, setMode] = useState<'latihan' | 'ujian'>('latihan')
  const [dur, setDur] = useState<number>(s.settings.durasiOverride || x?.durasi || 10)
  if (!x) return <p>Station tidak ditemukan.</p>
  const hist = s.attempts(sid).slice().reverse()
  const durs = Array.from(new Set([7, 10, 15, x.durasi])).sort((a, b) => a - b)
  return (
    <div>
      <PageHead title={x.nama} sub={`Modul ${x.modul} · Skill lab ${x.no} · ${TIPE_LABEL[x.tipe]}`} back={'/modul/' + x.modul} right={<StatusChip s={s.status(sid)} />} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="card p-5">
            <div className="lbl">Instruksi kandidat</div>
            <p className="text-[15px] leading-relaxed text-slate-800">{x.instruksi}</p>
            <div className="lbl mt-4">Pasien</div>
            <p className="text-sm text-slate-700">{x.pasien}</p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <span className={'chip ' + (LV_CLS[x.kesulitan] || '')}>{x.kesulitan}</span>
              <span className="chip bg-slate-100 text-slate-600">{x.checklist.length} butir ceklis</span>
              <span className="chip bg-slate-100 text-slate-600">Sumber ceklis: {x.sumber}</span>
            </div>
          </div>
          {x.kasusSumber === 'latihan' && (
            <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div><b>Kasus latihan, bukan kasus resmi.</b> Ceklisnya dari buku panduan, tetapi cerita pasien dan temuannya dibuat untuk latihan dan belum divalidasi dosen. Ganti dengan kasus dosen di Kelola Data bila ada.</div>
            </div>
          )}
          {x.kasusCatatan && <div className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700"><Info size={18} className="mt-0.5 shrink-0 text-teal-600" />{x.kasusCatatan}</div>}
          {x.catatanSumber && <div className="flex gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900"><Info size={18} className="mt-0.5 shrink-0" /><div><b>Catatan ceklis:</b> {x.catatanSumber}</div></div>}
          {(x.tipe === 'pemeriksaan' || x.tipe === 'prosedur') && (
            <div className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700"><Info size={18} className="mt-0.5 shrink-0 text-teal-600" /><div>Station ini keterampilan tangan. Di simulator Anda <b>mendeskripsikan</b> tiap langkah lewat tab <b>Tindakan</b> (mis. "Saya mencuci tangan 6 langkah"). Latihan ini melatih urutan dan kelengkapan, bukan pengganti praktik di manekin.</div></div>
          )}
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <div className="lbl">Mode</div>
            <div className="grid grid-cols-2 gap-2">
              {(['latihan', 'ujian'] as const).map(m => (
                <button key={m} onClick={() => setMode(m)} className={'rounded-lg border p-3 text-left text-sm transition ' + (mode === m ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-600/20' : 'border-slate-200 hover:bg-slate-50')}>
                  {m === 'latihan' ? <GraduationCap size={18} className="mb-1 text-teal-700" /> : <Timer size={18} className="mb-1 text-navy-700" />}
                  <div className="font-semibold capitalize text-slate-800">{m}</div>
                  <div className="text-xs text-slate-500">{m === 'latihan' ? 'Petunjuk, ceklis terlihat' : 'Tanpa petunjuk, ceklis tersembunyi'}</div>
                </button>
              ))}
            </div>
            <div className="lbl mt-4">Durasi</div>
            <div className="flex flex-wrap gap-2">
              {durs.map(d => <button key={d} onClick={() => setDur(d)} className={'chip px-3 py-1.5 text-sm ' + (dur === d ? 'bg-navy-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')}><Clock size={13} />{d} menit</button>)}
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              <Bot size={15} className="mt-0.5 shrink-0 text-teal-600" />
              {ai === 'ada' ? 'Pasien dan penguji memakai Claude. Saat pertama dipakai, Claude akan meminta izin Anda.' : ai === 'cek' ? 'Mengecek ketersediaan AI…' : ai === 'ditolak' ? 'Izin AI ditolak. Simulator memakai mode tanpa AI dan Anda menilai sendiri dengan ceklis.' : 'AI tidak tersedia di tampilan ini. Pasien memakai jawaban sederhana dari fakta kasus dan Anda menilai sendiri dengan ceklis.'}
            </div>
            <button className="btn-accent mt-4 w-full py-2.5" onClick={() => { if (mode === 'latihan') s.markStudied(sid); go(`/sim/${sid}/${mode}/${dur}`) }}><Play size={16} />Mulai station</button>
          </div>
          <div className="card p-5">
            <div className="lbl">Riwayat station ini</div>
            {hist.length ? hist.slice(0, 5).map(a => (
              <a key={a.id} href={'#/hasil/' + a.id} className="flex justify-between border-b border-slate-100 py-2 text-sm last:border-0 hover:bg-slate-50">
                <span className="text-slate-600">{fmtDate(a.end)} · {a.mode}</span><ScoreBadge n={a.skor} pass={a.ambang} />
              </a>)) : <p className="text-sm text-slate-500">Belum pernah dikerjakan.</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
