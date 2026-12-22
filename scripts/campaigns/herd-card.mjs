import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.CAMPAIGN_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.CAMPAIGN_CHROME||undefined});
try{
 const page=await browser.newPage({viewport:{width:1600,height:800}});
 await page.goto(new URL('./herd-card.html',import.meta.url).href);
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode()));});
 assert.equal(await page.evaluate(()=>document.fonts.check('110px House')&&document.body.scrollWidth===1600&&document.body.scrollHeight===800),true);
 await page.screenshot({path:fileURLToPath(new URL('../../site/assets/giveaways/guest-pass/take-a-bull-home-v1.jpg',import.meta.url)),quality:95});
}finally{await browser.close();}
