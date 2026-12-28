// The version number lives in three places; they must agree.
const {test,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('version.js, package.json and the top of CHANGELOG.md agree',()=>{
  const v=/APP_VERSION='([^']+)'/.exec(read('js/version.js'))[1];
  expect(v).toMatch(/^\d+\.\d+\.\d+$/);
  expect(JSON.parse(read('package.json')).version).toBe(v);
  expect(/^## \[([^\]]+)\]/m.exec(read('CHANGELOG.md'))[1]).toBe(v);
});
test('the version is shown in settings',async({page})=>{
  const {mockApp}=require('./mock');await mockApp(page);await page.goto('/index.html#prefs');
  const v=/APP_VERSION='([^']+)'/.exec(read('js/version.js'))[1];
  await expect(page.locator('#sbody .ver')).toContainText(v);
  await expect(page.locator('#sbody .devb')).toHaveCount(0);
});
test('the test build under /dev/ is marked',async({page})=>{
  const {mockApp}=require('./mock');await mockApp(page);await page.goto('/dev/index.html#prefs');
  await expect(page.locator('#t-title .devb')).toHaveText('DEV');
  await expect(page.locator('#sbody .ver .devb')).toBeVisible();
});
