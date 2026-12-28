const {test,expect}=require('@playwright/test');
const {mockApp}=require('./mock');
const widths=[320,390,768,1024,1300,1920];
for(const w of widths)for(const size of ['s','m','l'])
test(`pages hold whole rows and the pager fits on one line: ${w}px, size ${size}`,async({page})=>{
  await page.setViewportSize({width:w,height:900});
  await mockApp(page,{local:{size}});await page.goto('/index.html');
  await expect(page.locator('#pager button').first()).toBeVisible();
  for(const pg of [1,2]){
    await page.evaluate(n=>{pgN=n;render()},pg);
    const r=await page.evaluate(()=>{const n=document.querySelectorAll('#grid .c').length,bs=[...document.querySelectorAll('#pager button')];
      return {n,cols:gridCols,lines:new Set(bs.map(b=>Math.round(b.getBoundingClientRect().top))).size,right:Math.max(...bs.map(b=>b.getBoundingClientRect().right))}});
    expect(r.n%r.cols,`page ${pg}: ${r.n} cards in ${r.cols} columns`).toBe(0);
    expect(r.lines).toBe(1);
    expect(r.right).toBeLessThanOrEqual(w);
  }
});

test('changing the tab or the search goes back to page 1',async({page})=>{
  await mockApp(page);await page.goto('/index.html');
  await page.locator('#pager button',{hasText:/^2$/}).click();
  await expect(page.locator('#pager .on')).toHaveText('2');
  await page.locator('#tabs [data-v="Просмотрено"]').click();
  expect(await page.evaluate(()=>pgN)).toBe(1);
  await page.locator('#tabs [data-v="all"]').click();
  await page.locator('#pager button',{hasText:/^3$/}).click();
  await page.fill('#q','Аниме');
  await expect(page.locator('#pager .on')).toHaveText('1');
});

test('the add tile is centred',async({page})=>{
  await mockApp(page);await page.goto('/index.html');await expect(page.locator('#addc')).toBeVisible();
  const d=await page.evaluate(()=>{const a=document.querySelector('#addc .ph').getBoundingClientRect(),b=document.querySelector('#addc .ph b').getBoundingClientRect();
    return [a.left+a.width/2-(b.left+b.width/2),a.top+a.height/2-(b.top+b.height/2)]});
  expect(Math.abs(d[0])).toBeLessThan(1);expect(Math.abs(d[1])).toBeLessThan(1);
});
test('on a phone a swipe turns the list pages',async({browser})=>{
  const ctx=await browser.newContext({viewport:{width:390,height:800},hasTouch:true,isMobile:true});const page=await ctx.newPage();
  await mockApp(page,{local:{per:12}});await page.goto('/index.html');
  const on=()=>page.locator('#pager .on').textContent();
  await expect(page.locator('#pager .on')).toHaveText('1');
  const swipe=(x0,x1)=>page.evaluate(([x0,x1])=>{const g=document.getElementById('grid');
    const t=x=>new Touch({identifier:1,target:g,clientX:x,clientY:300});
    g.dispatchEvent(new TouchEvent('touchstart',{touches:[t(x0)],changedTouches:[t(x0)],bubbles:true}));
    g.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[t(x1)],bubbles:true}))},[x0,x1]);
  await swipe(300,100);await expect(page.locator('#pager .on')).toHaveText('2');
  await swipe(100,300);await expect(page.locator('#pager .on')).toHaveText('1');
  await swipe(100,300);await expect(page.locator('#pager .on')).toHaveText('1'); // nothing before page 1
  await ctx.close();
});
