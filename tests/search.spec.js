// Search keeps working when one of its sources is busy or down
const {test,expect}=require('@playwright/test');const {mockApp}=require('./mock');
const SH=/shikimori\.io\/api\/animes/, HK=/workers\.dev\/hikka\/search/;
const shiki=[{id:1,name:'Test Anime',russian:'Тест',kind:'tv',aired_on:'2020-01-01',episodes:12,image:{}}];
const hikka={list:[{mal_id:2,title_ua:'Інше',title_ja:'Other',media_type:'tv',year:2021,image:''}]};
async function open(page,setup){await mockApp(page);await setup();await page.goto('/index.html#add');await page.locator('#aq').fill('test');}
test('Shikimori down: Hikka results are still shown',async({page})=>{
  await open(page,async()=>{await page.route(SH,r=>r.fulfill({status:429,body:''}));await page.route(HK,r=>r.fulfill({json:hikka}));});await expect(page.locator('.ar')).toHaveCount(1);await expect(page.locator('.ar')).toContainText('Hikka');
});
test('a busy source is retried once',async({page})=>{
  let n=0;await open(page,async()=>{await page.route(SH,r=>{n++;return n===1?r.fulfill({status:429,body:''}):r.fulfill({json:shiki})});
    await page.route(HK,r=>r.fulfill({json:{list:[]}}));});await expect(page.locator('.ar')).toContainText('Тест');expect(n).toBe(2);
});
test('both sources down: an error is shown',async({page})=>{
  await open(page,async()=>{await page.route(SH,r=>r.fulfill({status:500,body:''}));await page.route(HK,r=>r.fulfill({status:500,body:''}));});
  await expect(page.getByText(/unavailable/)).toBeVisible();
  await expect(page.locator('.ar')).toHaveCount(0);
});
test('a note can be written when adding',async({page})=>{
  let st;await page.goto('about:blank');
  st=await mockApp(page);await page.route(SH,r=>r.fulfill({json:shiki}));await page.route(HK,r=>r.fulfill({json:{list:[]}}));
  await page.goto('/index.html#add');await page.locator('#aq').fill('test');
  await page.locator('.ar').first().click();
  await page.locator('#f-note').fill('Хвалили за музыку');
  await page.locator('#ago').click();
  await expect.poll(()=>JSON.stringify(st.writes)).toContain('Хвалили за музыку');
});
