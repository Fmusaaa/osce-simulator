import { AlertTriangle, Bot, Clock, GraduationCap, Info, Play, Shuffle, Timer, PlayCircle } from 'lucide-react'
import { useState } from 'react'
import { getSample } from '../ai'
import { pilihVarian, varianLabel } from '../engine'
import { LV_CLS, PageHead, SRC_CLS, SRC_LABEL, ScoreBadge, Spark, StatusChip, TIPE_LABEL, fmtDate, go, useAiState, useStore } from '../ui'

export default function Briefing({ sid }: { sid: string }) {
  const s = useStore(); const ai = useAiState(); getSample()
  const x = s.station(sid)
  const [mode, setMode] = useState<'latihan' | 'ujian'>('latihan')
  const [dur, setDur] = useState<number>(s.settings.durasiOverride || x?.durasi || 10)
  const [vsel, setVsel] = useState<string>('acak')
  if (!x) return <p>Station tidak ditemukan.</p>
  const hist = s.attempts(sid)
  const durs = Array.from(new Set([7, 10, 15, x.durasi])).sort((a, b) => a - b)
  const nLatihan = x.kasus.filter(v => v.src === 'latihan').length
  function mulai(sama?: { vid: string; seed: number }) {
    const seed = sama?.seed ?? (Date.now() % 1e9)
    const vid = sama?.vid ?? (vsel === 'acak' ? pilihVarian(x!, s.varianTerpakai(sid), seed).id : vsel)
    if (mode === 'latihan') s.markStudied(sid)
    go(`/sim/${sid}/${mode}/${dur}/${encodeURIComponent(vid)}/${seed}`)
  }
  return (
    <div>
      <PageHead title={x.nama} sub={`Modul ${x.modul} · Skill lab ${x.no} · ${TIPE_LABEL[x.tipe]}`} back={'/modul/' + x.modul} right={<StatusChip s={s.status(sid)} />} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="card p-5">
            <div className="lbl">Tentang station</div>
            <p className="text-[15px] leading-relaxed text-slate-800">{x.deskripsi}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className={'chip ' + (LV_CLS[x.kesulitan] || '')}>{x.kesulitan}</span>
              <span className="chip bg-slate-100 text-slate-600">{x.checklist.length} butir ceklis</span>
              <span className="chip bg-slate-100 text-slate-600">{x.kasus.length} varian kasus</span>
              <span className="chip bg-slate-100 text-slate-600">{x.criticalErrors.length} critical error</span>
            </div>
            <div className="lbl mt-4">Sumber materi</div>
            <p className="text-sm text-slate-700">Ceklis: {x.sumber}</p>
            {x.materi?.map((m, i) => <p key={i} className="mt-1 text-xs text-slate-500">{m.file}, hlm. {m.halaman}{m.kutipan ? ` — "${m.kutipan}"` : ''}</p>)}
            <p className="mt-1 text-xs text-slate-500">Instruksi kandidat dan identitas pasien diacak saat station dimulai, lalu ditampilkan di ruang simulasi.</p>
          </div>

          <div className="card p-5">
            <div className="lbl">Varian kasus</div>
            <div className="space-y-2">
              <label className={'flex cursor-pointer items-start gap-3 rounded-lg border p-3 ' + (vsel === 'acak' ? 'border-teal-600 bg-teal-50' : 'border-slate-200')}>
                <input type="radio" name="v" className="mt-1 accent-teal-600" checked={vsel === 'acak'} onChange={() => setVsel('acak')} />
                <span className="text-sm"><b className="flex items-center gap-1.5 text-slate-800"><Shuffle size={14} />Acak kasus baru</b><span className="text-xs text-slate-500">Memilih varian yang belum/jarang Anda kerjakan, dengan identitas pasien baru.</span></span>
              </label>
              {x.kasus.map((v, i) => (
                <label key={v.id} className={'flex cursor-pointer items-start gap-3 rounded-lg border p-3 ' + (vsel === v.id ? 'border-teal-600 bg-teal-50' : 'border-slate-200')}>
                  <input type="radio" name="v" className="mt-1 accent-teal-600" checked={vsel === v.id} onChange={() => setVsel(v.id)} />
                  <span className="text-sm"><b className="text-slate-800">Varian {String.fromCharCode(65 + i)}</b> <span className={'chip ml-1 ' + SRC_CLS[v.src]}>{SRC_LABEL[v.src]}</span>
                    <span className="block text-xs text-slate-500">{v.jk === 'L' ? 'Laki-laki' : 'Perempuan'}, {v.usia[0] === v.usia[1] ? v.usia[0] : `${v.usia[0]}–${v.usia[1]}`} tahun · dikerjakan {hist.filter(a => a.kasus.vid === v.id).length}×</span></span>
                </label>
              ))}
            </div>
          </div>

          {nLatihan > 0 && (
            <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div><b>{nLatihan} dari {x.kasus.length} varian adalah kasus latihan.</b> Ceklisnya dari buku panduan, tetapi cerita pasien, temuan, dan kunci penalarannya dibuat untuk latihan dan belum divalidasi dosen. Critical error adalah usulan latihan. Ganti dengan kasus dosen di Kelola data bila ada.</div>
            </div>
          )}
          {x.catatanSumber && <div className="flex gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900"><Info size={18} className="mt-0.5 shrink-0" /><div><b>Catatan ceklis:</b> {x.catatanSumber}</div></div>}
          {(x.tipe === 'pemeriksaan' || x.tipe === 'prosedur') && (
            <div className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700"><Info size={18} className="mt-0.5 shrink-0 text-teal-600" /><div>Station keterampilan tangan: <b>deskripsikan</b> tiap langkah lewat tab <b>Tindakan</b>. Hasil pemeriksaan dibacakan dari data kasus. Ini melatih urutan dan kelengkapan, bukan pengganti praktik di manekin.</div></div>
          )}
          {x.video.length > 0 && (
            <div className="card p-5">
              <div className="lbl flex items-center gap-1.5"><PlayCircle size={14} className="text-rose-600" />Video peragaan</div>
              <ul className="space-y-2">{x.video.map(v => <li key={v.u}><a href={v.u} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-teal-700 hover:underline">{v.t}</a><div className="text-xs text-slate-500">{v.ch} · {v.n}</div></li>)}</ul>
              <p className="mt-2 text-xs text-slate-500">Video pendukung dari YouTube; ceklis resmi tetap yang di buku panduan.</p>
            </div>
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
              {ai === 'ada' ? 'Pasien dan penguji memakai Claude. Saat pertama dipakai, Claude akan meminta izin Anda.' : ai === 'cek' ? 'Mengecek ketersediaan AI…' : ai === 'ditolak' ? 'Izin AI ditolak. Pasien dan penilaian memakai mesin lokal; skor perlu Anda verifikasi.' : ai === 'sibuk' ? 'AI sedang dibatasi. Mesin lokal dipakai sementara.' : 'AI tidak tersedia di tampilan ini. Pasien dan penilaian memakai mesin lokal; skor perlu Anda verifikasi.'}
            </div>
            <button className="btn-accent mt-4 w-full py-2.5" onClick={() => mulai()}><Play size={16} />Mulai station</button>
          </div>
          <div className="card p-5">
            <div className="lbl">Perkembangan nilai</div>
            {hist.length ? <>
              <Spark data={hist.map(a => a.skor)} pass={s.settings.passMark} />
              <div className="mt-2 space-y-0.5">
                {hist.slice().reverse().slice(0, 6).map(a => (
                  <div key={a.id} className="flex items-center justify-between gap-2 border-b border-slate-100 py-1.5 text-sm last:border-0">
                    <a href={'#/hasil/' + a.id} className="min-w-0 truncate text-slate-600 hover:underline">{fmtDate(a.end)} · {a.mode} · {varianLabel(x, a.kasus.vid)}</a>
                    <span className="flex items-center gap-2"><ScoreBadge n={a.skor} pass={a.ambang} />
                      <button className="text-xs text-teal-700 hover:underline" onClick={() => mulai({ vid: a.kasus.vid, seed: a.kasus.seed })} title="Ulangi kasus yang sama dengan rubrik yang sama">ulang</button></span>
                  </div>))}
              </div>
            </> : <p className="text-sm text-slate-500">Belum pernah dikerjakan.</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
