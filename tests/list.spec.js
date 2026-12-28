const {test,expect}=require('@playwright/test');
const {mockApp}=require('./mock');
const cards=p=>p.locator('#grid .c:not(.addc)');

test('list loads with counts in categories and status tabs',async({page})=>{
  await mockApp(page);await page.goto('/index.html');
  await expect(page.locator('#cats button').first()).toContainText('138');
  const cats=await page.locator('#cats button').allTextContents();
  expect(cats.length).toBe(5);
  await expect(page.locator('#addc')).toBeVisible();
});

test('category row filters the grid and the status counts',async({page})=>{
  await mockApp(page,{local:{per:0}});await page.goto('/index.html');
  await page.locator('#cats [data-c="Фильмы"]').click();
  await expect(cards(page)).toHaveCount(14);
  await expect(page.locator('#tabs [data-v="all"] span')).toHaveText('14');
  await page.locator('#cats [data-c=""]').click();
  await expect(cards(page)).toHaveCount(138);
});

test('search finds titles in every language',async({page})=>{
  await mockApp(page,{local:{per:0}});await page.goto('/index.html');
  await page.fill('#q','Тестовая франшиза');
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText(/3/);
});

test('a franchise with three seasons is one title',async({page})=>{
  await mockApp(page,{local:{per:0,names:'ru'}});await page.goto('/index.html');
  await page.fill('#q','франшиза');
  await cards(page).first().click();
  await expect(page).toHaveURL(/#t-\d+/);
  await expect(page.locator('#pbody')).toContainText('Тестовая франшиза');
});

test('add tile opens the add page',async({page})=>{
  await mockApp(page);await page.goto('/index.html');
  await page.locator('#addc').click();
  await expect(page).toHaveURL(/#add$/);
});
