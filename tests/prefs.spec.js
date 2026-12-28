const {test,expect}=require('@playwright/test');
const {mockApp}=require('./mock');
const choose=(page,id,v)=>page.evaluate(([id,v])=>{const s=document.getElementById(id);s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}))},[id,v]);

test('settings are written to the sheet, size per device',async({page})=>{
  await page.setViewportSize({width:1300,height:900});
  const st=await mockApp(page);await page.goto('/index.html#prefs');
  await expect(page.locator('#s-sz')).toBeAttached();
  await choose(page,'s-sz','l');await choose(page,'s-ui','ru');
  await expect.poll(()=>JSON.stringify(st.prefs)).toContain('"size.d","l"');
  expect(JSON.stringify(st.prefs)).toContain('"ui","ru"');
  expect(JSON.stringify(st.prefs)).not.toContain('size.m');
});

test('a new phone takes shared settings but keeps its own size',async({page})=>{
  await page.setViewportSize({width:390,height:800});
  await mockApp(page,{prefs:[['Ключ','Значение'],['ui','uk'],['size.d','l'],['per.d','96']]});
  await page.goto('/index.html');
  await expect(page.locator('#tabs [data-v="all"]')).toContainText('Усі');
  expect(await page.evaluate(()=>[lang,gsize,perPage,DEV])).toEqual(['uk','m',24,'m']);
});

test('the list still works when the settings sheet cannot be read',async({page})=>{
  const st=await mockApp(page);
  await page.route('https://sheets.googleapis.com/**Настройки**',r=>r.fulfill({status:500,body:'boom'}));
  await page.goto('/index.html');
  await expect(page.locator('#grid .c').nth(3)).toBeVisible();
  expect(st.prefs).toBeNull();
});
