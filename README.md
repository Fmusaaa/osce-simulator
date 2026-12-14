# OSCE Simulator FK — Modul 3.1 · 3.2 · 3.3

Simulator OSCE terpisah dari MEDLEARN. 30 station (3 modul × 10 skill lab), 90 varian kasus.

## Fitur
- **Pasien dinamis**: profil + karakter, identitas diacak per percobaan (seed tersimpan), satu fakta per jawaban, konsisten, respons natural untuk pertanyaan tidak relevan, penunjang hanya saat diminta.
- **Pelacak tindakan**: setiap ucapan/tindakan bernomor (T#) dipetakan ke butir ceklis; tindakan berulang tidak dihitung ganda.
- **Penilaian berbasis bukti**: skor 0/1/2 per butir wajib punya bukti T#; tanpa bukti = 0; alasan setiap pengurangan disimpan; critical error didefinisikan eksplisit; rubrik di-hash per kasus agar konsisten.
- **Penalaran klinis**: diagnosis kerja, DD, alasan, interpretasi penunjang, pemeriksaan tambahan, tatalaksana/resep dinilai terhadap kunci kasus.
- **Ulang & kasus baru**, **analitik** (skor station & kategori, kesalahan tersering, skill terlemah, perbandingan percobaan, rekomendasi).
- **Impor materi** PDF/PPTX (teks + tabel) → draf station (AI atau otomatis) → verifikasi manusia wajib → publikasi dengan sumber.
- AI lewat kapabilitas `sample` artifact Claude (tanpa API key di frontend). Bila AI gagal/dibatasi, mesin lokal dipakai dan hasil ditandai perlu verifikasi.

## Status konten
- Ceklis: Buku Panduan Modul 3.1 (TA 2026-2027), Buku Panduan Mahasiswa Modul 3.2 (2026), buku panduan keterampilan klinik 3.3.
- 9 varian berasal dari kasus buku panduan; 81 varian adalah **kasus latihan** yang belum divalidasi dosen. Kunci penalaran = kunci latihan. Critical error = usulan.
- Nilai simulasi bukan penilaian OSCE resmi atau sertifikasi.

```
cd app && npm i && npm run build                          # hasil di app/dist
python3 tools/gen_data.py app/src/data/stations.json      # bangun ulang data station
node test/test.cjs                                        # QA end-to-end (puppeteer), 465 cek
```
