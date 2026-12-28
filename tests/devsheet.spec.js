// The test build (/dev/) works with a sheet of its own and never touches the main one
const {test,expect}=require('@playwright/test');const {mockApp}=require('./mock');
test('test build: separate storage, copy of the main sheet on first run',async({page})=>{
  await mockApp(page);
  const calls=[];let copied=false;
  await page.route('https://www.googleapis.com/drive/v3/**',r=>{const q=r.request(),u=decodeURIComponent(q.url());calls.push(q.method()+' '+u+' '+(q.postData()||''));
    const j=o=>r.fulfill({contentType:'application/json',body:JSON.stringify(o)});
    if(u.includes("key='watchlist_dev'"))return j({files:copied?[{id:'D1'}]:[]});
    if(u.includes("key='watchlist'"))return j({files:[{id:'M1'}]});
    if(u.includes('/files/M1/copy')){copied=true;return j({id:'D1'})}
    return j({})});
  await page.goto('/dev/index.html');
  await page.locator('#g-copy').click();
  await expect(page.locator('.c').first()).toBeVisible();
  expect(calls.some(c=>c.startsWith('POST')&&c.includes('/files/M1/copy')&&c.includes('Watch List (dev)'))).toBe(true);
  expect(calls.some(c=>c.startsWith('PATCH')&&c.includes('/files/D1')&&c.includes('"watchlist":null')&&c.includes('"watchlist_dev":"1"'))).toBe(true);
  expect(calls.some(c=>c.startsWith('PATCH')&&c.includes('/files/M1'))).toBe(false); // the main sheet is left alone
  const ls=await page.evaluate(()=>({dev:localStorage.getItem('wld.sid'),main:localStorage.getItem('wl.sid')}));
  expect(ls.dev).toBe('"D1"');expect(ls.main).toBeNull();
});
test('main site never sees the test sheet',async({page})=>{
  await mockApp(page);let q='';
  await page.route('https://www.googleapis.com/drive/v3/files?**',r=>{q=decodeURIComponent(r.request().url());r.fulfill({contentType:'application/json',body:JSON.stringify({files:[{id:'S1'}]})})});
  await page.goto('/index.html');await expect(page.locator('.c').first()).toBeVisible();
  expect(q).toContain("key='watchlist'");expect(q).not.toContain('watchlist_dev');
  await expect(page.locator('#g-copy')).toHaveCount(0);
});
