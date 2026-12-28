// Notes, episodes, and genres / release date filled in by themselves
const {test,expect}=require('@playwright/test');const {mockApp}=require('./mock');const {H}=require('./fixtures');
const row=(id,ext,extra={})=>[id,`Тайтл ${id}`,`Тайтл ${id}`,`Title ${id}`,1,'','Сериал','Аниме',extra.status||'Смотрю','','2026-12-01 10:00',extra.note||'',ext,'','',extra.genres??'',extra.date??''];
const anime={id:77,name:'Title 77',russian:'Тайтл',kind:'tv',aired_on:'2024-10-05',episodes:12,episodes_aired:12,status:'released',genres:[{name:'Comedy'},{name:'Shounen'},{name:'Fantasy'}],image:{}};
test('a note can be written while editing',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'')]});
  await page.goto('/index.html#t-1');await page.locator('[data-ed="1"]').click();
  await page.locator('textarea[data-en="1"]').fill('Посоветовал друг, смотреть с субтитрами');
  await page.locator('[data-save="1"]').click();
  await expect.poll(()=>JSON.stringify(st.writes)).toContain('Посоветовал друг, смотреть с субтитрами');
  await expect(page.locator('.memo')).toContainText('Посоветовал друг');
});
test('a single title shows its episodes and gets genres and release date saved',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')]});
  await page.route(/shikimori\.io\/api\/animes\/77$/,r=>r.fulfill({json:anime}));
  await page.goto('/index.html#t-1');
  await expect(page.locator('.own')).toContainText('12');
  await expect.poll(()=>JSON.stringify(st.writes)).toContain('Comedy, Fantasy'); // demographics like Shounen are left out
  expect(JSON.stringify(st.writes)).toContain('2024-10-05');
  await expect(page.locator('.gnr')).toContainText('Comedy');
});

test('genres come from GraphQL when the REST API has none yet',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77',{date:''})]});
  await page.route(/shikimori\.io\/api\/animes\/77$/,r=>r.fulfill({json:{...anime,genres:[]}}));
  await page.route(/shikimori\.io\/api\/graphql/,r=>{const q=r.request().postData();
    r.fulfill({json:q.includes('genres')?{data:{animes:[{genres:[{name:'Fantasy'},{name:'Reincarnation'}]}]}}:{data:{animes:[]}}})});
  await page.goto('/index.html#t-1');
  await expect.poll(()=>JSON.stringify(st.writes)).toContain('Fantasy, Reincarnation');
});

test('the note stands out on the title page',async({page})=>{
  await mockApp(page,{list:[H,row(1,'',{note:'Смотреть ради музыки'})]});
  await page.goto('/index.html#t-1');
  await expect(page.locator('.memo p')).toHaveText('Смотреть ради музыки');
  // on its own line under the status, never squeezed beside it
  const m=await page.locator('.memo').boundingBox(),st=await page.locator('.stbig').boundingBox();
  expect(m.y).toBeGreaterThanOrEqual(st.y+st.height);
});
test('seasons are ordered by release date, not by when they were added',async({page})=>{
  const r=(id,season,fmt,date)=>{const x=row(id,'',{date});x[4]=season;x[6]=fmt;x[14]='fr:x';return x};
  // added in the order: season 3, film, season 1, season 2
  await mockApp(page,{list:[H,r(1,3,'Сериал','2022-01-10'),r(2,'','Фильм','2021-06-01'),r(3,1,'Сериал','2019-04-05'),r(4,2,'Сериал','')]});
  await page.goto('/index.html');await expect(page.locator('.c').first()).toBeVisible();const ids=await (page.evaluate(()=>groups.find(g=>g.k==='fr:x').rows.map(r=>r.id)));
  expect(ids).toEqual([3,2,1,4]); // dated ones by date; one without a date goes last until its date is known
});
