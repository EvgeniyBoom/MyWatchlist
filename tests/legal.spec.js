// Pages Google checks before the app can be used by everyone.
const {test,expect}=require('@playwright/test');
const {mockApp}=require('./mock');

for(const [file,title] of [['privacy.html','Privacy Policy'],['terms.html','Terms of Use']])
test(`${file} opens and has all three languages`,async({page})=>{
  await page.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  const res=await page.goto('/'+file);expect(res.status()).toBe(200);
  await expect(page.locator('#en h1')).toHaveText(title);
  for(const id of ['en','ru','uk'])await expect(page.locator('#'+id)).toBeVisible();
  for(const id of ['en','ru','uk']){
    await expect(page.locator(`#${id} a[href="mailto:shatalov.evhenii@gmail.com"]`).first()).toBeVisible();
    await expect(page.locator(`#${id} a[href="https://github.com/EvgeniyBoom/MyWatchlist/issues"]`)).toHaveCount(1);
  }
  // the same structure in every language
  const n=await page.locator('#en h2').count();
  expect(n).toBeGreaterThan(8);
  await expect(page.locator('#ru h2')).toHaveCount(n);await expect(page.locator('#uk h2')).toHaveCount(n);
  await expect(page.locator('link[rel="icon"]')).toHaveCount(1);
});

test('privacy policy names the Google permission and the Limited Use promise',async({page})=>{
  await page.route(/^https?:\/\/(?!localhost)/,r=>r.abort());await page.goto('/privacy.html');
  const en=page.locator('#en');
  await expect(en).toContainText('https://www.googleapis.com/auth/drive.file');
  await expect(en).toContainText('Limited Use');
  await expect(en.locator('a[href="https://developers.google.com/terms/api-services-user-data-policy"]')).toHaveCount(1);
});

test('the app asks Google only for drive.file',async({page})=>{
  await page.route(/^https?:\/\/(?!localhost)/,r=>r.abort());await page.goto('/index.html');
  expect(await page.evaluate(()=>SCOPE)).toBe('https://www.googleapis.com/auth/drive.file');
});

test('signed-out home page describes the app and links the policies',async({page})=>{
  await page.route(/^https?:\/\/(?!localhost)/,r=>r.abort());await page.goto('/index.html');
  await expect(page.locator('#g-in')).toBeVisible();
  await expect(page.locator('.gfeat li')).toHaveCount(4);
  await expect(page.locator('#gate a[href="privacy.html"]')).toBeVisible();
  await expect(page.locator('#gate a[href="terms.html"]')).toBeVisible();
  await expect(page.locator('#about')).toContainText('own Google Drive');
});

test('signed in: the about block is hidden and Settings link the policies',async({page})=>{
  await mockApp(page);await page.goto('/index.html#prefs');
  await expect(page.locator('#about')).toBeHidden();
  await expect(page.locator('#sbody a[href="privacy.html"]')).toBeVisible();
});

test('each title links back to its source',async({page})=>{
  await page.route(/^https?:\/\/(?!localhost)/,r=>r.abort());await page.goto('/index.html');
  expect(await page.evaluate(()=>{rows=[];localStorage.setItem('wl.meta',JSON.stringify({6:{u:'/animes/z6-six'},h7:{u:'seven-1a'}}));return [srcLink({ext:'shiki:6'}),srcLink({ext:'mal:7'}),srcLink({ext:'shiki:5'}),srcLink({ext:'mal:5'}),srcLink({ext:'tmdb:tv:7'}),srcLink({ext:'tmdb:movie:8'}),srcLink({ext:''})]})).toEqual([['Shikimori','https://shikimori.io/animes/z6-six'],['Hikka','https://hikka.io/anime/seven-1a'],
    ['Shikimori','https://shikimori.io/animes?search='],['Hikka','https://hikka.io/anime?search='],['TMDB','https://www.themoviedb.org/tv/7'],['TMDB','https://www.themoviedb.org/movie/8'],null]);
});

test('settings show the official TMDB logo',async({page})=>{
  await mockApp(page);await page.goto('/index.html#prefs');
  const ok=await page.locator('.tmdb img').evaluate(i=>i.complete&&i.naturalWidth>0);
  expect(ok).toBe(true);
});
