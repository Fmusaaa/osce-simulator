// QA end-to-end OSCE Simulator (puppeteer). Jalankan dari root repo: node test/test.cjs
const puppeteer = require(process.env.PUPPETEER || '/opt/npm-tools/node_modules/puppeteer')
const { spawn } = require('child_process')
const path = require('path')
const DATA = require(path.resolve(__dirname, '../app/src/data/stations.json'))
const PORT = 8792, URL = `http://localhost:${PORT}/index.html`
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '-d', path.resolve(__dirname, '../app/dist')], { stdio: 'ignore' })
let pass = 0, fail = 0; const fails = []
const ok = (c, m) => { if (c) pass++; else { fail++; fails.push(m) } ; if (!c || process.env.V) console.log((c ? '  ✓ ' : '  ✗ ') + m) }
const sleep = ms => new Promise(r => setTimeout(r, ms))

const MOCK = mode => `
window.__mode = ${JSON.stringify(mode)}; window.__calls = [];
window.claude = { use: async (n) => {
  if (n !== 'sample') return null;
  return async (p, o) => {
    window.__calls.push({ p, o });
    const m = window.__mode;
    if (m === 'fail') throw { code: 'error', message: 'server error' };
    if (m === 'rate') throw { code: 'rate_limited', message: 'slow down' };
    if (p.startsWith('PATIENT SYSTEM')) return { text: 'Iya dok, keluhannya sudah beberapa hari.' };
    if (p.includes('Balas HANYA JSON valid')) {
      if (m === 'bad') return { text: 'maaf, saya tidak bisa {' };
      const ids = [...p.matchAll(/^(\\S+-c\\d+) ::/gm)].map(x => x[1]);
      const kand = [...p.matchAll(/^T(\\d+) KANDIDAT/gm)].map(x => Number(x[1]));
      const items = ids.map((id, i) => i === 0 ? { id, skor: 2, bukti: [], alasan: 'tanpa bukti' } : i % 3 === 0 ? { id, skor: 1, bukti: [kand[0]], alasan: 'kurang lengkap' } : { id, skor: 2, bukti: [kand[0]], alasan: 'ok' });
      const ds = [...p.matchAll(/^(dx|dd|alasan|interpretasi|tambahan|tatalaksana) \\(/gm)].map(x => x[1]);
      const reasoning = Object.fromEntries(ds.map(d => [d, { skor: 2, alasan: 'sesuai' }]));
      return { text: JSON.stringify({ items, actions: kand.map(t => ({ turn: t, items: [ids[1]], status: 'benar', catatan: '' })), ce: [{ id: 'tidak-ada', alasan: 'x' }], reasoning, komunikasi: 'Komunikasi baik.', penalaran: 'Runtut.', rekomendasi: ['Latih urutan'] }) };
    }
    if (p.startsWith('EXAMINER SYSTEM')) return { text: 'Hasil sesuai data kasus.' };
    if (p.includes('menyusun station OSCE')) return { text: JSON.stringify({ skills: [{ nama: 'Pemeriksaan tes uji', tipe: 'pemeriksaan', deskripsi: 'x', halaman: '1', kutipan: 'CEKLIS', checklist: ['Memberi salam', 'Cuci tangan', 'Melakukan tes'], kasus: { instruksi: 'Lakukan tes pada {pasien}', jk: 'L', usia: 40, fakta: ['keluhan | nyeri'], temuan: [] }, kunci: { interpretasi: ['normal'] } }] }) };
    return { text: '' };
  } } };`

const txt = p => p.evaluate(() => document.body.textContent)
async function click(p, t, sel = 'button,a') {
  const h = await p.evaluateHandle((t, sel) => [...document.querySelectorAll(sel)].find(e => !e.disabled && e.textContent.trim().includes(t)), t, sel)
  const el = h.asElement(); if (!el) throw new Error('tidak ketemu: ' + t); await el.click(); await sleep(120)
}
async function say(p, s, kind = 'Bicara') {
  await p.evaluate(k => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === k)?.click(), kind)
  await p.focus('textarea.resize-none'); await p.keyboard.type(s); await p.keyboard.press('Enter')
  for (let i = 0; i < 40; i++) { await sleep(50); const busy = await p.evaluate(() => document.body.textContent.includes('Menunggu jawaban')); if (!busy) break }
}
async function setVal(p, sel, v) { await p.evaluate((sel, v) => { const el = document.querySelector(sel); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }, sel, v) }
const lastAtt = p => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('osce-sim-v1')); return s.att[s.att.length - 1] })

;(async () => {
  await sleep(600)
  const b = await puppeteer.launch({ args: ['--no-sandbox'] })
  const errs = []
  const page = async (mode) => { const c = await b.createBrowserContext(); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.setViewport({ width: 1280, height: 900 }); if (mode) await p.evaluateOnNewDocument(MOCK(mode)); return p }

  // ================= A. Tanpa AI: navigasi + 30 station =================
  console.log('A. Navigasi & seluruh 30 station (mesin lokal)')
  let p = await page(null)
  await p.goto(URL); await sleep(400)
  for (const [href, h] of [['#/', 'Dashboard OSCE'], ['#/modul', 'Modul'], ['#/analitik', 'Analitik'], ['#/riwayat', 'Riwayat'], ['#/kelola', 'Kelola data'], ['#/kelola/materi', 'Impor materi'], ['#/pengaturan', 'Pengaturan']]) {
    await p.evaluate(hr => document.querySelector(`header nav a[href="${hr}"], a[href="${hr}"]`).click(), href); await sleep(150)
    ok((await p.evaluate(() => document.querySelector('h1')?.textContent || '')).includes(h), `navigasi ${href} → ${h}`)
  }
  for (const s of DATA.stations) {
    await p.goto(URL + '#/station/' + s.id); await sleep(120)
    let t = await txt(p)
    ok(t.includes(s.nama) && (t.match(/Varian [ABC]/g) || []).length >= 3, `${s.id} briefing + ≥3 varian`)
    const nLat = s.kasus.filter(v => v.src === 'latihan').length
    ok(nLat === 0 || t.includes(`${nLat} dari ${s.kasus.length} varian adalah kasus latihan`), `${s.id} label kasus latihan (${nLat})`)
    if (s.modul === '3.3' && s.video.length) ok(t.includes(s.video[0].t.slice(0, 20)), `${s.id} video YouTube tampil`)
    await click(p, 'Mulai station'); await sleep(150)
    ok(p.url().includes('#/sim/' + s.id + '/latihan/'), `${s.id} masuk simulasi`)
    const vid = decodeURIComponent(p.url().split('/')[8]); const v = s.kasus.find(z => z.id === vid)
    t = await txt(p)
    ok(!!v && /(Tn\.|Ny\.|Nn\.|An\.) \S+/.test(t) && !t.includes('{pasien}'), `${s.id} identitas acak terpasang`)
    await say(p, 'Selamat pagi, saya dokter muda Musa. Apa keluhan utama yang dirasakan?')
    await say(p, 'Saya mencuci tangan lalu meminta persetujuan pasien untuk pemeriksaan', 'Tindakan')
    const replies = await p.evaluate(() => [...document.querySelectorAll('[data-role="pasien"],[data-role="sistem"]')].map(e => e.textContent))
    ok(replies.length >= 2 && replies.every(r => r.trim()), `${s.id} pasien/penguji merespons`)
    if (v.kunci.dx) ok(!replies.some(r => r.toLowerCase().includes(v.kunci.dx.toLowerCase())), `${s.id} pasien tidak membocorkan diagnosis`)
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.startsWith('Penalaran klinis'))?.click()); await sleep(80)
    const doms = await p.evaluate(() => [...document.querySelectorAll('textarea[data-domain]')].map(e => e.dataset.domain))
    for (const d of doms) { const kv = d === 'dx' ? v.kunci.dx : (v.kunci[d] || []).join('; '); await setVal(p, `textarea[data-domain="${d}"]`, kv) }
    await click(p, 'Akhiri'); await click(p, 'Ya, akhiri'); await sleep(500)
    ok(p.url().includes('/hasil/') && p.url().endsWith('/nilai'), `${s.id} hasil (penilaian lokal)`)
    const a = await lastAtt(p)
    const max = s.checklist.length * 2, got = s.checklist.reduce((t, c) => t + (a.scores[c.id] || 0), 0)
    ok(Math.abs(a.skor - Math.round(got / max * 1000) / 10) < 0.01, `${s.id} skor = perolehan/maks×100 (${a.skor})`)
    ok(a.kasus.vid === vid && a.rubrik && a.actions.length >= 2, `${s.id} kasus, rubrik, log tindakan tersimpan`)
    ok(s.checklist.every(c => a.scores[c.id] === 0 ? (a.bukti[c.id] || []).length === 0 : (a.bukti[c.id] || []).length > 0), `${s.id} skor >0 selalu punya bukti`)
    ok(Object.keys(a.alasan).length === s.checklist.length, `${s.id} alasan tiap butir tersimpan`)
    if (doms.length) ok(a.rSkor != null && a.rSkor >= 50, `${s.id} penalaran klinis dinilai (${a.rSkor}) dari ${doms.length} domain`)
    t = await txt(p); ok(t.includes('Penilaian otomatis, perlu verifikasi') && t.includes('Log tindakan'), `${s.id} halaman hasil lengkap`)
    if (v.src === 'latihan') ok(t.includes('Kasus latihan (belum divalidasi)'), `${s.id} hasil menandai kasus latihan`)
  }

  // ---- pasien: konsistensi, satu fakta, tidak relevan ----
  console.log('B. Pasien dinamis (lokal)')
  const s1 = DATA.stations.find(s => s.id === '3.1-1')
  await p.goto(URL + `#/sim/3.1-1/latihan/10/3.1-1-B/42`); await sleep(200)
  await say(p, 'Sejak kapan demamnya?'); await say(p, 'Siapa presiden Amerika?'); await say(p, 'Sejak kapan demamnya?')
  let rep = await p.evaluate(() => [...document.querySelectorAll('[data-role="pasien"]')].map(e => e.textContent))
  ok(rep[0] === rep[2], 'jawaban konsisten untuk pertanyaan yang sama')
  ok(/maaf|maksudnya/i.test(rep[1]), 'pertanyaan tidak relevan → respons natural')
  const fB = s1.kasus[1].fakta.map(f => f.split('|')[1].trim())
  ok(fB.filter(f => rep[0].includes(f.slice(0, 15))).length === 1, 'satu fakta per jawaban (tidak diberikan sekaligus)')
  await say(p, 'Berapa umur Anda?'); rep = await p.evaluate(() => [...document.querySelectorAll('[data-role="pasien"]')].map(e => e.textContent))
  const lbl = await p.evaluate(() => document.querySelector('.truncate.text-xs').textContent)
  ok(lbl.includes(rep[3].match(/\d+/)?.[0] || 'x'), 'umur sesuai identitas acak')
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('Minta hasil penunjang')).click()); await sleep(200)
  ok((await txt(p)).includes('Tubex'), 'penunjang hanya diberikan saat diminta')

  // ---- timer & mode ----
  console.log('C. Timer & mode')
  await p.goto(URL + '#/sim/3.1-4/ujian/0.05/3.1-4-A/7'); await sleep(250)
  let t = await txt(p); ok(t.includes('Mode ujian') && !t.includes('Petunjuk'), 'mode ujian: ceklis & petunjuk tersembunyi'); ok(t.includes('Waktu hampir habis'), 'peringatan waktu')
  await say(p, 'Saya memompa manset dan menghitung petekie', 'Tindakan')
  await sleep(3500); ok(p.url().includes('/hasil/'), 'auto-selesai saat waktu habis'); ok((await lastAtt(p)).habisWaktu, 'tercatat habis waktu')
  await p.goto(URL + '#/sim/3.1-4/latihan/10/3.1-4-A/7'); await sleep(200); t = await txt(p)
  ok(t.includes('Petunjuk') && t.includes('terdeteksi'), 'mode latihan: ceklis + pelacak')
  const cnt = () => p.evaluate(() => Number(document.body.textContent.match(/Ceklis · (\d+)\//)?.[1] || -1))
  const before = await cnt()
  await say(p, 'Saya memasang manset sfigmomanometer di lengan atas dengan benar', 'Tindakan')
  ok((await cnt()) > before, 'pelacak tindakan mendeteksi butir secara langsung')
  await say(p, 'Saya memasang manset sfigmomanometer di lengan atas dengan benar', 'Tindakan')
  await click(p, 'Akhiri'); await click(p, 'Ya, akhiri'); await sleep(400)
  let a = await lastAtt(p); ok(a.actions.some(x => x.status === 'ulang'), 'tindakan berulang tidak dihitung ganda')

  // ---- koreksi skor ----
  console.log('D. Scoring & koreksi')
  await p.evaluate(() => [...document.querySelectorAll('button[title="Benar & lengkap"]')].forEach(b => b.click())); await sleep(300)
  a = await lastAtt(p); ok(a.skor === 100 && a.penilai === 'otomatis+edit', 'koreksi manual → 100, penilai tercatat')
  ok(Object.values(a.alasan).every(x => x.startsWith('Diverifikasi manual')), 'alasan koreksi tersimpan')
  ok(a.lulus === (a.ce.length === 0), 'critical error menentukan kelulusan saat skor ≥ ambang')
  const nBefore = (await p.evaluate(() => JSON.parse(localStorage.getItem('osce-sim-v1')).att.length))
  const lab0 = a.kasus.label
  await click(p, 'Ulangi kasus sama'); await sleep(200)
  ok((await txt(p)).includes(lab0), 'ulangi kasus sama → identitas & rubrik sama')
  await p.goBack(); await sleep(200); await click(p, 'Kasus baru'); await sleep(200)
  ok(!p.url().includes('/3.1-4-A/'), 'kasus baru → varian berbeda')
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem('osce-sim-v1')).att.length)) === nBefore, 'mengulang tidak menghapus riwayat')

  // ---- penyimpanan ----
  console.log('E. Penyimpanan, analitik, riwayat, kelola')
  await p.goto(URL + '#/pengaturan'); await sleep(200)
  await p.evaluate(() => { const r = document.querySelector('input[type=range]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(r, '80'); r.dispatchEvent(new Event('input', { bubbles: true })) }); await sleep(100)
  await p.reload(); await sleep(400); t = await txt(p)
  ok(t.includes('Ambang lulus: 80'), 'pengaturan bertahan setelah reload')
  const nAtt = await p.evaluate(() => JSON.parse(localStorage.getItem('osce-sim-v1')).att.length)
  await p.goto(URL + '#/riwayat'); await sleep(200); t = await txt(p); ok(t.includes(nAtt + ' percobaan'), `riwayat ${nAtt} percobaan setelah reload`)
  await p.goto(URL + '#/analitik'); await sleep(300); t = await txt(p)
  ok(['Rekomendasi latihan berikutnya', 'Skill paling lemah', 'Skor per kategori', 'Kesalahan paling sering', 'Skor setiap station', 'Perbandingan percobaan'].every(x => t.includes(x)), 'analitik: 6 bagian')
  ok(await p.evaluate(() => document.querySelectorAll('[data-testid=rekomendasi] li').length) >= 1, 'analitik: ada rekomendasi')
  await p.select('select[aria-label="Pilih station"]', '3.1-4'); await sleep(150); t = await txt(p)
  ok(t.includes('Butir yang berubah'), 'perbandingan dua percobaan station sama')
  await p.goto(URL + '#/'); await sleep(200); t = await txt(p); ok(t.includes('Riwayat terakhir') && t.includes('Nilai terbaik'), 'dashboard terisi')
  await p.goto(URL + '#/kelola/3.2-6'); await sleep(250)
  await setVal(p, 'textarea.font-mono', '{ rusak'); await click(p, 'Simpan'); t = await txt(p); ok(t.includes('tidak valid'), 'validasi JSON varian')
  await p.goto(URL + '#/riwayat'); await p.goto(URL + '#/kelola/3.2-6'); await sleep(250)
  await p.evaluate(() => [...document.querySelectorAll('button[aria-label="Hapus butir"]')][0].click()); await click(p, 'Simpan'); await sleep(150)
  await p.goto(URL + '#/station/3.2-6'); await sleep(150); ok((await txt(p)).includes('5 butir ceklis'), 'edit ceklis tersimpan')
  await p.goto(URL + '#/kelola/3.2-6'); await sleep(200); await click(p, 'Kembalikan ke data awal'); await click(p, 'Ya, kembalikan')
  await p.goto(URL + '#/station/3.2-6'); await sleep(150); ok((await txt(p)).includes('6 butir ceklis'), 'reset ke data awal')

  // ---- impor materi PDF ----
  console.log('F. Impor materi + verifikasi')
  const gen = await b.newPage()
  await gen.setContent(`<html><body style="font:14px Arial"><h2>CEKLIS PEMERIKSAAN TES UJI</h2><p>1. Memberi salam dan memperkenalkan diri</p><p>2. Menjelaskan tujuan pemeriksaan</p><p>3. Mencuci tangan sebelum pemeriksaan</p><p>4. Melakukan tes uji pada kedua sisi</p><p>5. Menyampaikan hasil pemeriksaan</p><table style="margin-top:20px;border-collapse:collapse" border=1 cellpadding=6><tr><td>No</td><td>Aspek penilaian</td><td>Skor</td></tr><tr><td>1</td><td>Aspek satu yang dinilai</td><td>2</td></tr><tr><td>2</td><td>Aspek dua yang dinilai</td><td>1</td></tr></table></body></html>`)
  await gen.pdf({ path: '/tmp/materi-uji.pdf', format: 'A4' }); await gen.close()
  await p.goto(URL + '#/kelola/materi'); await sleep(200)
  const inp = await p.$('input[data-testid=file-materi]'); await inp.uploadFile('/tmp/materi-uji.pdf'); await sleep(2500)
  t = await txt(p); ok(/Terbaca 1 halaman/.test(t), 'PDF diekstrak'); ok(await p.$('[data-testid=tabel-ekstrak]') != null, 'tabel terdeteksi dari PDF')
  await click(p, 'Susun otomatis'); await sleep(200)
  ok(await p.evaluate(() => document.querySelectorAll('[data-testid=draft]').length) >= 1, 'draf station dari materi')
  ok(await p.evaluate(() => [...document.querySelectorAll('[data-testid=draft] button')].find(b => b.textContent.includes('Publikasikan')).disabled), 'publikasi terkunci sebelum verifikasi')
  await p.evaluate(() => { const d = document.querySelector('[data-testid=draft]'); d.querySelectorAll('input[type=checkbox]').forEach(c => c.click()) }); await sleep(80)
  await p.type('[data-testid=draft] input[placeholder="Nama verifikator"]', 'Musa')
  await click(p, 'Publikasikan station'); await sleep(250)
  await p.goto(URL + '#/modul/materi'); await sleep(200); t = await txt(p)
  ok(t.includes('dari materi') && /TES UJI/i.test(t), 'station hasil materi terbit di modul "Dari materi"')
  const cs = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('osce-sim-v1')).cs)[0])
  ok(cs && cs.checklist.length >= 5 && cs.sumber.includes('materi-uji.pdf') && cs.sumber.includes('Musa'), 'sumber materi & verifikator tersimpan')
  await p.goto(URL + '#/station/' + cs.id); await sleep(150); t = await txt(p); ok(t.includes('materi-uji.pdf, hlm. 1'), 'sumber materi tampil di station')
  await click(p, 'Mulai station'); await sleep(150); await say(p, 'Selamat pagi, saya memberi salam dan memperkenalkan diri'); await click(p, 'Akhiri'); await click(p, 'Ya, akhiri'); await sleep(400)
  ok(p.url().includes('/hasil/'), 'station dari materi bisa disimulasikan')
  await p.reload(); await sleep(300); ok((await txt(p)).includes(cs.nama), 'station materi bertahan setelah reload')
  await p.close()

  // ================= G. AI tiruan: sukses, gagal, rate limit, JSON rusak =================
  console.log('G. AI: pasien, penguji, kondisi gagal')
  p = await page('ok')
  await p.goto(URL + '#/sim/3.2-2/ujian/10/3.2-2-A/5'); await sleep(400)
  await say(p, 'Selamat pagi Pak, apa keluhannya?'); t = await txt(p)
  ok(t.includes('keluhannya sudah beberapa hari'), 'jawaban pasien dari AI')
  const pp = await p.evaluate(() => window.__calls.find(c => c.p.startsWith('PATIENT SYSTEM')))
  ok(pp.p.includes('Ungkap paling banyak SATU fakta') && pp.p.includes('Karakter:') && pp.p.includes('FAKTA YANG SUDAH PERNAH DIUNGKAP') && !pp.p.includes('3.2-2-c1 ::'), 'prompt pasien: profil, karakter, satu fakta, tanpa ceklis')
  ok(pp.o.cache === false && pp.o.modelTier === 'quick', 'opsi sample pasien')
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.startsWith('Penalaran klinis')).click()); await sleep(80)
  await setVal(p, 'textarea[data-domain="dx"]', 'Diabetes melitus tipe 2')
  await click(p, 'Akhiri'); await click(p, 'Ya, akhiri'); await sleep(700)
  a = await lastAtt(p)
  ok(a.penilai === 'ai', 'dinilai penguji AI')
  ok(a.scores['3.2-2-c1'] === 0 && /tidak tercatat/i.test(a.alasan['3.2-2-c1']), 'skor AI tanpa bukti dinolkan (rubrik berbasis bukti)')
  ok(a.ce.length === 0, 'critical error di luar daftar dibuang')
  ok(a.rScores.dx === 2 && a.rScores.dd === 0, 'penalaran: domain kosong = 0 walau AI memberi 2')
  const ep = await p.evaluate(() => window.__calls.find(c => c.p.includes('Balas HANYA JSON valid')).p)
  ok(ep.includes('Tanpa bukti = 0') && ep.includes('ce-km ::') && /^T\d+ KANDIDAT \[Lembar penalaran: dx\]/m.test(ep), 'prompt penguji: rubrik eksplisit, definisi CE, lembar penalaran bernomor')
  await p.goto(URL + '#/sim/3.2-2/ujian/10/3.2-2-A/5'); await sleep(250); await say(p, 'Selamat pagi Pak, apa keluhannya?')
  await click(p, 'Akhiri'); await click(p, 'Ya, akhiri'); await sleep(700)
  const ep2 = await p.evaluate(() => window.__calls.filter(c => c.p.includes('Balas HANYA JSON valid')).map(c => c.p.split('TRANSKRIP:')[0]))
  ok(ep2.length === 2 && ep2[0] === ep2[1], 'rubrik identik untuk kasus yang sama')
  await p.close()

  for (const mode of ['fail', 'rate', 'bad']) {
    p = await page(mode)
    await p.goto(URL + '#/sim/3.1-1/latihan/10/3.1-1-A/9'); await sleep(400)
    await say(p, 'Selamat pagi. Sejak kapan demamnya?'); t = await txt(p)
    if (mode !== 'bad') ok(t.includes('Mesin lokal dipakai') && /demam sejak 4 hari/i.test(t), `API ${mode}: pasien jatuh ke mesin lokal`)
    await click(p, 'Akhiri'); await click(p, 'Ya, akhiri'); await sleep(700)
    a = await lastAtt(p)
    ok(a.penilai === 'otomatis' && /tidak dapat dipakai/.test(a.catatanPenilai || ''), `API ${mode}: penilaian jatuh ke mesin lokal + catatan`)
    t = await txt(p); ok(t.includes('Penilaian otomatis, perlu verifikasi'), `API ${mode}: pengguna diberi tahu`)
    if (mode === 'rate') { await p.goto(URL + '#/station/3.1-1'); await sleep(200); ok((await txt(p)).includes('AI sedang dibatasi'), 'rate limit: status AI sibuk') }
    await p.close()
  }

  // ================= H. Integritas data =================
  console.log('H. Integritas data')
  const all = DATA.stations.flatMap(s => s.kasus)
  ok(all.length >= 90 && DATA.stations.every(s => s.kasus.length >= 3), 'minimal 3 varian kasus per station (' + all.length + ')')
  ok(all.every(v => ['buku', 'latihan'].includes(v.src)), 'setiap varian bawaan berlabel buku atau latihan')
  ok(!/tervalidasi|sudah divalidasi/i.test(JSON.stringify(DATA)), 'tidak ada klaim "tervalidasi"')
  ok(DATA.stations.every(s => s.criticalErrors.every(c => c.definisi && c.src === 'usulan')), 'critical error eksplisit & berlabel usulan')
  ok(all.filter(v => v.src === 'buku').every(v => v.catatan), 'varian buku bercatatan sumber')

  await b.close(); srv.kill()
  ok(errs.length === 0, 'tanpa error JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''))
  console.log(`\n${pass} lulus, ${fail} gagal`); if (fails.length) console.log('GAGAL:\n - ' + fails.join('\n - '))
  process.exit(fail ? 1 : 0)
})().catch(e => { console.error(e); srv.kill(); process.exit(1) })
