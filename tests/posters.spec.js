// Shikimori posters: the current ones come from its GraphQL API, the grid gets the lighter size
const {test,expect}=require('@playwright/test');const {mockApp}=require('./mock');const {H}=require('./fixtures');
const row=(id,ext,img='')=>[id,`Тайтл ${id}`,`Тайтл ${id}`,`Title ${id}`,1,'','Сериал','Аниме','Смотрю','','2026-12-01 10:00','',ext,img,'','Action','2020-01-01'];
const U='https://shikimori.io/uploads/poster/animes/';
test('anime posters use the current Shikimori image, unless the sheet has its own',async({page})=>{
  let asked='';
  await mockApp(page,{list:[H,row(1,'shiki:77'),row(2,'shiki:78','https://cdn.hikka.io/own.jpg'),row(3,'shiki:79')]});
  await page.route(/shikimori\.io\/api\/graphql/,r=>{asked=JSON.parse(r.request().postData()).query;
    r.fulfill({json:{data:{animes:[{id:'77',poster:{originalUrl:U+'77/o.jpeg',main2xUrl:U+'77/m2.webp'}},{id:'79',poster:{originalUrl:'https://shikimori.io/assets/missing.png'}}]}}})});
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=','base64');
  await page.route(/shikimori\.io\/(uploads|system)\//,r=>r.fulfill({contentType:'image/png',body:png}));
  await page.goto('/index.html');
  await expect(page.locator('.c img[data-pm="1"]')).toHaveAttribute('src',U+'77/m2.webp');
  expect(asked).toContain('"77,79"'); // a title with its own poster is not looked up
  const p=await page.evaluate(()=>Object.fromEntries(rows.map(r=>[r.id,r.poster])));
  expect(p[1]).toBe(U+'77/o.jpeg'); // the title page gets the full size
  expect(p[2]).toBe('https://cdn.hikka.io/own.jpg');
  expect(p[3]).toBe('https://shikimori.io/system/animes/original/79.jpg'); // no new poster: the old address stays
  // remembered: the next visit does not ask again
  const shp=await page.evaluate(()=>JSON.parse(localStorage.getItem('wl.shp')));
  expect(shp['77'].o).toBe(U+'77/o.jpeg');expect(shp['79']).toBe(0);
});
