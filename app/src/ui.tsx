import { useEffect, useState, useSyncExternalStore } from 'react'
import { store } from './store'
import type { Status, Tipe } from './types'
import { aiState, onAi } from './ai'

export function useStore() {
  useSyncExternalStore(f => store.sub(f), () => store.s)
  return store
}
export function useAiState() { return useSyncExternalStore(onAi, () => aiState) }

export function useRoute() {
  const [h, setH] = useState(location.hash.slice(1) || '/')
  useEffect(() => { const f = () => { setH(location.hash.slice(1) || '/'); window.scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return h
}
export const go = (p: string) => { location.hash = p }

export const STATUS_CLS: Record<Status, string> = {
  'Belum dikerjakan': 'bg-slate-100 text-slate-600',
  'Sedang dipelajari': 'bg-amber-100 text-amber-800',
  'Sudah dikerjakan': 'bg-teal-100 text-teal-800',
  'Perlu remedial': 'bg-rose-100 text-rose-700',
}
export function StatusChip({ s }: { s: Status }) { return <span className={'chip ' + STATUS_CLS[s]}>{s}</span> }

export const TIPE_LABEL: Record<Tipe, string> = { anamnesis: 'Anamnesis', pemeriksaan: 'Pemeriksaan fisik', prosedur: 'Prosedur', komunikasi: 'Komunikasi & edukasi', resep: 'Resep & perhitungan' }
export const LV_CLS: Record<string, string> = { Mudah: 'bg-emerald-50 text-emerald-700', Sedang: 'bg-sky-50 text-sky-700', Sulit: 'bg-violet-50 text-violet-700' }

export function ScoreBadge({ n, pass }: { n: number | null; pass: number }) {
  if (n == null) return <span className="text-sm text-slate-400">—</span>
  return <span className={'font-semibold tabular-nums ' + (n >= pass ? 'text-teal-700' : 'text-rose-600')}>{n.toFixed(n % 1 ? 1 : 0)}</span>
}

export function Bar({ v, cls = 'bg-teal-600' }: { v: number; cls?: string }) {
  return <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100"><div className={'h-full rounded-full ' + cls} style={{ width: Math.max(0, Math.min(100, v)) + '%' }} /></div>
}

export function PageHead({ title, sub, back, right }: { title: string; sub?: string; back?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {back && <a href={'#' + back} className="mb-1 inline-block text-sm text-teal-700 hover:underline">← Kembali</a>}
        <h1 className="text-xl font-bold text-navy-900 sm:text-2xl">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const fmtDate = (t: number) => new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function Spark({ data, pass, w = 220, h = 56 }: { data: number[]; pass?: number; w?: number; h?: number }) {
  if (!data.length) return null
  const xs = (i: number) => data.length === 1 ? w / 2 : 6 + (i * (w - 12)) / (data.length - 1)
  const ys = (v: number) => h - 6 - (v / 100) * (h - 12)
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible" role="img" aria-label={'Perkembangan nilai: ' + data.join(', ')}>
      {pass != null && <line x1={0} x2={w} y1={ys(pass)} y2={ys(pass)} stroke="#cbd5e1" strokeDasharray="3 3" />}
      <polyline fill="none" stroke="#0d9488" strokeWidth={2} points={data.map((v, i) => `${xs(i)},${ys(v)}`).join(' ')} />
      {data.map((v, i) => <circle key={i} cx={xs(i)} cy={ys(v)} r={3} fill={pass != null && v < pass ? '#e11d48' : '#1f3d63'}><title>{v}</title></circle>)}
    </svg>
  )
}
export const SRC_LABEL: Record<string, string> = { buku: 'Kasus buku panduan', latihan: 'Kasus latihan (belum divalidasi)', dosen: 'Kasus dari dosen', materi: 'Kasus dari materi (diverifikasi pengguna)' }
export const SRC_CLS: Record<string, string> = { buku: 'bg-teal-50 text-teal-800', latihan: 'bg-amber-50 text-amber-800', dosen: 'bg-navy-50 text-navy-700', materi: 'bg-sky-50 text-sky-800' }
