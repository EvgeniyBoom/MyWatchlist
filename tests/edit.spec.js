const {test,expect}=require('@playwright/test');
const {mockApp}=require('./mock');

test('changing a status is saved to the sheet',async({page})=>{
  const st=await mockApp(page,{local:{per:0,names:'ru'}});await page.goto('/index.html');
  await page.fill('#q','Фильмы 3 (рус)');
  await page.locator('#grid .c:not(.addc)').first().click();
  const id=+(await page.evaluate(()=>location.hash)).slice(3);
  await page.locator(`[data-ed="${id}"]`).click();
  await page.locator(`[data-st="${id}"][data-v="Брошено"]`).click();
  await page.locator(`[data-save="${id}"]`).click();
  await expect.poll(()=>st.list.find(r=>r[0]===id)[8]).toBe('Брошено');
});
