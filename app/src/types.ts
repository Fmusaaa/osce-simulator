export type Tipe = 'anamnesis' | 'pemeriksaan' | 'prosedur' | 'komunikasi' | 'resep'

export interface CheckItem { id: string; t: string; kat: string; bobot: number; sec?: string | null }
export interface CritErr { t: string; src: 'usulan' | 'dosen' }

export interface Station {
  id: string; modul: string; no: number; nama: string; tipe: Tipe
  deskripsi: string; kesulitan: string; durasi: number
  sumber: string; catatanSumber?: string | null
  instruksi: string; pasien: string; fakta: string[]; temuan: string[]
  kasusSumber: 'buku' | 'latihan' | 'dosen'; kasusCatatan?: string | null
  checklist: CheckItem[]; criticalErrors: CritErr[]
  diedit?: boolean
}
export interface Modul { id: string; nama: string; judul: string }

export type Kind = 'chat' | 'tindakan' | 'interpretasi' | 'diagnosis' | 'dd' | 'tatalaksana'
export interface Turn { r: 'kandidat' | 'pasien' | 'sistem'; t: string; kind?: Kind; at: number }

export interface Attempt {
  id: string; sid: string; mode: 'latihan' | 'ujian'
  start: number; end: number; durasiDetik: number; batasDetik: number; habisWaktu: boolean
  transcript: Turn[]
  scores: Record<string, 0 | 1 | 2>; alasan: Record<string, string>
  ce: string[]; skor: number; lulus: boolean; predikat: string
  evalKom: string; evalKlinis: string; rekomendasi: string[]
  penilai: 'ai' | 'mandiri' | 'ai+edit'; ambang: number
}

export interface Settings {
  passMark: number; ceFail: boolean; durasiOverride: number | null
  aiPasien: boolean; nama: string
}
export const DEFAULT_SETTINGS: Settings = { passMark: 70, ceFail: true, durasiOverride: null, aiPasien: true, nama: '' }

export type Status = 'Belum dikerjakan' | 'Sedang dipelajari' | 'Sudah dikerjakan' | 'Perlu remedial'
