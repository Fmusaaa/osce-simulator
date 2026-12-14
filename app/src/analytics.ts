// Analitik perkembangan dari riwayat percobaan (murni fungsi, mudah diuji).
import type { Attempt, Station } from './types'

export interface StationStat { sid: string; n: number; avg: number; best: number; last: number; trend: number[]; tren: number | null; rAvg: number | null }
export function statStation(st: Station[], att: Attempt[]): StationStat[] {
  return st.map(s => {
    const a = att.filter(x => x.sid === s.id)
    if (!a.length) return { sid: s.id, n: 0, avg: 0, best: 0, last: 0, trend: [], tren: null, rAvg: null }
    const sk = a.map(x => x.skor); const r = a.map(x => x.rSkor).filter((v): v is number => v != null)
    return { sid: s.id, n: a.length, avg: avg(sk), best: Math.max(...sk), last: sk[sk.length - 1], trend: sk, tren: sk.length > 1 ? sk[sk.length - 1] - sk[0] : null, rAvg: r.length ? avg(r) : null }
  })
}
const avg = (v: number[]) => Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10

export function statKategori(st: Station[], att: Attempt[]) {
  const m = new Map<string, { got: number; max: number }>()
  for (const a of att) {
    const s = st.find(x => x.id === a.sid); if (!s) continue
    for (const c of s.checklist) { const o = m.get(c.kat) || { got: 0, max: 0 }; o.got += (a.scores[c.id] || 0) * c.bobot; o.max += 2 * c.bobot; m.set(c.kat, o) }
  }
  return Array.from(m.entries()).map(([kat, o]) => ({ kat, pct: o.max ? Math.round((o.got / o.max) * 1000) / 10 : 0 })).sort((a, b) => a.pct - b.pct)
}

export function kesalahanTersering(st: Station[], att: Attempt[], n = 10) {
  const m = new Map<string, { sid: string; t: string; miss: number; dari: number }>()
  for (const a of att) {
    const s = st.find(x => x.id === a.sid); if (!s) continue
    for (const c of s.checklist) {
      const o = m.get(c.id) || { sid: s.id, t: c.t, miss: 0, dari: 0 }
      o.dari++; if ((a.scores[c.id] || 0) < 2) o.miss++; m.set(c.id, o)
    }
  }
  return Array.from(m.entries()).map(([id, o]) => ({ id, ...o, rate: o.miss / o.dari })).filter(x => x.miss > 0).sort((a, b) => b.miss - a.miss || b.rate - a.rate).slice(0, n)
}
export function ceTersering(st: Station[], att: Attempt[]) {
  const m = new Map<string, { t: string; n: number }>()
  for (const a of att) { const s = st.find(x => x.id === a.sid); for (const id of a.ce) { const c = s?.criticalErrors.find(z => z.id === id); const key = a.sid + '|' + id; const o = m.get(key) || { t: `${s?.nama || a.sid}: ${c?.t || id}`, n: 0 }; o.n++; m.set(key, o) } }
  return Array.from(m.values()).sort((a, b) => b.n - a.n).slice(0, 8)
}
export function skillTerlemah(st: Station[], ss: StationStat[], n = 5) {
  return ss.filter(x => x.n > 0).sort((a, b) => a.avg - b.avg).slice(0, n).map(x => ({ ...x, st: st.find(s => s.id === x.sid)! }))
}
/** Rekomendasi berbasis aturan: remedial → terlemah → belum disentuh per modul → kategori lemah. */
export function rekomendasi(st: Station[], att: Attempt[], pass: number) {
  const ss = statStation(st, att); const out: { sid?: string; teks: string; alasan: string }[] = []
  const lastUjian = (sid: string) => att.filter(a => a.sid === sid && a.mode === 'ujian').slice(-1)[0]
  for (const s of st) { const l = lastUjian(s.id); if (l && !l.lulus) out.push({ sid: s.id, teks: `Ulangi ${s.modul} · ${s.nama}`, alasan: `Ujian terakhir ${l.skor}${l.ce.length ? ' dengan critical error' : ''}` }) }
  for (const w of skillTerlemah(st, ss, 3)) if (w.avg < pass && !out.find(o => o.sid === w.sid)) out.push({ sid: w.sid, teks: `Latih lagi ${w.st.modul} · ${w.st.nama}`, alasan: `Rata-rata ${w.avg} di bawah ambang ${pass}` })
  const mods = Array.from(new Set(st.map(s => s.modul)))
  for (const m of mods) { const b = st.find(s => s.modul === m && !ss.find(x => x.sid === s.id)?.n); if (b) out.push({ sid: b.id, teks: `Coba ${b.modul} · ${b.nama}`, alasan: 'Belum pernah dikerjakan' }) }
  const kat = statKategori(st, att)[0]
  if (kat && kat.pct < 70) out.push({ teks: `Fokus kategori "${kat.kat}"`, alasan: `Rata-rata kategori ${kat.pct}%` })
  const ns = ss.filter(x => x.n === 1 && x.last >= pass)
  if (ns[0] && out.length < 6) { const s = st.find(z => z.id === ns[0].sid)!; out.push({ sid: s.id, teks: `Uji konsistensi ${s.nama} dengan kasus baru`, alasan: 'Baru lulus sekali' }) }
  return out.slice(0, 6)
}
/** Perbandingan butir antar dua percobaan pada station yang sama. */
export function bandingkan(s: Station, a: Attempt, b: Attempt) {
  return s.checklist.map(c => ({ id: c.id, t: c.t, a: a.scores[c.id] ?? 0, b: b.scores[c.id] ?? 0 })).filter(r => r.a !== r.b)
}
