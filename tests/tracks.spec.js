// Tracks: OP / ED from AnimeThemes, manual add / edit / delete, and the merge step of «Проверка данных»
const {test,expect}=require('@playwright/test');const {mockApp}=require('./mock');const {H}=require('./fixtures');
const row=(id,ext)=>[id,`Тайтл ${id}`,`Тайтл ${id}`,`Title ${id}`,1,'','Сериал','Аниме','Смотрю','','2026-12-01 10:00','',ext,'','','Comedy','2024-10-05'];
const vid=l=>({nodes:[{link:l}]}),song=(title,...names)=>({title:{romaji:title},performances:names.map(n=>({alias:null,artist:{name:{main:n}}}))});
const themes={data:{findAnimeByExternalSite:[{slug:'title_77',resources:{nodes:[{site:'MAL',externalId:77}]},animethemes:[
  {type:'OP',sequence:null,slug:'OP1',song:song('First Song','Band A'),animethemeentries:[{videos:vid('https://v.animethemes.moe/Title77-OP1.webm')}]},
  {type:'OP',sequence:1,slug:'OP1v2',song:song('First Song','Band A'),animethemeentries:[{videos:vid('https://v.animethemes.moe/x.webm')}]},
  {type:'ED',sequence:1,slug:'ED1',song:song('Ending Song','Singer B','Singer C'),animethemeentries:[{videos:vid('https://v.animethemes.moe/Title77-ED1.webm')}]}]}]}};
const at=(page,body=themes)=>page.route(/graphql\.animethemes\.moe/,r=>r.fulfill({json:body}));
const shiki=page=>page.route(/shikimori\.io\/api\/animes\/77$/,r=>r.fulfill({json:{id:77,episodes:12,episodes_aired:12,status:'released',genres:[],image:{}}}));

test('opening an anime adds its OP and ED from AnimeThemes once',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')]});await shiki(page);await at(page);
  await page.goto('/index.html#t-1');
  await expect(page.locator('.ht .tr')).toHaveCount(2);
  await expect(page.locator('.ht')).toContainText('First Song');await expect(page.locator('.ht')).toContainText('Singer B, Singer C');
  expect(st.tracks.slice(1)).toEqual([[1,'OP',1,'Band A','First Song','https://animethemes.moe/anime/title_77/OP1'],[1,'ED',1,'Singer B, Singer C','Ending Song','https://animethemes.moe/anime/title_77/ED1']]);
  await page.locator('[data-trplay]').first().click();
  await expect(page.locator('video.trv')).toHaveAttribute('src','https://v.animethemes.moe/Title77-OP1.webm');
});
test('tracks already in the sheet are not added again',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')],tracks:[['1','OP','1','','First Song','']]});await shiki(page);await at(page);
  await page.goto('/index.html#t-1');
  await expect(page.locator('.ht .tr')).toHaveCount(2);
  expect(st.tracks.length).toBe(3);
});
test('a track can be added, edited and deleted by hand',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'')]});
  await page.goto('/index.html#t-1');
  await page.locator('[data-trnew]').click();
  await page.locator('[data-tf="type"]').selectOption('OST');await page.locator('[data-tf="title"]').fill('Theme of Rain');await page.locator('[data-tf="artist"]').fill('Composer X');
  await page.locator('[data-trsave]').click();
  await expect(page.locator('.ht .tr')).toHaveCount(1);await expect(page.locator('.ht')).toContainText('Theme of Rain');
  await page.locator('[data-tred]').click();await page.locator('[data-tf="title"]').fill('Theme of Snow');await page.locator('[data-trsave]').click();
  await expect(page.locator('.ht')).toContainText('Theme of Snow');expect(st.tracks[1][4]).toBe('Theme of Snow');
  await page.locator('[data-tred]').click();await page.locator('[data-trdel]').click();
  await expect(page.locator('.ht .tr')).toHaveCount(0);expect(st.tracks[1]).toEqual([]);
});
test('the merge step fixes names, adds missing tracks and removes duplicates',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')],tracks:[['1','OP','1','','first song',''],['1','OP','1','','First Song','']]});await at(page);
  await page.goto('/index.html#link');await page.locator('#lgo6').click();
  await expect(page.locator('.lkt')).toHaveCount(3);
  await page.locator('#lsave').click();
  await expect.poll(()=>st.tracks[2]?.length).toBe(0);
  expect(st.tracks[1]).toEqual([1,'OP',1,'Band A','First Song','https://animethemes.moe/anime/title_77/OP1']);
  expect(st.tracks[2]).toEqual([]);expect(st.tracks[3][1]).toBe('ED');
});
test('leaving the title page stops the video',async({page})=>{
  await mockApp(page,{list:[H,row(1,'shiki:77')]});await shiki(page);await at(page);
  await page.goto('/index.html#t-1');await page.locator('[data-trplay]').first().click();
  await expect(page.locator('video.trv')).toHaveCount(1);
  await page.goBack();await page.waitForTimeout(200);
  expect(await page.evaluate(()=>[...document.querySelectorAll('video')].every(v=>v.paused))).toBe(true);
});
test('a failed AnimeThemes request is tried again on the next visit',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')]});await shiki(page);let n=0;
  await page.route(/graphql\.animethemes\.moe/,r=>++n===1?r.fulfill({status:503,body:''}):r.fulfill({json:themes}));
  await page.goto('/index.html#t-1');await page.waitForTimeout(500);expect(n).toBe(1);
  await page.evaluate(()=>location.hash='list');await page.evaluate(()=>location.hash='t-1');
  await expect(page.locator('.ht .tr')).toHaveCount(2);
});
test('tracks of another anime left under this number are removed',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')],tracks:[['1','OP','1','Someone','Old Song','https://animethemes.moe/anime/other_show/OP1']]});await shiki(page);await at(page);
  await page.goto('/index.html#t-1');
  await expect(page.locator('.ht')).not.toContainText('Old Song');await expect(page.locator('.ht .tr')).toHaveCount(2);
  expect(st.tracks[1]).toEqual([]);
});
test('the video does not start by itself and keeps the sound level',async({page})=>{
  await mockApp(page,{list:[H,row(1,'shiki:77')]});await shiki(page);await at(page);
  await page.goto('/index.html#t-1');await page.locator('[data-trplay]').first().click();
  expect(await page.locator('video.trv').evaluate(v=>v.autoplay)).toBe(false);
  await page.locator('video.trv').evaluate(v=>{v.volume=0.3});
  await page.locator('[data-trplay]').nth(1).click();
  expect(await page.locator('video.trv').evaluate(v=>v.volume)).toBeCloseTo(0.3);
});
test('the merge step moves a track to the entry it belongs to',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77'),row(2,'shiki:78')],tracks:[['1','OP','1','Band A','First Song',''],['1','OP','2','MindaRyn','like flames','']]});
  const part2={slug:'title_78',resources:{nodes:[{site:'MAL',externalId:78}]},animethemes:[{type:'OP',sequence:null,slug:'OP1',song:song('Like Flames','MindaRyn'),animethemeentries:[{videos:vid('https://v.animethemes.moe/T78-OP1.webm')}]}]};
  await page.route(/graphql\.animethemes\.moe/,r=>r.fulfill({json:{data:{findAnimeByExternalSite:[...themes.data.findAnimeByExternalSite,part2]}}}));
  await page.goto('/index.html#link');await page.locator('#lgo6').click();
  await expect(page.locator('.lkt.move')).toHaveCount(1);
  await page.locator('#lsave').click();
  await expect.poll(()=>JSON.stringify(st.tracks[2])).toBe(JSON.stringify([2,'OP',1,'MindaRyn','Like Flames','https://animethemes.moe/anime/title_78/OP1']));
  expect(st.tracks.filter(x=>x[4]==='Like Flames').length).toBe(1); // not added a second time
});
test('a video the server will not give is replaced by another copy, then a link',async({page})=>{
  await mockApp(page,{list:[H,row(1,'shiki:77')]});await shiki(page);
  const two={data:{findAnimeByExternalSite:[{...themes.data.findAnimeByExternalSite[0],animethemes:[{type:'OP',sequence:1,slug:'OP1',song:song('First Song','Band A'),animethemeentries:[{videos:{nodes:[{link:'https://v.animethemes.moe/a.webm'},{link:'https://v.animethemes.moe/b.webm'}]}}]}]}]}};
  await at(page,two);await page.route(/v\.animethemes\.moe/,r=>r.fulfill({status:503,body:''}));
  await page.goto('/index.html#t-1');await page.locator('[data-trplay]').click();
  await expect(page.locator('video.trv')).toHaveAttribute('src','https://v.animethemes.moe/b.webm');
  await expect(page.locator('.trerr a')).toHaveAttribute('href','https://animethemes.moe/anime/title_77/OP1');
});
