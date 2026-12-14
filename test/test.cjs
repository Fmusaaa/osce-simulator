// Uji end-to-end OSCE Simulator (puppeteer). Jalankan dari /home/claude/osce: node test/test.cjs
const puppeteer = require('/opt/npm-tools/node_modules/puppeteer')
const { spawn } = require('child_process')
const srv = spawn('python3', ['-m', 'http.server', '8791', '-d', 'app/dist'], { stdio: 'ignore' })
let pass = 0, fail = 0
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m) } else { fail++; console.log('  ✗', m) } }
const sleep = ms => new Promise(r => setTimeout(r, ms))

const MOCK = `
window.__calls = [];
window.claude = { use: async (n) => {
  if (n === 'sample') { const f = async (p, o) => { window.__calls.push({ p, o });
      if (p.startsWith('EXAMINER SYSTEM') && p.includes('Balas HANYA JSON')) {
        const ids = [...p.matchAll(/^(\\d\\.\\d-\\d+-c\\d+) ::/gm)].map(m => m[1]);
        return { text: 'Berikut: ' + JSON.stringify({ items: ids.map((id, i) => ({ id, skor: i % 5 === 4 ? 1 : 2, alasan: 'ok' })), criticalErrors: [], komunikasi: 'Komunikasi baik.', penalaran: 'Runtut.', rekomendasi: ['Latih urutan', 'Ulangi riwayat'] }) } }
      if (p.startsWith('EXAMINER SYSTEM')) return { text: 'Petekie 24 buah.' }
      return { text: 'Demam sudah 4 hari, dok.' } }; return f }
  return null } };`

async function txt(page) { return page.evaluate(() => document.body.textContent) }
async function clickText(page, t, sel = 'button,a') {
  const h = await page.evaluateHandle((t, sel) => [...document.querySelectorAll(sel)].find(e => e.textContent.trim().includes(t)), t, sel)
  const el = h.asElement(); if (!el) throw new Error('tidak ketemu: ' + t); await el.click(); await sleep(150)
}
async function type(page, s) { await page.type('textarea', s); await page.keyboard.press('Enter'); await sleep(400) }

;(async () => {
  await sleep(600)
  const b = await puppeteer.launch({ args: ['--no-sandbox'] })
  const errs = []
  // ---------- A. tanpa AI ----------
  console.log('A. Mode tanpa AI')
  let p = await b.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.setViewport({ width: 1280, height: 900 })
  await p.goto('http://localhost:8791/index.html'); await sleep(500)
  let t = await txt(p)
  ok(t.includes('Total station') && t.includes('30'), 'dashboard: total 30 station')
  ok(t.includes('0/10 lulus') , 'dashboard: progres per modul')
  await p.goto('http://localhost:8791/index.html#/modul'); await sleep(200); t = await txt(p)
  ok(['Modul 3.1', 'Modul 3.2', 'Modul 3.3'].every(m => t.includes(m)), 'daftar 3 modul')
  for (const m of ['3.1', '3.2', '3.3']) {
    await p.goto('http://localhost:8791/index.html#/modul/' + m); await sleep(200)
    const n = await p.evaluate(() => [...document.querySelectorAll('a')].filter(a => a.innerText.includes('Mulai')).length)
    ok(n === 10, `modul ${m}: 10 kartu skill lab`)
  }
  t = await txt(p); ok(t.includes('Belum dikerjakan') && t.includes('Terbaik'), 'kartu: status + nilai terbaik')
  await p.goto('http://localhost:8791/index.html#/station/3.1-4'); await sleep(300); t = await txt(p)
  ok(t.includes('Tes Rumple-Leede') && t.includes('Instruksi kandidat'), 'briefing tampil')
  ok(t.includes('Kasus latihan, bukan kasus resmi'), 'peringatan kasus latihan')
  ok(t.includes('10 menit') && t.includes('5 menit'), 'catatan inkonsistensi 5 vs 10 menit')
  ok(t.includes('AI tidak tersedia'), 'status AI: tidak tersedia')
  await p.goto('http://localhost:8791/index.html#/station/3.1-1'); await sleep(200); t = await txt(p)
  ok(!t.includes('Kasus latihan, bukan') && t.includes('Skenario 1'), 'kasus dari buku tanpa peringatan latihan')
  await clickText(p, 'Mulai station'); await sleep(300)
  ok(p.url().includes('#/sim/3.1-1/latihan/10'), 'masuk ruang simulasi latihan')
  t = await txt(p); ok(/10:00|9:5\d/.test(t), 'timer berjalan dari 10 menit')
  ok(t.includes('Ceklis (latihan)'), 'mode latihan: ceklis terlihat')
  await type(p, 'Selamat pagi, Pak. Saya dokter muda Musa.')
  await type(p, 'Sejak kapan demamnya, Pak?')
  t = await txt(p); ok(t.includes('Mode tanpa AI'), 'pasien menjawab dalam mode tanpa AI')
  ok(/demam sejak 4 hari/i.test(t), 'jawaban diambil dari fakta kasus')
  await clickText(p, 'Petunjuk'); t = await txt(p); ok(t.includes('Langkah berikutnya'), 'tombol petunjuk')
  await p.evaluate(() => [...document.querySelectorAll('li button')].slice(0, 3).forEach(b => b.click())); await sleep(100)
  await clickText(p, 'Akhiri'); await clickText(p, 'Ya, akhiri'); await sleep(800)
  ok(p.url().includes('/nilai'), 'tanpa AI → halaman penilaian mandiri')
  t = await txt(p); ok(t.includes('Penilaian mandiri'), 'banner penilaian mandiri')
  const sk1 = await p.evaluate(() => Number(document.querySelector('.text-5xl').innerText))
  ok(sk1 > 0 && sk1 < 20, 'nilai awal dari centang mandiri (' + sk1 + ')')
  // koreksi: set semua 2
  await p.evaluate(() => { [...document.querySelectorAll('button[title="Benar & lengkap"]')].forEach(b => b.click()) }); await sleep(300)
  const sk2 = await p.evaluate(() => Number(document.querySelector('.text-5xl').innerText))
  ok(sk2 === 100, 'koreksi skor → 100')
  t = await txt(p); ok(t.includes('Sangat Baik') && t.includes('Lulus'), 'predikat + status lulus')
  await clickText(p, 'Transkrip'); t = await txt(p); ok(t.includes('KANDIDAT [Bicara]: Selamat pagi'), 'transkrip tersimpan')
  // status Sedang dipelajari (latihan)
  await p.goto('http://localhost:8791/index.html#/modul/3.1'); await sleep(200); t = await txt(p)
  ok(t.includes('Sedang dipelajari'), 'status: sedang dipelajari setelah latihan')

  // timer habis otomatis (mode ujian, 0.05 menit = 3 detik)
  await p.goto('http://localhost:8791/index.html#/sim/3.1-4/ujian/0.05'); await sleep(300)
  t = await txt(p); ok(t.includes('Mode ujian') && !t.includes('Ceklis (latihan)'), 'mode ujian: ceklis tersembunyi')
  ok(t.includes('Waktu hampir habis'), 'peringatan waktu hampir habis')
  await p.click('.chip:nth-child(2)').catch(() => {})
  await type(p, 'Saya memompa manset lalu menghitung petekie')
  t = await txt(p); ok(t.includes('Petekie 24') || t.includes('petekie 24'), 'tindakan → hasil dari temuan kasus')
  await sleep(4000)
  ok(p.url().includes('#/hasil/'), 'station berakhir otomatis saat waktu habis')
  t = await txt(p); ok(t.includes('(habis)'), 'hasil mencatat waktu habis')
  await p.goto('http://localhost:8791/index.html#/modul/3.1'); await sleep(200); t = await txt(p)
  ok(t.includes('Perlu remedial'), 'ujian tidak lulus → perlu remedial')
  await p.goto('http://localhost:8791/index.html#/'); await sleep(200); t = await txt(p)
  ok(t.includes('Perlu diulang') && t.includes('Tes Rumple-Leede'), 'dashboard: station perlu diulang')
  ok(t.includes('Riwayat terakhir') && t.includes('Ujian'), 'dashboard: riwayat')

  // pengaturan
  await p.goto('http://localhost:8791/index.html#/pengaturan'); await sleep(200)
  await p.evaluate(() => { const r = document.querySelector('input[type=range]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(r, '80'); r.dispatchEvent(new Event('input', { bubbles: true })) }); await sleep(200)
  t = await txt(p); ok(t.includes('Ambang lulus: 80'), 'ambang lulus bisa diubah')
  const lsv = await p.evaluate(() => JSON.parse(localStorage.getItem('osce-sim-v1')).settings.passMark); ok(lsv === 80, 'pengaturan tersimpan')

  // kelola data
  await p.goto('http://localhost:8791/index.html#/kelola/3.2-6'); await sleep(300)
  await p.evaluate(() => { const ta = document.querySelectorAll('textarea')[0]; const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(ta, 'Deskripsi baru dari dosen'); ta.dispatchEvent(new Event('input', { bubbles: true })) })
  const imp = await p.$$('textarea'); const last = imp[imp.length - 1]
  await last.type('1. Memberi salam\n2. Menghitung BBI dengan rumus Broca\nlanjutan baris\n3. Menutup sesi')
  await clickText(p, 'Ganti ceklis'); t = await txt(p); ok(t.includes('3 butir'), 'impor teks → 3 butir ceklis')
  await clickText(p, 'Simpan'); await sleep(200)
  await p.goto('http://localhost:8791/index.html#/kelola'); await sleep(200); t = await txt(p)
  ok(t.includes('diedit'), 'station tersimpan sebagai diedit')
  await p.goto('http://localhost:8791/index.html#/station/3.2-6'); await sleep(200); t = await txt(p)
  ok(t.includes('3 butir ceklis'), 'briefing memakai ceklis hasil edit')
  await p.goto('http://localhost:8791/index.html#/kelola/3.2-6'); await sleep(300)
  await clickText(p, 'Kembalikan ke data buku'); await clickText(p, 'Ya, kembalikan'); await sleep(200)
  await p.goto('http://localhost:8791/index.html#/station/3.2-6'); await sleep(200); t = await txt(p)
  ok(t.includes('6 butir ceklis'), 'reset → kembali ke 6 butir buku')
  // riwayat & hapus
  await p.goto('http://localhost:8791/index.html#/riwayat'); await sleep(200); t = await txt(p)
  ok(t.includes('2 percobaan'), 'riwayat: 2 percobaan')
  await p.click('button[aria-label=Hapus]'); await sleep(100); await clickText(p, 'Hapus', 'button.btn-danger'); await sleep(200); t = await txt(p)
  ok(t.includes('1 percobaan'), 'hapus riwayat dengan konfirmasi')
  await p.setViewport({ width: 390, height: 844 }); await p.goto('http://localhost:8791/index.html#/'); await sleep(300)
  await p.screenshot({ path: 'test/m_dash.png' })
  await p.goto('http://localhost:8791/index.html#/sim/3.2-2/latihan/10'); await sleep(300); await p.screenshot({ path: 'test/m_sim.png' })
  await p.close()

  // ---------- B. dengan AI (mock sample) ----------
  console.log('B. Mode AI (sample tiruan)')
  p = await (await b.createBrowserContext()).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.setViewport({ width: 1280, height: 900 })
  await p.evaluateOnNewDocument(MOCK)
  await p.goto('http://localhost:8791/index.html#/station/3.2-2'); await sleep(500); t = await txt(p)
  ok(t.includes('Pasien dan penguji memakai Claude'), 'status AI tersedia')
  await clickText(p, 'ujianTanpa'); await clickText(p, '7 menit'); await clickText(p, 'Mulai station'); await sleep(300)
  ok(p.url().includes('/ujian/7'), 'mode ujian 7 menit')
  await type(p, 'Selamat pagi Pak, keluhannya apa?'); await sleep(300); t = await txt(p)
  ok(t.includes('Demam sudah 4 hari, dok.'), 'jawaban pasien dari AI')
  const pp = await p.evaluate(() => window.__calls[0].p)
  ok(pp.startsWith('PATIENT SYSTEM') && pp.includes('Jangan pernah menyebut diagnosis') && /kencing malam/i.test(pp), 'prompt pasien: peran terpisah, fakta, larangan bocor diagnosis')
  ok(!pp.includes('Menanyakan keluhan utama dan onset'), 'prompt pasien tidak memuat ceklis')
  const o = await p.evaluate(() => window.__calls[0].o); ok(o.cache === false && o.modelTier === 'quick', 'opsi sample: cache false, tier quick')
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Diagnosis').click()); await sleep(100)
  await type(p, 'Diabetes melitus tipe 2 dengan neuropati')
  await clickText(p, 'Akhiri'); await clickText(p, 'Ya, akhiri'); await sleep(1000)
  ok(p.url().includes('#/hasil/') && !p.url().includes('/nilai'), 'dinilai penguji AI')
  t = await txt(p); ok(t.includes('Penguji AI') && t.includes('Komunikasi baik.') && t.includes('Latih urutan'), 'hasil: evaluasi komunikasi, penalaran, rekomendasi')
  const ep = await p.evaluate(() => window.__calls.at(-1).p)
  ok(ep.startsWith('EXAMINER SYSTEM') && ep.includes('3.2-2-c11 ::') && ep.includes('[Diagnosis kerja]'), 'prompt penguji: ceklis + transkrip berlabel')
  const n = await p.evaluate(() => Number(document.querySelector('.text-5xl').innerText)); ok(n > 80 && n < 100, 'nilai = perolehan/maks × 100 (' + n + ')')
  ok(t.includes('Lulus'), 'ujian lulus')
  await p.goto('http://localhost:8791/index.html#/modul/3.2'); await sleep(200); t = await txt(p)
  ok(t.includes('Sudah dikerjakan'), 'status: sudah dikerjakan')
  await b.close(); srv.kill()
  ok(errs.length === 0, 'tanpa error JS' + (errs.length ? ': ' + errs.join(' | ') : ''))
  console.log(`\n${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0)
})().catch(e => { console.error(e); srv.kill(); process.exit(1) })
