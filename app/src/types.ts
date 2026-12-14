export type Tipe = 'anamnesis' | 'pemeriksaan' | 'prosedur' | 'komunikasi' | 'resep'

export interface CheckItem { id: string; t: string; kat: string; bobot: number; sec?: string | null }
export interface CritErr { id: string; t: string; definisi: string; src: 'usulan' | 'dosen' }
export interface Kunci { dx?: string; dd?: string[]; alasan?: string[]; interpretasi?: string[]; tambahan?: string[]; tatalaksana?: string[] }
export type SumberKasus = 'buku' | 'latihan' | 'dosen' | 'materi'

export interface Variant {
  id: string; src: SumberKasus; jk: 'L' | 'P'; usia: [number, number]
  kerja: string | string[] | null; karakter: string; instruksi: string
  fakta: string[]; temuan: string[]; penunjang: string[]; kunci: Kunci
  nama?: string | null; catatan?: string | null
}
export interface Video { u: string; t: string; ch: string; n: string }
export interface MateriRef { file: string; halaman: string; kutipan: string }

export interface Station {
  id: string; modul: string; no: number; nama: string; tipe: Tipe
  deskripsi: string; kesulitan: string; durasi: number
  sumber: string; catatanSumber?: string | null
  checklist: CheckItem[]; criticalErrors: CritErr[]; kasus: Variant[]; video: Video[]
  materi?: MateriRef[]; custom?: boolean; diedit?: boolean
}
export interface Modul { id: string; nama: string; judul: string }

/** Kasus yang sudah diacak untuk satu percobaan (identitas acak, data klinis tetap dari varian). */
export interface Kasus {
  vid: string; seed: number; src: SumberKasus; catatan?: string | null
  nama: string; sapaan: string; jk: 'L' | 'P'; usia: number; kerja: string; karakter: string
  label: string; instruksi: string; fakta: string[]; temuan: string[]; penunjang: string[]; kunci: Kunci
}

export type Kind = 'chat' | 'tindakan' | 'lembar'
export interface Turn { r: 'kandidat' | 'pasien' | 'sistem'; t: string; kind?: Kind; at: number; ref?: string }

export type Domain = 'dx' | 'dd' | 'alasan' | 'interpretasi' | 'tambahan' | 'tatalaksana'
export const DOMAIN_LABEL: Record<Domain, string> = {
  dx: 'Diagnosis kerja', dd: 'Diagnosis banding', alasan: 'Alasan diagnosis',
  interpretasi: 'Interpretasi pemeriksaan', tambahan: 'Pemeriksaan tambahan', tatalaksana: 'Tatalaksana / resep',
}

export interface ActionLog { turn: number; t: string; items: string[]; status: 'benar' | 'kurang' | 'salah' | 'tidak terkait' | 'ulang'; catatan: string }

export interface Attempt {
  id: string; sid: string; mode: 'latihan' | 'ujian'
  start: number; end: number; durasiDetik: number; batasDetik: number; habisWaktu: boolean
  kasus: Kasus; rubrik: string
  transcript: Turn[]; actions: ActionLog[]
  scores: Record<string, 0 | 1 | 2>; alasan: Record<string, string>; bukti: Record<string, number[]>
  ce: string[]; ceAlasan: Record<string, string>
  lembar: Partial<Record<Domain, string>>; rScores: Partial<Record<Domain, 0 | 1 | 2>>; rAlasan: Partial<Record<Domain, string>>; rSkor: number | null
  faktaTergali: number[]
  skor: number; lulus: boolean; predikat: string
  evalKom: string; evalKlinis: string; rekomendasi: string[]
  penilai: 'ai' | 'otomatis' | 'ai+edit' | 'otomatis+edit'; catatanPenilai?: string; ambang: number
}

export interface Draft {
  id: string; dibuat: number; file: string; modul: string
  nama: string; tipe: Tipe; deskripsi: string; checklist: string[]
  kasus: { instruksi: string; jk: 'L' | 'P'; usia: number; fakta: string[]; temuan: string[] }
  kunci: Kunci; materi: MateriRef[]
  cekCeklis: boolean; cekKasus: boolean; verifikator: string; asal: 'ai' | 'otomatis'
}

export interface Settings {
  passMark: number; ceFail: boolean; durasiOverride: number | null
  aiPasien: boolean; nama: string
}
export const DEFAULT_SETTINGS: Settings = { passMark: 70, ceFail: true, durasiOverride: null, aiPasien: true, nama: '' }

export type Status = 'Belum dikerjakan' | 'Sedang dipelajari' | 'Sudah dikerjakan' | 'Perlu remedial'
