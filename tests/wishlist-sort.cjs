const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');

const item = (id, title, added = '') =>
  `<li data-itemid="${id}"><a id="itemName_${id}" href="/dp/${id}">${title}</a>${added}</li>`;
const titles = page => page.locator('.amtk-wl-card .amtk-wl-title').allTextContents();
const expectTitles = async (page, expected) => {
  for (let tries=0;tries<50;tries++) {
    const actual=await titles(page);
    if(JSON.stringify(actual)===JSON.stringify(expected))return;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.deepEqual(await titles(page), expected);
};
(async()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'amtk-test-'));
  const root=path.resolve(__dirname,'..');
  let context;
  try {
    context=await chromium.launchPersistentContext(folder,{
      channel:'chromium',
      executablePath:process.env.CHROMIUM || undefined,
      headless:true,args:['--no-sandbox',`--disable-extensions-except=${root}`,`--load-extension=${root}`],
    });
    const simulated=process.env.AMTK_MOCK_STORAGE==='1';
    if(simulated){
      const source=fs.readFileSync(path.join(root,'content_wishlist.js'),'utf8');
      await context.addInitScript({content:`
        window.chrome ??= {};
        window.chrome.storage={
          sync:{async get(defaults){return defaults;}, async set(){}},
          local:{
            async get(keys){return Object.fromEntries(keys.map(key=>[key,JSON.parse(localStorage.getItem(key)||'null')]));},
            async set(values){for(const [key,value] of Object.entries(values))localStorage.setItem(key,JSON.stringify(value));},
          },
          onChanged:{addListener(){}},
        };
        document.addEventListener('DOMContentLoaded',()=>{${source}});
      `});
    }
    const css=simulated?'<style>'+fs.readFileSync(path.join(root,'amazon.css'),'utf8')+'</style>':'';
    const sample=[
      item('B000000001','古い本','<span id="itemAddedDate_1">追加日：2025年2月8日</span>'),
      item('B000000002','日付不明','<span class="publication-date">2027-01-01</span>'),
      item('B000000003','新しい本','<span data-date-added="2026-12-11T12:34:00Z"></span>'),
      item('B000000004','同じ日','<span id="itemDateAdded_4">Added on December 11, 2026</span>'),
      item('B000000005','無効な日','<span data-date-added="2026-02-31"></span>'),
    ].join('');
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.host==='www.amazon.co.jp' && url.pathname.startsWith('/hz/wishlist/ls/')){
        const items=url.pathname.endsWith('/unknown')?
          item('B000000007','日付なし 一冊目')+item('B000000008','日付なし 二冊目'):sample;
        return route.fulfill({contentType:'text/html; charset=utf-8',body:`<meta charset="utf-8">${css}<h1>テスト用リスト</h1><ul id="g-items">${items}</ul>`});
      }
      return route.abort();
    });
    const page=await context.newPage(), errors=[];
    page.setDefaultTimeout(6500);
    if(process.env.AMTK_DEBUG){page.on('console',m=>console.log(m.type(),m.text()));page.on('pageerror',e=>console.error(e));}
    page.on('pageerror',e=>errors.push(e));
    await page.goto('https://www.amazon.co.jp/hz/wishlist/ls/date-test');
    const sort=page.getByRole('combobox',{name:'ほしい物リストの並び順'});
    await sort.waitFor().catch(async e=>{console.error((await page.content()).slice(0,3500));throw e;});
    assert.equal(await sort.inputValue(),'newest');
    const old='古い本', missing='日付不明', fresh='新しい本', same='同じ日', invalid='無効な日', latest='追加読込の本';
    await expectTitles(page,[fresh,same,old,missing,invalid]);
    assert.match(await page.locator('#amtk-wl-sort-hint').textContent(),/追加日不明の2件/);
    await sort.selectOption('native');
    await expectTitles(page,[old,missing,fresh,same,invalid]);
    await page.locator('#g-items').evaluate(el=>el.prepend(el.lastElementChild));
    await expectTitles(page,[invalid,old,missing,fresh,same]);
    await sort.selectOption('newest');
    await page.locator('#g-items').evaluate((el,html)=>el.insertAdjacentHTML('beforeend',html),
      item('B000000006',latest,'<span class="g-item-added-date"><time datetime="2026-12-12">12月12日</time></span>'));
    await expectTitles(page,[latest,fresh,same,old,invalid,missing]);
    await page.getByRole('searchbox',{name:'ほしい物リスト内を検索'}).fill('新しい');
    await expectTitles(page,[fresh]);
    await page.waitForTimeout(800); // The extension saves its cache after a 650ms debounce.
    await page.reload();
    await expectTitles(page,[latest,fresh,same,old,missing,invalid]);
    await page.goto('https://www.amazon.co.jp/hz/wishlist/ls/unknown');
    await expectTitles(page,['日付なし 一冊目','日付なし 二冊目']);
    assert.match(await page.locator('#amtk-wl-sort-hint').textContent(),/Amazon表示順/);
    await page.locator('#g-items').evaluate(el=>el.prepend(el.lastElementChild));
    await expectTitles(page,['日付なし 二冊目','日付なし 一冊目']);
    const native=page.locator('#g-items');
    assert.equal(await native.isVisible(),false);
    await page.getByRole('button',{name:'全件収集を試す'}).click();
    await page.locator('#amtk-wl-floating-stop').waitFor();
    await page.getByRole('button',{name:'Amazon元の表示',exact:true}).click();
    assert.equal(await native.isVisible(),true);
    assert.equal(await page.locator('#amtk-wishlist-panel,#amtk-wl-floating-stop,#amtk-wl-modal').count(),0);
    assert.equal(await page.locator('html').evaluate(e=>e.classList.contains('amtk-wl-hide-native')),false);
    await native.evaluate(e=>{ e.append(e.lastElementChild); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(1150);
    assert.equal(await page.locator('#amtk-wishlist-panel,#amtk-wl-floating-stop,#amtk-wl-modal').count(),0);
    assert.equal(await native.isVisible(),true);
    await page.reload();
    await page.getByRole('button',{name:'Amazon元の表示',exact:true}).waitFor();
    assert.equal(await native.isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log('PASS: Japanese/ISO/English date sorting, tied/invalid/absent dates, live native reordering, lazy-loaded new items, search, cache reload, list switch, and native-only mode during collection and until reload');
  }finally{
    await context?.close();
    fs.rmSync(folder,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
