const fs = require('fs');
const puppeteer = require('puppeteer');
require('dotenv').config();

const IG_USERNAME = process.env.IG_USERNAME.replace('@','');
const IG_PASSWORD = process.env.IG_PASSWORD;

// Membaca file dan mengembalikan array baris
async function readFile(path) {
  return fs.readFileSync(path, 'utf-8')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
}

// Fungsi delay
async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Login ke Instagram
async function loginInstagram(page, username, password) {
  await page.goto('https://www.instagram.com/accounts/login/', { waitUntil: 'networkidle2' });
  await page.waitForSelector('input[name="username"]');
  await page.type('input[name="username"]', username, { delay: 100 });
  await page.type('input[name="password"]', password, { delay: 100 });
  await page.click('button[type="submit"]');

  await page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {});

  // Tutup popup "Save login info" jika muncul
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const btn = buttons.find(b => b.innerText === 'Nanti');
    if (btn) btn.click();
  });

  // Tutup popup "Turn on Notifications" jika muncul
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const btn = buttons.find(b => b.innerText === 'Not Now');
    if (btn) btn.click();
  });

  console.log('✅ Login berhasil');
}

// Fungsi cek Following berdasarkan kemunculan span "Tidak ada hasil."
async function checkFollow(page, user, target) {
  await page.goto(`https://www.instagram.com/${user}/`, { waitUntil: 'networkidle2' });

  // Klik link Following
  const followingLinkSelector = 'a[href$="/following/"][role="link"]';
  const link = await page.$(followingLinkSelector);
  if (!link) {
    console.log(`⚠️ Tidak bisa menemukan link Following untuk ${user}`);
    return false;
  }
  await link.click();
  await delay(2000);

  // Input search
  const inputSelector = 'body > div.x1n2onr6.xzkaem6 > div:nth-child(2) input';
  await page.waitForSelector(inputSelector, { timeout: 10000 }).catch(() => null);
  const searchInput = await page.$(inputSelector);
  if (!searchInput) {
    console.log(`⚠️ Tidak bisa menemukan input search di popup Following untuk ${user}`);
    return false;
  }

  await searchInput.click({ clickCount: 3 });
  await searchInput.type(target, { delay: 100 });
  await delay(2000);

  // Selector span "Tidak ada hasil."
  const noResultSelector = 'span.x1lliihq.x1plvlek.xryxfnj.x1n2onr6.xyejjpt.x15dsfln.x193iq5w.xeuugli.x1fj9vlw.x13faqbe.x1vvkbs.x1s928wv.xhkezso.x1gmr53x.x1cpjm7i.x1fgarty.x1943h6x.x1i0vuye.xvs91rp.xo1l8bm.x1roi4f4.x1tu3fi.x3x7a5m.x10wh9bi.xpm28yp.x8viiok.x1o7cslx';

  const noResult = await page.$(noResultSelector);

  // Tutup popup
  const closeBtn = await page.$('div[role="dialog"] button[aria-label="Tutup"]');
  if (closeBtn) await closeBtn.click();
  await delay(500);

  // Jika span muncul → tidak follow, jika tidak muncul → sudah follow
  return !noResult;
}

// Main
(async () => {
  const KEEP_BROWSER_OPEN = true; // biar browser tetap terbuka

  const checklist = await readFile('checklist.txt'); // akun yang mau dicek
  const targets = await readFile('targets.txt');     // target akun

  const browser = await puppeteer.launch({
    headless: false,         // tampilkan browser
    defaultViewport: null,   // full screen
    args: ['--start-maximized'] // start full window
  });

  const page = await browser.newPage();
  page.setDefaultTimeout(15000);

  await loginInstagram(page, IG_USERNAME, IG_PASSWORD);

  let results = [];

  for (let user of checklist) {
    let userResult = [];
    console.log(`\n👤 Cek akun: ${user}`);

    for (let target of targets) {
      try {
        const isFollowing = await checkFollow(page, user, target);
        const status = isFollowing ? 'sudah follow' : 'tidak follow';
        console.log(`${isFollowing ? '✅' : '❌'} ${user} ${status} ${target}`);
        userResult.push(`  - ${target}: ${status}`);
      } catch (err) {
        console.log(`⚠️ Gagal cek ${user} -> ${target}`, err.message);
        userResult.push(`  - ${target}: gagal cek`);
      }
    }

    results.push(`Akun: ${user}\n${userResult.join('\n')}`);
  }

  fs.writeFileSync('hasil.txt', results.join('\n\n'), 'utf-8');
  console.log('\n📄 Hasil disimpan di hasil.txt');

  if (!KEEP_BROWSER_OPEN) {
    await browser.close();
  } else {
    console.log('🟢 Browser tetap terbuka untuk pemeriksaan manual.');
  }
})();
