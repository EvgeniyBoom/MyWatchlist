// Pages Google checks before the app can be used by everyone.
const {test,expect}=require('@playwright/test');
const {mockApp}=require('./mock');

for(const [file,title] of [['privacy.html','Privacy Policy'],['terms.html','Terms of Use']])
test(`${file} opens and has all three languages`,async({page})=>{
  await page.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  const res=await page.goto('/'+file);expect(res.status()).toBe(200);
  await expect(page.locator('#en h1')).toHaveText(title);
  for(const id of ['en','ru','uk'])await expect(page.locator('#'+id)).toBeVisible();
  await expect(page.locator('#en')).toContainText('github.com/EvgeniyBoom/MyWatchlist/issues');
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
