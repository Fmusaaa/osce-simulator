import { BarChart3, BookOpen, Database, History, LayoutDashboard, Settings, Stethoscope } from 'lucide-react'
import { useEffect } from 'react'
import { getSample } from './ai'
import { store } from './store'
import { useRoute } from './ui'
import Dashboard from './pages/Dashboard'
import { ModuleList, SkillList } from './pages/Modules'
import Briefing from './pages/Briefing'
import Sim from './pages/Sim'
import Hasil from './pages/Hasil'
import Riwayat from './pages/Riwayat'
import Pengaturan from './pages/Pengaturan'
import { KelolaEdit, KelolaList, Materi } from './pages/Kelola'
import Analitik from './pages/Analitik'

const NAV = [
  { p: '/', l: 'Dashboard', i: LayoutDashboard },
  { p: '/modul', l: 'Modul', i: BookOpen },
  { p: '/analitik', l: 'Analitik', i: BarChart3 },
  { p: '/riwayat', l: 'Riwayat', i: History },
  { p: '/kelola', l: 'Kelola data', i: Database },
  { p: '/pengaturan', l: 'Pengaturan', i: Settings },
]

function Page({ r }: { r: string }) {
  const seg = r.split('/').filter(Boolean)
  switch (seg[0]) {
    case undefined: return <Dashboard />
    case 'modul': return seg[1] ? <SkillList mid={seg[1]} /> : <ModuleList />
    case 'station': return <Briefing sid={seg[1]} />
    case 'sim': return <Sim key={r} sid={seg[1]} mode={seg[2] === 'ujian' ? 'ujian' : 'latihan'} dur={Number(seg[3]) || 10} vid={decodeURIComponent(seg[4] || '')} seed={Number(seg[5]) || 1} />
    case 'hasil': return <Hasil key={seg[1]} aid={seg[1]} manual={seg[2] === 'nilai'} />
    case 'riwayat': return <Riwayat />
    case 'kelola': return seg[1] === 'materi' ? <Materi /> : seg[1] ? <KelolaEdit key={seg[1]} sid={seg[1]} /> : <KelolaList />
    case 'analitik': return <Analitik />
    case 'pengaturan': return <Pengaturan />
    default: return <p>Halaman tidak ditemukan.</p>
  }
}

export default function App() {
  const r = useRoute()
  useEffect(() => { store.connect(); getSample() }, [])
  const inSim = r.startsWith('/sim/')
  const active = (p: string) => p === '/' ? r === '/' : r.startsWith(p) || (p === '/modul' && (r.startsWith('/station') || r.startsWith('/hasil')))
  return (
    <div className="min-h-dvh">
      <header className="bg-navy-800 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <a href="#/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500"><Stethoscope size={18} /></span>
            <span><span className="block text-[15px] font-bold leading-tight">OSCE Simulator</span><span className="block text-[11px] text-navy-200">Modul 3.1 · 3.2 · 3.3</span></span>
          </a>
          {!inSim && <nav className="hidden gap-1 md:flex">{NAV.map(n => <a key={n.p} href={'#' + n.p} className={'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ' + (active(n.p) ? 'bg-white/15 font-medium' : 'text-navy-100 hover:bg-white/10')}><n.i size={15} />{n.l}</a>)}</nav>}
        </div>
      </header>
      <main className={'mx-auto max-w-6xl px-4 sm:px-6 ' + (inSim ? 'pb-4 pt-0' : 'py-6 pb-24 md:pb-10')}><Page r={r} /></main>
      {!inSim && (
        <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-slate-200 bg-white md:hidden">
          {NAV.map(n => <a key={n.p} href={'#' + n.p} className={'flex flex-col items-center gap-0.5 py-2 text-[10px] ' + (active(n.p) ? 'text-teal-700' : 'text-slate-500')}><n.i size={19} />{n.l.split(' ')[0]}</a>)}
        </nav>
      )}
    </div>
  )
}
