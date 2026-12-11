const puppeteer = require('puppeteer-core');
const fs = require('fs');
(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars','--force-color-profile=srgb']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 12; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' });
  const client = await page.target().createCDPSession();
  await client.send('Network.enable');
  await client.send('Network.setCacheDisabled', { cacheDisabled: true });
  await client.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6*1024*1024/8, uploadThroughput: 750*1024/8, connectionType: 'cellular3g' });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const url = process.argv[2] || 'http://127.0.0.1:8080/';
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  console.log('load ms', Date.now() - t0);
  // wait for all stage frames decoded
  const dec = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('.walk__frame')];
    await Promise.all(imgs.map(i => i.decode ? i.decode().catch(()=>{}) : Promise.resolve()));
    return imgs.map(i => [i.getAttribute('src').split('/').pop(), i.complete, i.naturalWidth]);
  });
  console.log('frames', JSON.stringify(dec));
  const geo = await page.evaluate(() => {
    const w = document.getElementById('walk');
    return { top: w.getBoundingClientRect().top + window.scrollY, h: w.offsetHeight, vh: innerHeight, doc: document.body.scrollHeight };
  });
  console.log('geo', JSON.stringify(geo));
  fs.mkdirSync('/tmp/pt', { recursive: true });
  const rows = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 4; // 0..6
    const y = Math.round(geo.top + (t / 6) * (geo.h - geo.vh));
    await page.evaluate(y => window.scrollTo(0, y), y);
    await new Promise(r => setTimeout(r, 350));
    const shot = await page.screenshot({ type: 'jpeg', quality: 82 });
    fs.writeFileSync(`/tmp/pt/t${String(i).padStart(2,'0')}.jpg`, shot);
    const m = await page.evaluate(() => {
      const on = [...document.querySelectorAll('.walk__frame')].filter(f => f.classList.contains('is-on'));
      const copy = [...document.querySelectorAll('.stage__copy')].filter(c => getComputedStyle(c).visibility === 'visible');
      return { on: on.map(f => f.getAttribute('src').split('/').pop()), opac: on.map(f => getComputedStyle(f).opacity), copy: copy.length, t: document.querySelector('.walk__count b').textContent };
    });
    rows.push({ t, y, ...m });
  }
  console.log(JSON.stringify(rows, null, 0));
  await browser.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
