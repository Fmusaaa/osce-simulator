// Penyimpanan: db artifact per pengguna (data/users/<id>) bila tersedia, cadangan localStorage.
import base from './data/stations.json'
import type { Attempt, Modul, Settings, Station, Status } from './types'
import { DEFAULT_SETTINGS } from './types'

export const MODULS: Modul[] = base.modul
export const BASE: Station[] = base.stations as Station[]

const LS = 'osce-sim-v1'
type Local = { settings: Settings; ov: Record<string, Station>; att: Attempt[]; studied: string[] }
function loadLocal(): Local {
  try {
    const r = JSON.parse(localStorage.getItem(LS) || 'null')
    if (r) return { settings: { ...DEFAULT_SETTINGS, ...r.settings }, ov: r.ov || {}, att: r.att || [], studied: r.studied || [] }
  } catch { /* storage tidak tersedia */ }
  return { settings: { ...DEFAULT_SETTINGS }, ov: {}, att: [], studied: [] }
}
function saveLocal(s: Local) { try { localStorage.setItem(LS, JSON.stringify(s)) } catch { /* abaikan */ } }

type Listener = () => void
class Store {
  s: Local = loadLocal()
  mode: 'lokal' | 'cloud' = 'lokal'
  private db: any = null
  private uid: string | null = null
  private ls = new Set<Listener>()
  sub(f: Listener) { this.ls.add(f); return () => { this.ls.delete(f) } }
  private emit() { this.s = { ...this.s }; saveLocal(this.s); this.ls.forEach(f => f()) }

  async connect() {
    const c = (window as any).claude
    if (!c?.use) return
    try {
      const db = await c.use('db'); const user = await c.use('user')
      if (!db || !user) return
      const uid = await user.id(); if (!uid) return
      const snap = await db.collection('data/users/' + uid).get()
      if (snap?.metadata?.fromCache) return // jangan menimpa apa pun dari cache
      this.db = db; this.uid = uid; this.mode = 'cloud'
      const remote: Local = { settings: { ...DEFAULT_SETTINGS }, ov: {}, att: [], studied: [] }
      let any = false
      for (const d of snap.docs) {
        any = true; const v = d.data(); const id: string = d.id
        if (id === 'settings') remote.settings = { ...DEFAULT_SETTINGS, ...v.v }
        else if (id === 'studied') remote.studied = v.v || []
        else if (id.startsWith('ov_')) remote.ov[v.v.id] = v.v
        else if (id.startsWith('att_')) remote.att.push(v.v)
      }
      if (!any) {
        // pertama kali di cloud: pindahkan data lokal milik pengguna ini (bukan data awal)
        await this.w('settings', this.s.settings); await this.w('studied', this.s.studied)
        for (const o of Object.values(this.s.ov)) await this.w('ov_' + o.id, o)
        for (const a of this.s.att) await this.w('att_' + a.id, a)
      } else {
        remote.att.sort((a, b) => a.start - b.start); this.s = remote
      }
      this.emit()
    } catch { this.mode = 'lokal' }
  }
  private async w(key: string, v: unknown) {
    if (!this.db || !this.uid) return
    try { await this.db.doc('data/users/' + this.uid + '/' + key).set({ v }) } catch { /* tetap tersimpan lokal */ }
  }
  private async del(key: string) {
    if (!this.db || !this.uid) return
    try { await this.db.doc('data/users/' + this.uid + '/' + key).delete() } catch { /* abaikan */ }
  }

  get settings() { return this.s.settings }
  setSettings(p: Partial<Settings>) { this.s.settings = { ...this.s.settings, ...p }; this.emit(); this.w('settings', this.s.settings) }

  stations(): Station[] { return BASE.map(b => this.s.ov[b.id] || b) }
  station(id: string) { return this.s.ov[id] || BASE.find(b => b.id === id) }
  saveStation(st: Station) { const v = { ...st, diedit: true }; this.s.ov[st.id] = v; this.emit(); this.w('ov_' + st.id, v) }
  resetStation(id: string) { delete this.s.ov[id]; this.emit(); this.del('ov_' + id) }

  markStudied(id: string) { if (!this.s.studied.includes(id)) { this.s.studied = [...this.s.studied, id]; this.emit(); this.w('studied', this.s.studied) } }
  attempts(sid?: string) { return sid ? this.s.att.filter(a => a.sid === sid) : this.s.att }
  addAttempt(a: Attempt) { this.s.att = [...this.s.att.filter(x => x.id !== a.id), a]; this.emit(); this.w('att_' + a.id, a) }
  deleteAttempt(id: string) { this.s.att = this.s.att.filter(a => a.id !== id); this.emit(); this.del('att_' + id) }

  status(sid: string): Status {
    const at = this.attempts(sid)
    const uj = at.filter(a => a.mode === 'ujian')
    if (uj.length) { const last = uj[uj.length - 1]; return last.lulus ? 'Sudah dikerjakan' : 'Perlu remedial' }
    if (at.length || this.s.studied.includes(sid)) return 'Sedang dipelajari'
    return 'Belum dikerjakan'
  }
  best(sid: string) { const a = this.attempts(sid); return a.length ? Math.max(...a.map(x => x.skor)) : null }
}
export const store = new Store()

export function predikat(n: number) {
  if (n >= 90) return 'Sangat Baik'; if (n >= 80) return 'Baik'; if (n >= 70) return 'Cukup'; return 'Perlu Perbaikan'
}
export function hitungSkor(st: Station, scores: Record<string, number>) {
  let got = 0, max = 0
  for (const c of st.checklist) { got += (scores[c.id] || 0) * c.bobot; max += 2 * c.bobot }
  return max ? Math.round((got / max) * 1000) / 10 : 0
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
