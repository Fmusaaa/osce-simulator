// Penyimpanan: db artifact per pengguna (data/users/<id>) bila tersedia, cadangan localStorage.
import base from './data/stations.json'
import type { Attempt, Draft, Modul, Settings, Station, Status } from './types'
import { DEFAULT_SETTINGS } from './types'

export const MODULS: Modul[] = [...base.modul, { id: 'materi', nama: 'Dari materi', judul: 'Station hasil impor materi yang sudah diverifikasi' }]
export const BASE: Station[] = base.stations as unknown as Station[]

const LS = 'osce-sim-v1'
type Local = { settings: Settings; ov: Record<string, Station>; cs: Record<string, Station>; att: Attempt[]; studied: string[]; drafts: Record<string, Draft> }
const empty = (): Local => ({ settings: { ...DEFAULT_SETTINGS }, ov: {}, cs: {}, att: [], studied: [], drafts: {} })

/** Normalisasi percobaan versi lama (sebelum engine kasus) agar riwayat tidak hilang. */
export function normAttempt(a: any): Attempt {
  return {
    ...a,
    kasus: a.kasus || { vid: '?', seed: 0, src: 'latihan', nama: '-', sapaan: '', jk: 'L', usia: 0, kerja: '', karakter: '', label: 'Kasus versi lama', instruksi: '', fakta: [], temuan: [], penunjang: [], kunci: {} },
    rubrik: a.rubrik || 'lama', actions: a.actions || [], bukti: a.bukti || {}, ceAlasan: a.ceAlasan || {},
    lembar: a.lembar || {}, rScores: a.rScores || {}, rAlasan: a.rAlasan || {}, rSkor: a.rSkor ?? null, faktaTergali: a.faktaTergali || [],
    penilai: a.penilai === 'mandiri' ? 'otomatis' : a.penilai || 'otomatis',
  }
}
function loadLocal(): Local {
  try {
    const r = JSON.parse(localStorage.getItem(LS) || 'null')
    if (r) return { settings: { ...DEFAULT_SETTINGS, ...r.settings }, ov: r.ov || {}, cs: r.cs || {}, att: (r.att || []).map(normAttempt), studied: r.studied || [], drafts: r.drafts || {} }
  } catch { /* storage tidak tersedia */ }
  return empty()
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
      if (snap?.metadata?.fromCache) return
      this.db = db; this.uid = uid; this.mode = 'cloud'
      const remote = empty(); let any = false
      for (const d of snap.docs) {
        any = true; const v = d.data(); const id: string = d.id
        if (id === 'settings') remote.settings = { ...DEFAULT_SETTINGS, ...v.v }
        else if (id === 'studied') remote.studied = v.v || []
        else if (id.startsWith('ov_')) remote.ov[v.v.id] = v.v
        else if (id.startsWith('cs_')) remote.cs[v.v.id] = v.v
        else if (id.startsWith('dr_')) remote.drafts[v.v.id] = v.v
        else if (id.startsWith('att_')) remote.att.push(normAttempt(v.v))
      }
      if (!any) {
        await this.w('settings', this.s.settings); await this.w('studied', this.s.studied)
        for (const o of Object.values(this.s.ov)) await this.w('ov_' + o.id, o)
        for (const o of Object.values(this.s.cs)) await this.w('cs_' + o.id, o)
        for (const o of Object.values(this.s.drafts)) await this.w('dr_' + o.id, o)
        for (const a of this.s.att) await this.w('att_' + a.id, a)
      } else { remote.att.sort((a, b) => a.start - b.start); this.s = remote }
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

  stations(): Station[] { return [...BASE.map(b => this.s.ov[b.id] || b), ...Object.values(this.s.cs).sort((a, b) => a.no - b.no)] }
  station(id: string): Station | undefined { return this.s.ov[id] || this.s.cs[id] || BASE.find(b => b.id === id) }
  saveStation(st: Station) {
    if (st.custom) { this.s.cs = { ...this.s.cs, [st.id]: st }; this.emit(); this.w('cs_' + st.id, st); return }
    const v = { ...st, diedit: true }; this.s.ov = { ...this.s.ov, [st.id]: v }; this.emit(); this.w('ov_' + st.id, v)
  }
  resetStation(id: string) { const o = { ...this.s.ov }; delete o[id]; this.s.ov = o; this.emit(); this.del('ov_' + id) }
  deleteCustom(id: string) { const o = { ...this.s.cs }; delete o[id]; this.s.cs = o; this.emit(); this.del('cs_' + id) }

  drafts() { return Object.values(this.s.drafts).sort((a, b) => b.dibuat - a.dibuat) }
  saveDraft(d: Draft) { this.s.drafts = { ...this.s.drafts, [d.id]: d }; this.emit(); this.w('dr_' + d.id, d) }
  deleteDraft(id: string) { const o = { ...this.s.drafts }; delete o[id]; this.s.drafts = o; this.emit(); this.del('dr_' + id) }

  markStudied(id: string) { if (!this.s.studied.includes(id)) { this.s.studied = [...this.s.studied, id]; this.emit(); this.w('studied', this.s.studied) } }
  attempts(sid?: string) { return sid ? this.s.att.filter(a => a.sid === sid) : this.s.att }
  addAttempt(a: Attempt) { this.s.att = [...this.s.att.filter(x => x.id !== a.id), a]; this.emit(); this.w('att_' + a.id, a) }
  deleteAttempt(id: string) { this.s.att = this.s.att.filter(a => a.id !== id); this.emit(); this.del('att_' + id) }

  status(sid: string): Status {
    const at = this.attempts(sid)
    const uj = at.filter(a => a.mode === 'ujian')
    if (uj.length) return uj[uj.length - 1].lulus ? 'Sudah dikerjakan' : 'Perlu remedial'
    if (at.length || this.s.studied.includes(sid)) return 'Sedang dipelajari'
    return 'Belum dikerjakan'
  }
  best(sid: string) { const a = this.attempts(sid); return a.length ? Math.max(...a.map(x => x.skor)) : null }
  varianTerpakai(sid: string) { return this.attempts(sid).map(a => a.kasus.vid) }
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
