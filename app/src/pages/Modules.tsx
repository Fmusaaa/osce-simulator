import { BookOpen, Clock, Play } from 'lucide-react'
import { MODULS } from '../store'
import { Bar, LV_CLS, PageHead, ScoreBadge, StatusChip, TIPE_LABEL, useStore } from '../ui'

export function ModuleList() {
  const s = useStore(); const st = s.stations()
  return (
    <div>
      <PageHead title="Modul" sub="Pilih modul untuk melihat 10 skill lab-nya." />
      <div className="grid gap-4 md:grid-cols-3">
        {MODULS.filter(m => st.some(x => x.modul === m.id)).map(m => {
          const ms = st.filter(x => x.modul === m.id)
          const ok = ms.filter(x => s.status(x.id) === 'Sudah dikerjakan').length
          return (
            <a key={m.id} href={'#/modul/' + m.id} className="card block p-5 transition hover:border-teal-500 hover:shadow">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-navy-700 text-white"><BookOpen size={20} /></div>
              <div className="text-lg font-bold text-navy-900">{m.nama}</div>
              <div className="mb-4 text-sm text-slate-500">{m.judul}</div>
              <Bar v={ok / ms.length * 100} /><div className="mt-1 text-xs text-slate-500">{ok}/{ms.length} station lulus</div>
            </a>
          )
        })}
      </div>
    </div>
  )
}

export function SkillList({ mid }: { mid: string }) {
  const s = useStore(); const m = MODULS.find(x => x.id === mid)
  const st = s.stations().filter(x => x.modul === mid)
  if (!m) return <p>Modul tidak ditemukan.</p>
  return (
    <div>
      <PageHead title={m.nama} sub={m.judul} back="/modul" />
      <div className="grid gap-3 md:grid-cols-2">
        {st.map(x => (
          <div key={x.id} className="card flex flex-col p-4">
            <div className="mb-1 flex items-start justify-between gap-2">
              <div className="text-xs font-semibold text-teal-700">SKILL LAB {x.no} · {TIPE_LABEL[x.tipe]}</div>
              <StatusChip s={s.status(x.id)} />
            </div>
            <div className="font-semibold text-navy-900">{x.nama}</div>
            <p className="mt-1 flex-1 text-sm text-slate-600">{x.deskripsi}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className={'chip ' + (LV_CLS[x.kesulitan] || '')}>{x.kesulitan}</span>
              <span className="chip bg-slate-100 text-slate-600"><Clock size={12} />{s.settings.durasiOverride || x.durasi} menit</span>
              <span className="chip bg-slate-100 text-slate-600">{x.checklist.length} butir</span>
              <span className="chip bg-slate-100 text-slate-600">{x.kasus.length} kasus</span>{x.kasus.some(v => v.src === 'latihan') && <span className="chip bg-amber-50 text-amber-700">ada kasus latihan</span>}{x.custom && <span className="chip bg-sky-50 text-sky-800">dari materi</span>}
              {x.diedit && <span className="chip bg-navy-50 text-navy-700">diedit</span>}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-sm text-slate-500">Terbaik: <ScoreBadge n={s.best(x.id)} pass={s.settings.passMark} /></span>
              <a href={'#/station/' + x.id} className="btn-primary"><Play size={15} />Mulai</a>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
