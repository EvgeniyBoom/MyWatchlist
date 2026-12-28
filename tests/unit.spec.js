// Unit tests: single functions with hand-made input, no clicking.
// They run in the browser because the site's scripts are plain browser scripts.
const {test,expect}=require('@playwright/test');
let page;
test.beforeAll(async({browser})=>{
  page=await browser.newPage();
  await page.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  await page.goto('/index.html');                 // not signed in: the scripts load, nothing is fetched
  await page.waitForFunction(()=>typeof build==='function'&&typeof parseSeasons==='function');
});
test.afterAll(()=>page.close());
const run=(fn,arg)=>page.evaluate(fn,arg);

test.describe('season ranges typed on the add page',()=>{
  const cases=[['1-3',[1,2,3]],['1,3',[1,3]],[' 2 , 2-3 ',[2,3]],['4–5',[4,5]],['',['']],['3-1',null],['abc',null],['1-100',null],['1,,2',null]];
  for(const [v,want] of cases)test(`"${v}"`,async()=>expect(await run(v=>parseSeasons(v),v)).toEqual(want));
});

test.describe('reading the sheet',()=>{
  const read=values=>run(async values=>{
    api=async()=>({valueRanges:[{values},{values:[['ID тайтла','Тип','Номер','Исполнитель','Название','Ссылка'],[2,'OP',1,'A','B','']]}]});
    await loadAll();return {rows:rows.map(({_row,id,ua,ru,orig,rating,status,ext,poster,season})=>({_row,id,ua,ru,orig,rating,status,ext,poster,season})),tracks,cols};
  },values);

  test('columns are found by their header, in any order',async()=>{
    const r=await read([['Статус','Оригинальное название','ID','Оценка'],['Просмотрено','Frieren',7,'9']]);
    expect(r.rows).toEqual([expect.objectContaining({id:7,orig:'Frieren',status:'Просмотрено',rating:9,_row:2})]);
  });
  test('missing columns read as empty and unknown columns are ignored',async()=>{
    const r=await read([['ID','Название (рус)','Что-то своё'],[1,'Фрирен','x']]);
    expect(r.rows[0]).toMatchObject({ua:'',orig:'',ext:'',ru:'Фрирен'});
    expect(r.cols).toEqual({id:0,ru:1});
  });
  test('rows with no ID or no name are skipped, spaces are trimmed',async()=>{
    const r=await read([['ID','Название (укр)','Оценка'],['','Без ID',5],[2,'',5],[3,'  Фрірен  ','abc']]);
    expect(r.rows.map(x=>[x.id,x.ua,x.rating])).toEqual([[3,'Фрірен','']]);
  });
  test('poster: own link wins, else built from the Shikimori ID, always the large size',async()=>{
    const r=await read([['ID','Название (укр)','ID в базе','Постер'],
      [1,'A','shiki:52991',''],[2,'B','shiki:1','https://shikimori.io/system/animes/preview/1.jpg'],[3,'C','tmdb:movie:5','https://image.tmdb.org/t/p/w342/x.jpg'],[4,'D','','']]);
    expect(r.rows.map(x=>x.poster)).toEqual(['https://shikimori.io/system/animes/original/52991.jpg','https://shikimori.io/system/animes/original/1.jpg','https://image.tmdb.org/t/p/w780/x.jpg','']);
  });
  test('tracks are read too',async()=>{
    const r=await read([['ID','Название (укр)'],[2,'A']]);
    expect(r.tracks).toEqual([{_row:2,tid:2,type:'OP',num:'1',artist:'A',title:'B',link:''}]);
  });
});

test.describe('grouping entries into titles',()=>{
  const group=(list,meta={})=>run(([list,meta])=>{
    localStorage.setItem('wl.meta',JSON.stringify(meta));
    rows=list.map(r=>({ua:'',ru:'',orig:'',ext:'',fr:'',season:'',fmt:'Сериал',...r}));build();
    return groups.map(g=>({k:g.k,ids:g.rows.map(r=>r.id),head:g.head.id,n:g.rows.map(r=>r._n||0)}));
  },[list,meta]);

  test('the «Франшиза» column ties seasons with different IDs into one title',async()=>{
    const g=await group([{id:1,orig:'A',ext:'shiki:1'},{id:2,orig:'A 2',ext:'shiki:2',fr:'shiki:1'},{id:3,orig:'B',ext:'shiki:9'}]);
    expect(g.map(x=>x.ids)).toEqual([[1,2],[3]]);
  });
  test('rows sharing «Франшиза» are one title, head is the oldest row',async()=>{
    const g=await group([{id:5,orig:'A 2',ext:'shiki:2',fr:'fr:a'},{id:1,orig:'A',ext:'shiki:1',fr:'fr:a'},{id:3,orig:'B'}]);
    expect(g).toEqual([expect.objectContaining({k:'fr:a',ids:[1,5],head:1}),expect.objectContaining({k:'B',ids:[3]})]);
  });
  test('without an ID the original name groups seasons',async()=>{
    const g=await group([{id:1,orig:'Same',season:1},{id:2,orig:'Same',season:2},{id:3,ua:'Інше'}]);
    expect(g.map(x=>x.ids)).toEqual([[1,2],[3]]);
  });
  test('«solo:ID» moves an entry into a title of its own',async()=>{
    const g=await group([{id:1,orig:'Same'},{id:2,orig:'Same',fr:'solo:2'}]);
    expect(g.map(x=>x.ids)).toEqual([[1],[2]]);
  });
  test('entries are ordered by release date once every one has its own dated ID',async()=>{
    const g=await group([{id:1,orig:'Film',ext:'shiki:30',fr:'f',fmt:'Фильм'},{id:2,orig:'TV',ext:'shiki:10',fr:'f',season:1}],{30:{d:2000},10:{d:1000}});
    expect(g[0].ids).toEqual([2,1]);
  });
  test('…but keep sheet order while a date is missing',async()=>{
    const g=await group([{id:1,orig:'Film',ext:'shiki:30',fr:'f'},{id:2,orig:'TV',ext:'shiki:10',fr:'f'}],{30:{d:2000}});
    expect(g[0].ids).toEqual([1,2]);
  });
  test('several OVAs without a season get numbers 1, 2 …',async()=>{
    const g=await group([{id:1,orig:'X',fr:'f',season:1},{id:2,orig:'X OVA',fr:'f',fmt:'OVA'},{id:3,orig:'X OVA 2',fr:'f',fmt:'OVA'},{id:4,orig:'X Film',fr:'f',fmt:'Фильм'}]);
    expect(g[0].n).toEqual([0,1,2,0]);
  });
});

test.describe('small helpers',()=>{
  test('shikiId',async()=>expect(await run(()=>[shikiId({ext:'shiki:52991'}),shikiId({ext:'mal:5'}),shikiId({ext:''}),shikiId({})])).toEqual([52991,0,0,0]));
  test('bigPoster upgrades preview and TMDB sizes only',async()=>expect(await run(()=>[
    bigPoster('https://shikimori.io/system/animes/preview/5.jpg'),bigPoster('https://image.tmdb.org/t/p/w185/a.jpg'),bigPoster('https://cdn.hikka.io/x.jpg'),bigPoster(null)])).toEqual([
    'https://shikimori.io/system/animes/original/5.jpg','https://image.tmdb.org/t/p/w780/a.jpg','https://cdn.hikka.io/x.jpg','']));
  test('yearOf reads text dates and Sheets serial numbers',async()=>expect(await run(()=>[yearOf('2023-10-06'),yearOf(45205),yearOf('45205'),yearOf(''),yearOf('soon')])).toEqual(['2023','2023','2023','','']));
  test('relDate writes the date in the interface language',async()=>{
    expect(await run(()=>{lang='ru';return relDate('2023-10-06')})).toBe('6 октября 2023 г.');
    expect(await run(()=>{lang='en';return relDate('2023-10-06')})).toBe('6 October 2023');
    expect(await run(()=>relDate(''))).toBe('');
  });
  test('shortName drops the franchise name from an entry',async()=>expect(await run(()=>[
    shortName('Re:Zero: Memory Snow','Re:Zero'),shortName('Re:Zero','Re:Zero'),shortName('Другое','Re:Zero'),shortName('Слизь — фильм','слизь')])).toEqual(['Memory Snow','Re:Zero','Другое','фильм']));
  test('colL turns column numbers into sheet letters',async()=>expect(await run(()=>[colL(0),colL(25),colL(26),colL(51),colL(52)])).toEqual(['A','Z','AA','AZ','BA']));
  test('dates written to the sheet read back the same',async()=>expect(await run(()=>{const t=new Date(2026,11,28,21,5).getTime();return [fmtDt(t),dt(fmtDt(t))===t,dt(''),dt('garbage')]})).toEqual(['2026-12-28 21:05',true,0,0]));
  test('normT compares names without case, spaces and punctuation',async()=>expect(await run(()=>[normT('Re:Zero — Starting Life!'),normT('Ре:Зеро')])).toEqual(['rezerostartinglife','резеро']));
});
