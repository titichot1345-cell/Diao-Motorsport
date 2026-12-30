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
    await page.close();
    {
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
      if (await page.locator('#screen-toggle').count()) {
        await page.locator('#screen-toggle').tap();
        await page.waitForFunction(() => !!document.fullscreenElement);
        await page.locator('#screen-toggle').tap();
        await page.waitForFunction(() => !document.fullscreenElement);
        console.log('FULLSCREEN_TOGGLE_OK');
      }
      const failures = [];
      for (const [width,height] of [[800,450],[390,844],[900,405],[844,390]]) {
        await page.setViewportSize({width,height});
        await page.waitForFunction(([w,h]) => {
          const rect = document.querySelector('canvas').getBoundingClientRect();
          return Math.abs(rect.width-w)<1 && Math.abs(rect.height-h)<1;
        }, [width,height], {timeout:10000}).catch(async err => {
          console.error('SIZE_MISMATCH',width,height,await canvas.boundingBox());
          throw err;
        });
        await page.waitForTimeout(1000);
        const buffer = await canvas.evaluate(el => [el.width, el.height]);
        console.log('BUFFER_SIZE',width,height,buffer);
        if (Math.abs(buffer[0]/buffer[1] - width/height) > 0.01) throw Error('Distorted canvas');
        const png = await page.screenshot({path:'test-output/mobile-'+width+'x'+height+'.png'});
        // Black pillarboxing would cover the entire column. Dark scene geometry may cross it.
        const edges = await page.evaluate(async data => {
          const image = new Image();
          image.src = 'data:image/png;base64,' + data;
          await image.decode();
          const surface = document.createElement('canvas');
          surface.width = image.width;
          surface.height = image.height;
          const ctx = surface.getContext('2d');
          ctx.drawImage(image,0,0);
          return [1,image.width-2].map(x => {
            const pixels = ctx.getImageData(x,0,1,image.height).data;
            let lit = 0;
            for (let i=0;i<pixels.length;i+=4) {
              if (pixels[i]+pixels[i+1]+pixels[i+2] > 3) lit++;
            }
            return lit/image.height;
          });
        }, png.toString('base64'));
        console.log('EDGE_COVERAGE',width,height,edges);
        if (edges.some(value => value < 0.95)) failures.push([width,height,edges]);
      }
      const rect = await canvas.boundingBox();
      const point = (x,id) => ({id,x:rect.width*x,y:rect.height*0.84});
      const session = await page.context().newCDPSession(page);
      const driving = page.waitForEvent('console', {
        predicate: message => message.text().includes('DIAO_MULTITOUCH_DRIVE'), timeout: 30000
      });
      await session.send('Input.dispatchTouchEvent', {
        type:'touchStart', touchPoints:[point(0.12,1),point(0.88,2)]
      });
      await driving;
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await page.screenshot({path:'test-output/mobile-driving.png'});
      if (failures.length) throw Error('Edge coverage: '+JSON.stringify(failures));
      console.log('WEB_SMOKE_OK', rect);
    } finally {
      await page.screenshot({path:'test-output/final.png'});
    }

    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
