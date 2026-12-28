// The Google token (one hour) is renewed on a click shortly before it runs out
const {test,expect}=require('@playwright/test');const {mockApp}=require('./mock');
async function setup(page,left){
  await mockApp(page);
  await page.addInitScript(left=>{for(const p of ['wl.','wld.'])localStorage.setItem(p+'tok',JSON.stringify({v:'old',exp:Date.now()+left}));
    window.__asked=0;
    window.google={accounts:{oauth2:{hasGrantedAllScopes:()=>true,revoke(){},
      initTokenClient(o){return {requestAccessToken(){window.__asked++;setTimeout(()=>o.callback({access_token:'new',expires_in:3599}),10)}}}}}};
  },left);
  await page.goto('/index.html');await expect(page.locator('.c').first()).toBeVisible();
}
test('a click near the end of the hour renews the token without the expired screen',async({page})=>{
  await setup(page,5*60e3);
  await page.locator('#cats button').first().click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wl.tok')).v)).toBe('new');
  expect(await page.evaluate(()=>window.__asked)).toBe(1);
  await expect(page.locator('#reauth')).not.toHaveClass(/on/);
});
test('no renewal while there is plenty of time left',async({page})=>{
  await setup(page,40*60e3);
  await page.locator('#cats button').first().click();await page.waitForTimeout(100);
  expect(await page.evaluate(()=>window.__asked)).toBe(0);
});
