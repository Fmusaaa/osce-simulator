# OSCE Simulator FK — Modul 3.1 · 3.2 · 3.3

Simulator OSCE terpisah dari MEDLEARN. 30 station (3 modul × 10 skill lab) dengan pasien virtual AI, penguji AI, timer, ceklis 0/1/2 berbobot, critical error, mode latihan & ujian, riwayat, dan kelola data (edit + impor PDF/PPTX).

- Ceklis: Buku Panduan Modul 3.1 (TA 2026-2027), Buku Panduan Mahasiswa Modul 3.2 (2026), buku panduan keterampilan klinik 3.3.
- Kasus berlabel **latihan** dibuat untuk berlatih dan belum divalidasi dosen. Critical error = usulan, bukan ketentuan Prodi.
- AI berjalan lewat kapabilitas `sample` artifact Claude (tanpa API key di frontend). Tanpa AI, pasien menjawab dari fakta kasus dan penilaian dilakukan mandiri.
- Nilai simulasi bukan penilaian OSCE resmi atau sertifikasi.

```
cd app && npm i && npm run build      # hasil di app/dist
python3 tools/gen_data.py app/src/data/stations.json   # bangun ulang data station
node test/test.cjs                    # uji end-to-end (puppeteer)
```
