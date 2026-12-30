const { chromium } = require('playwright-core');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
    const errors=[], logs=[];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('console', m=>{if(m.type()==='error' && !m.text().includes('favicon.ico')) errors.push(m.text()); else if(m.type()==='log') logs.push(m.text());});
    await page.goto('http://127.0.0.1:8765/index.html',{waitUntil:'domcontentloaded'});
    fs.mkdirSync('test-output',{recursive:true});
    try { await page.waitForFunction(()=>document.querySelector('canvas') && !document.getElementById('status'),undefined,{timeout:45000}); }
    catch(error) {
      await page.screenshot({path:'test-output/web-failure.png'}).catch(()=>{});
      console.error(JSON.stringify({errors,logs,status:await page.locator('#status').innerText().catch(()=>null)}));
      throw error;
    }
    await page.waitForTimeout(1200);
    const state=await page.evaluate(()=>({width:document.querySelector('canvas').width,height:document.querySelector('canvas').height,status:document.getElementById('status')?'present':'removed'}));
    if(state.width < 300 || state.height < 200) throw new Error('Canvas is too small: '+JSON.stringify(state));
    fs.mkdirSync('test-output',{recursive:true});
    await page.screenshot({path:'test-output/web-preview.png'});
    await page.locator('canvas').click({position:{x:480,y:240}});
    await page.keyboard.down('w');
    await page.waitForTimeout(1800);
    await page.keyboard.up('w');
    await page.screenshot({path:'test-output/web-driving.png'});
    const before=fs.readFileSync('test-output/web-preview.png'),after=fs.readFileSync('test-output/web-driving.png');
    if(before.equals(after)) throw new Error('No frame changes during the test');
    if(errors.length) throw new Error(errors.join('\n'));
    console.log('WEB_SMOKE_OK',JSON.stringify({state,logs:logs.slice(0,6)}));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
