const { chromium } = require('playwright-core');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({
      viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true
    });
    fs.mkdirSync('test-output', {recursive:true});
    page.on('console', message => console.log(message.type(), message.text()));
    page.on('pageerror', error => console.error(error));
    const canvas = page.locator('canvas').first();
    try {
      const ready = page.waitForEvent('console', {
        predicate: message => message.text().includes('DIAO_READY'), timeout: 90000
      });
      await page.goto('http://127.0.0.1:8765/index.html', {waitUntil:'domcontentloaded'});
      await ready;
      await page.screenshot({path:'test-output/web-preview.png'});
      const rect = await canvas.boundingBox();
      const scale = Math.min(rect.width / 960, rect.height / 540);
      const point = (x, id) => ({
        id, x: rect.x + rect.width/2 + (x-480)*scale,
        y: rect.y + rect.height/2 + 182*scale
      });
      const session = await page.context().newCDPSession(page);
      const driving = page.waitForEvent('console', {
        predicate: message => message.text().includes('DIAO_MULTITOUCH_DRIVE'), timeout: 30000
      });
      await session.send('Input.dispatchTouchEvent', {
        type:'touchStart', touchPoints:[point(112,1),point(848,2)]
      });
      await driving;
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await page.screenshot({path:'test-output/web-driving.png'});
      console.log('WEB_SMOKE_OK', rect);
    } finally {
      await page.screenshot({path:'test-output/final.png'});
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
