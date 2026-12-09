import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const routes={'ja':'/atlas/','en':'/atlas/en/','ko':'/atlas/ko/','zh-Hant':'/atlas/zh-hant/','zh-Hans':'/atlas/zh-hans/'};
const cdn='https://unpkg.com/leaflet@1.9.4/dist/';
for(const [lang,path] of Object.entries(routes)){
 test(lang+' localized entry works at phone width',async({page})=>{
  await page.setViewportSize({width:390,height:850});
  await page.route(cdn+'leaflet.js',r=>r.fulfill({contentType:'application/javascript',body:readFileSync('node_modules/leaflet/dist/leaflet.js')}));
  await page.route(cdn+'leaflet.css',r=>r.fulfill({contentType:'text/css',body:readFileSync('node_modules/leaflet/dist/leaflet.css')}));
  await page.route('https://tile.openstreetmap.org/**',r=>r.abort());
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('lang',lang);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href','https://chiikatsu-map.com'+path);
  await expect(page.locator('link[rel=alternate]')).toHaveCount(6);
  await expect(page.getByRole('navigation').locator('a')).toHaveCount(5);
  await expect(page.locator('#cards article:visible')).toHaveCount(7);
  await expect(page.locator('#map .map-pin')).toHaveCount(7);
  await page.locator('#search').fill('大阪');
  await expect(page.locator('#cards article:visible')).toHaveCount(1);
  await expect(page.locator('#map .map-pin')).toHaveCount(1);
  await page.locator('#map .map-pin').click();
  await expect(page.locator('.leaflet-popup-content a')).toHaveAttribute('href','#chiikawaland-osaka-umeda');
  await page.locator('#search').fill('zxcfake');
  await expect(page.locator('#empty')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.locator('nav a[href="/atlas/"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang','ja');
 });
}
test('link from Japanese map and directory, no-JS guide fallback',async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,javaScriptEnabled:false,viewport:{width:360,height:800}});
  const p=await context.newPage();
  for(const route of ['/','/official.html']){
    await p.goto(route);
    await p.locator('a.language-guide').click();
    await expect(p).toHaveURL(/\/atlas\/$/);
    await expect(p.locator('#cards article:visible')).toHaveCount(7);
    await expect(p.locator('#map-fallback')).toBeVisible();
    await expect(p.locator('a[href="/spot/chiikawa-park-tokyo/"]')).toBeVisible();
  }
  await context.close();
});
