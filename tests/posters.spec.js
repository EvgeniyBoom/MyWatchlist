// Shikimori posters: the current ones come from its GraphQL API, the grid gets the lighter size
const {test,expect}=require('@playwright/test');const {mockApp}=require('./mock');const {H}=require('./fixtures');
const row=(id,ext,img='')=>[id,`Тайтл ${id}`,`Тайтл ${id}`,`Title ${id}`,1,'','Сериал','Аниме','Смотрю','','2026-12-01 10:00','',ext,img,'','Action','2020-01-01'];
const U='https://shikimori.io/uploads/poster/animes/';
test('anime posters use the current Shikimori image, unless one was picked by hand',async({page})=>{
  let asked='';
  await mockApp(page,{list:[H,row(1,'shiki:77'),row(2,'shiki:78','https://cdn.hikka.io/own.jpg#pick'),row(3,'shiki:79'),row(4,'shiki:80','https://cdn.hikka.io/auto.jpg')]});
  await page.route(/shikimori\.io\/api\/graphql/,r=>{asked=JSON.parse(r.request().postData()).query;
    r.fulfill({json:{data:{animes:[{id:'77',poster:{originalUrl:U+'77/o.jpeg',main2xUrl:U+'77/m2.webp'}},{id:'79',poster:{originalUrl:'https://shikimori.io/assets/missing.png'}},{id:'80',poster:{originalUrl:U+'80/o.jpeg',main2xUrl:U+'80/m2.webp'}}]}}})});
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=','base64');
  await page.route(/shikimori\.io\/(uploads|system)\//,r=>r.fulfill({contentType:'image/png',body:png}));
  await page.goto('/index.html');
  await expect(page.locator('.c img[data-pm="1"]')).toHaveAttribute('src',U+'77/m2.webp');
  expect(asked).toContain('"77,79,80"'); // a poster picked by hand is not looked up
  const p=await page.evaluate(()=>Object.fromEntries(rows.map(r=>[r.id,r.poster])));
  expect(p[1]).toBe(U+'77/o.jpeg'); // the title page gets the full size
  expect(p[2]).toBe('https://cdn.hikka.io/own.jpg#pick');
  expect(p[4]).toBe(U+'80/o.jpeg'); // a Hikka poster filled in by the wizard gives way to the new Shikimori one
  expect(p[3]).toBe('https://shikimori.io/system/animes/original/79.jpg'); // no new poster: the old address stays
  // the title page shows it too, in full size, also where a wizard-filled Hikka poster was
  await page.goto('/index.html#t-4');await expect(page.locator('.hero img')).toHaveAttribute('src',U+'80/o.jpeg');
  // remembered: the next visit does not ask again
  const shp=await page.evaluate(()=>JSON.parse(localStorage.getItem('wl.shp')));
  expect(shp['77'].o).toBe(U+'77/o.jpeg');expect(shp['79']).toBe(0);
});

test('a poster picked by hand is marked so it is never replaced',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')]});
  await page.goto('/index.html#t-1');
  await page.locator('[data-pp]').click();
  await page.locator('#pp-url').fill('https://example.com/my.jpg');await page.locator('[data-ppurl]').click();
  await expect.poll(()=>JSON.stringify(st.writes)).toContain('https://example.com/my.jpg#pick');
});
