// Tracks: OP / ED from AnimeThemes, manual add / edit / delete, and the merge step of «Проверка данных»
const {test,expect}=require('@playwright/test');const {mockApp}=require('./mock');const {H}=require('./fixtures');
const row=(id,ext)=>[id,`Тайтл ${id}`,`Тайтл ${id}`,`Title ${id}`,1,'','Сериал','Аниме','Смотрю','','2026-12-01 10:00','',ext,'','','Comedy','2024-10-05'];
const vid=l=>({nodes:[{link:l}]}),song=(title,...names)=>({title:{romaji:title},performances:names.map(n=>({alias:null,artist:{name:{main:n}}}))});
const themes={data:{findAnimeByExternalSite:[{slug:'title_77',resources:{nodes:[{site:'MAL',externalId:77}]},animethemes:[
  {type:'OP',sequence:null,slug:'OP1',song:song('First Song','Band A'),animethemeentries:[{videos:vid('https://v.animethemes.moe/Title77-OP1.webm')}]},
  {type:'OP',sequence:1,slug:'OP1v2',song:song('First Song','Band A'),animethemeentries:[{videos:vid('https://v.animethemes.moe/x.webm')}]},
  {type:'ED',sequence:1,slug:'ED1',song:song('Ending Song','Singer B','Singer C'),animethemeentries:[{videos:vid('https://v.animethemes.moe/Title77-ED1.webm')}]},
  {type:'IN',sequence:null,slug:'IN1',song:song('Insert Song','Singer D'),animethemeentries:[]}]}]}};
const at=(page,body=themes)=>page.route(/graphql\.animethemes\.moe/,r=>r.fulfill({json:body}));
const shiki=page=>page.route(/shikimori\.io\/api\/animes\/77$/,r=>r.fulfill({json:{id:77,episodes:12,episodes_aired:12,status:'released',genres:[],image:{}}}));

test('opening an anime adds its OP and ED from AnimeThemes once',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')]});await shiki(page);await at(page);
  await page.goto('/index.html#t-1');
  await expect(page.locator('.ht .tr')).toHaveCount(3);
  await expect(page.locator('.ht')).toContainText('First Song');await expect(page.locator('.ht')).toContainText('Singer B, Singer C');
  expect(st.tracks.slice(1)).toEqual([[1,'OP',1,'Band A','First Song','https://animethemes.moe/anime/title_77/OP1'],[1,'ED',1,'Singer B, Singer C','Ending Song','https://animethemes.moe/anime/title_77/ED1'],[1,'Insert',1,'Singer D','Insert Song','https://animethemes.moe/anime/title_77/IN1']]);
  await expect(page.locator('video, [data-trplay]')).toHaveCount(0); // AnimeThemes video is not embedded
  await expect(page.locator('.ht .tr').first().locator('a[href*="youtube.com"]')).toHaveAttribute('href',/Band%20A%20First%20Song/);
});
test('tracks already in the sheet are not added again',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')],tracks:[['1','OP','1','','First Song','']]});await shiki(page);await at(page);
  await page.goto('/index.html#t-1');
  await expect(page.locator('.ht .tr')).toHaveCount(3);
  expect(st.tracks.length).toBe(4);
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
  await expect(page.locator('.lkt')).toHaveCount(4);
  await page.locator('#lsave').click();
  await expect.poll(()=>st.tracks[2]?.length).toBe(0);
  expect(st.tracks[1]).toEqual([1,'OP',1,'Band A','First Song','https://animethemes.moe/anime/title_77/OP1']);
  expect(st.tracks[2]).toEqual([]);expect(st.tracks[3][1]).toBe('ED');
});
test('a failed AnimeThemes request is tried again on the next visit',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')]});await shiki(page);let n=0;
  await page.route(/graphql\.animethemes\.moe/,r=>++n===1?r.fulfill({status:503,body:''}):r.fulfill({json:themes}));
  await page.goto('/index.html#t-1');await page.waitForTimeout(500);expect(n).toBe(1);
  await page.evaluate(()=>location.hash='list');await page.evaluate(()=>location.hash='t-1');
  await expect(page.locator('.ht .tr')).toHaveCount(3);
});
test('tracks of another anime left under this number are removed',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')],tracks:[['1','OP','1','Someone','Old Song','https://animethemes.moe/anime/other_show/OP1']]});await shiki(page);await at(page);
  await page.goto('/index.html#t-1');
  await expect(page.locator('.ht')).not.toContainText('Old Song');await expect(page.locator('.ht .tr')).toHaveCount(3);
  expect(st.tracks[1]).toEqual([]);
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
test('a track gets a 30-second preview only when Deezer has the exact same song',async({page})=>{
  await mockApp(page,{list:[H,row(1,'')],tracks:[['1','OP','1','Band A','First Song',''],['1','ED','1','Singer B','Ending Song','']]});
  const hit={data:[{id:900,title:'First Song',preview:'https://cdnt-preview.dzcdn.net/x.mp3',artist:{name:'Band A'}}]},miss={data:[{id:901,title:'Ending Song (Cover)',preview:'https://cdnt-preview.dzcdn.net/y.mp3',artist:{name:'Someone'}}]};
  await page.route(/api\.deezer\.com/,r=>{const u=new URL(r.request().url()),cb=u.searchParams.get('callback'),q=u.searchParams.get('q')||'';
    r.fulfill({contentType:'text/javascript',body:`${cb}(${JSON.stringify(u.pathname==='/track/900'?hit.data[0]:q.includes('First')?hit:miss)})`})});
  await page.goto('/index.html#t-1');
  await expect(page.locator('[data-dzt="900"]')).toHaveCount(1);
  await expect(page.locator('[data-dzt]')).toHaveCount(1); // the cover is not taken
});
test('only one version of a song is kept, and exact copies go',async({page})=>{
  const L='https://animethemes.moe/anime/title_77/OP2';
  const st=await mockApp(page,{list:[H,row(1,'shiki:77')],tracks:[['1','OP','2','LiSA','My Soul, Your Beats!',L],['1','OP','2','LiSA','My Soul, Your Beats!',L],['1','OP','2','LiSA','My Soul, Your Beats!',L]]});await shiki(page);
  await at(page,{data:{findAnimeByExternalSite:[{slug:'title_77',resources:{nodes:[{site:'MAL',externalId:77}]},animethemes:[
    {type:'OP',sequence:1,slug:'OP1',song:song('My Soul, Your Beats!','lia')},{type:'OP',sequence:2,slug:'OP2',song:song('My Soul, Your Beats!','LiSA')}]}]}});
  await page.goto('/index.html#t-1');
  await expect(page.locator('.ht .tr')).toHaveCount(1);
  const left=st.tracks.slice(1).filter(x=>x.length);
  expect(left.length).toBe(1);
});
test('a character credit counts as the singer, and a doubtful preview is picked by hand',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'')],tracks:[['1','ED','2','Asami Seto','Fukashigi no Karte',''],['1','ED','3','Nao Touyama','Fukashigi no Karte','']]});
  const res={data:[{id:700,title:'Fukashigi no KARTE',preview:'https://cdnt-preview.dzcdn.net/m.mp3',artist:{name:'Mai Sakurajima(CV:Asami Seto)'},album:{title:'Single'}},
    {id:701,title:'Fukashigi no KARTE All Heroine Version',preview:'https://cdnt-preview.dzcdn.net/h.mp3',artist:{name:'Mai Sakurajima(CV:Asami Seto)'},album:{title:'All'}}]};
  await page.route(/api\.deezer\.com/,r=>{const u=new URL(r.request().url()),cb=u.searchParams.get('callback');r.fulfill({contentType:'text/javascript',body:`${cb}(${JSON.stringify(res)})`})});
  await page.goto('/index.html#t-1');
  await expect(page.locator('[data-dzt="700"]')).toHaveCount(1);
  await page.locator('[data-dzpick]').click();
  await expect(page.locator('.dzc [data-dzset]')).toHaveCount(2);
  await page.locator('.dzc [data-dzset="701"]').click();
  await expect.poll(()=>st.tracks[2][5]).toBe('https://www.deezer.com/track/701');
  await expect(page.locator('[data-dzt]')).toHaveCount(2);
});
test('the previews step removes extra versions first and keeps its list folded',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'')],tracks:[['1','ED','4','Singer A','Darling in the Night',''],['1','ED','5','Singer B','Darling in the Night',''],['1','ED','6','Singer C','Darling in the Night','']]});
  await page.route(/api\.deezer\.com/,r=>{const u=new URL(r.request().url()),cb=u.searchParams.get('callback');
    r.fulfill({contentType:'text/javascript',body:`${cb}(${JSON.stringify({data:[{id:1,title:'Darling in the Night (Cover)',preview:'https://cdnt-preview.dzcdn.net/z.mp3',artist:{name:'X'},album:{title:'Y'}}]})})`})});
  await page.goto('/index.html#link');await page.locator('#lgo7').click();
  await expect(page.locator('#ldzl')).toBeVisible();
  expect(st.tracks.slice(1).filter(x=>x.length).length).toBe(1);
  await expect(page.locator('[data-dzpick]')).toHaveCount(0);
  await page.locator('#ldzl').click();await expect(page.locator('[data-dzpick]')).toHaveCount(1);
});
test('a language version of a song counts as the same song',async({page})=>{
  const st=await mockApp(page,{list:[H,row(1,'')],tracks:[['1','OP','1','Stray Kids','TOP',''],['1','OP','1','Stray Kids','TOP -Japanese ver.-','https://animethemes.moe/anime/x/OP1']]});
  await page.goto('/index.html#link');await page.locator('#lgo7').click();
  await expect(page.locator('.lead')).toContainText('1');
  expect(st.tracks.slice(1).filter(x=>x.length).map(x=>x[4])).toEqual(['TOP -Japanese ver.-']);
});
