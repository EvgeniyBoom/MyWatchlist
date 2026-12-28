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
  await expect(page.locator('.s .note')).toContainText('Посоветовал друг');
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
