const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
(async () => {
  const outDir = process.argv[3] || '/tmp/rec';
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars','--force-color-profile=srgb','--autoplay-policy=no-user-gesture-required']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 12; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' });
  const client = await page.target().createCDPSession();
  await client.send('Network.enable');
  await client.send('Network.setCacheDisabled', { cacheDisabled: true });
  await client.send('Network.emulateNetworkConditions', { offline: false, latency: 120, downloadThroughput: 1.6*1024*1024/8, uploadThroughput: 750*1024/8, connectionType: 'cellular3g' });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  await page.goto(process.argv[2], { waitUntil: 'load', timeout: 90000 });
  await page.evaluate(async () => {
    const walk = [...document.querySelectorAll('.walk__frame')];
    const all = walk.map(i => (i.decode ? i.decode().catch(()=>{}) : Promise.resolve()));
    await Promise.race([Promise.all(all), new Promise(r => setTimeout(r, 4000))]);
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
  });
  await new Promise(r => setTimeout(r, 1200));

  let n = 0;
  const frames = [];
  client.on('Page.screencastFrame', async ({ data, sessionId, metadata }) => {
    const f = path.join(outDir, `f${String(n++).padStart(5,'0')}.jpg`);
    fs.writeFileSync(f, Buffer.from(data, 'base64'));
    frames.push({ f, ts: metadata.timestamp });
    try { await client.send('Page.screencastFrameAck', { sessionId }); } catch (e) {}
  });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });

  const DUR = 24000;
  await page.evaluate((dur) => {
    return new Promise(resolve => {
      const start = performance.now();
      const max = document.body.scrollHeight - innerHeight;
      function step(now) {
        const k = Math.min(1, (now - start) / dur);
        // ease in-out so it starts and ends like a hand scroll
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        window.scrollTo({ top: Math.round(max * e), behavior: 'instant' });
        if (k < 1) requestAnimationFrame(step); else resolve();
      }
      requestAnimationFrame(step);
    });
  }, DUR);

  const endY = await page.evaluate(() => window.scrollY);
  console.log('end scrollY', endY);
  await new Promise(r => setTimeout(r, 600));
  await client.send('Page.stopScreencast');
  fs.writeFileSync(path.join(outDir, 'frames.json'), JSON.stringify(frames));
  console.log('frames captured', frames.length, 'duration ms', DUR);
  await browser.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
