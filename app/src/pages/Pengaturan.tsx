import { Cloud, Download, HardDrive, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { normAttempt } from '../store'
import { PageHead, useAiState, useStore } from '../ui'

export default function Pengaturan() {
  const s = useStore(); const ai = useAiState(); const st = s.settings
  const f = useRef<HTMLInputElement>(null); const [msg, setMsg] = useState('')
  function exportAll() {
    const blob = new Blob([JSON.stringify({ app: 'osce-sim', v: 1, settings: st, ov: s.s.ov, cs: s.s.cs, drafts: s.s.drafts, att: s.s.att, studied: s.s.studied }, null, 1)], { type: 'application/json' })
    const u = URL.createObjectURL(blob); const el = document.createElement('a'); el.href = u; el.download = 'osce-simulator-cadangan.json'; el.click(); URL.revokeObjectURL(u)
  }
  async function importAll(file: File) {
    try {
      const j = JSON.parse(await file.text())
      if (j.app !== 'osce-sim') throw new Error('bukan file cadangan simulator ini')
      s.setSettings(j.settings || {})
      for (const o of Object.values(j.ov || {}) as any[]) s.saveStation(o)
      for (const o of Object.values(j.cs || {}) as any[]) s.saveStation({ ...o, custom: true })
      for (const o of Object.values(j.drafts || {}) as any[]) s.saveDraft(o)
      for (const a of j.att || []) s.addAttempt(normAttempt(a))
      setMsg(`Dipulihkan: ${(j.att || []).length} percobaan, ${Object.keys(j.ov || {}).length} station yang diedit.`)
    } catch (e: any) { setMsg('Gagal memulihkan: ' + e.message) }
  }
  return (
    <div className="max-w-2xl">
      <PageHead title="Pengaturan" />
      <div className="card space-y-5 p-5">
        <div><label className="lbl">Nama panggilan (opsional)</label><input className="inp" value={st.nama} onChange={e => s.setSettings({ nama: e.target.value })} placeholder="mis. Musa" /></div>
        <div>
          <label className="lbl">Ambang lulus: {st.passMark}</label>
          <input type="range" min={50} max={90} step={5} value={st.passMark} onChange={e => s.setSettings({ passMark: Number(e.target.value) })} className="w-full accent-teal-600" />
          <p className="text-xs text-slate-500">Buku panduan tidak menetapkan ambang di luar ketentuan Prodi. Sesuaikan dengan aturan yang berlaku untuk angkatan Anda.</p>
        </div>
        <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 accent-teal-600" checked={st.ceFail} onChange={e => s.setSettings({ ceFail: e.target.checked })} /><span className="text-sm text-slate-700"><b>Critical error = belum lulus</b><br /><span className="text-xs text-slate-500">Bila aktif, satu critical error membuat station tidak lulus walau nilainya di atas ambang.</span></span></label>
        <div>
          <label className="lbl">Durasi semua station</label>
          <select className="inp" value={st.durasiOverride ?? ''} onChange={e => s.setSettings({ durasiOverride: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Ikuti durasi tiap station</option><option value="7">7 menit</option><option value="10">10 menit</option><option value="15">15 menit</option>
          </select>
        </div>
        <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 accent-teal-600" checked={st.aiPasien} onChange={e => s.setSettings({ aiPasien: e.target.checked })} /><span className="text-sm text-slate-700"><b>Pasien virtual memakai AI</b><br /><span className="text-xs text-slate-500">Matikan untuk mode hemat: pasien menjawab sederhana dari fakta kasus. Status AI sekarang: {ai === 'ada' ? 'tersedia' : ai === 'ditolak' ? 'izin ditolak' : ai === 'sibuk' ? 'dibatasi sementara' : ai === 'cek' ? 'mengecek' : 'tidak tersedia'}.</span></span></label>
      </div>

      <div className="card mt-4 space-y-3 p-5">
        <div className="flex items-center gap-2 text-sm text-slate-700">{s.mode === 'cloud' ? <Cloud size={16} className="text-teal-600" /> : <HardDrive size={16} className="text-slate-500" />}
          {s.mode === 'cloud' ? 'Data tersimpan di akun Claude Anda (privat) dan cadangan di browser ini.' : 'Data tersimpan di browser ini saja. Buka lewat link artifact Claude saat masuk akun agar tersimpan di akun.'}</div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={exportAll}><Download size={15} />Unduh cadangan</button>
          <button className="btn-ghost" onClick={() => f.current?.click()}><Upload size={15} />Pulihkan cadangan</button>
          <input ref={f} type="file" accept="application/json" className="hidden" onChange={e => e.target.files?.[0] && importAll(e.target.files[0])} />
        </div>
        {msg && <p className="text-sm text-slate-600">{msg}</p>}
      </div>
    </div>
  )
}
