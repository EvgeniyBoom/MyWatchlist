// MyWatchlist: helpers: DOM, escaping, dropdowns, settings storage
'use strict';
const $=id=>document.getElementById(id);
const BK='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
function dd(sel){if(!sel)return;let w=sel.closest('.dd');
  if(!w){w=document.createElement('div');w.className='dd';sel.before(w);w.append(sel);w.insertAdjacentHTML('beforeend','<button type="button" class="ddb" aria-haspopup="listbox" aria-expanded="false"></button><div class="ddm" role="listbox"></div>')}
  const b=w.querySelector('.ddb'),m=w.querySelector('.ddm');b.textContent=sel.options[sel.selectedIndex]?.text||'';
  m.innerHTML=[...sel.options].map((o,i)=>`<button type="button" role="option" aria-selected="${i===sel.selectedIndex}" data-i="${i}" class="${i===sel.selectedIndex?'on':''}">${esc(o.text)}</button>`).join('')}
const ddClose=x=>document.querySelectorAll('.dd.open').forEach(d=>{if(d!==x){d.classList.remove('open');d.querySelector('.ddb').setAttribute('aria-expanded','false')}});
document.addEventListener('click',e=>{
  const b=e.target.closest('.ddb');if(b){const w=b.parentNode;ddClose(w);const o=w.classList.toggle('open');b.setAttribute('aria-expanded',o);if(o)w.querySelector('.ddm .on')?.focus();return}
  const it=e.target.closest('.ddm [data-i]');if(it){const w=it.closest('.dd'),sel=w.querySelector('select');sel.selectedIndex=+it.dataset.i;ddClose();
    sel.dispatchEvent(new Event('input',{bubbles:true}));sel.dispatchEvent(new Event('change',{bubbles:true}));dd(sel);w.querySelector('.ddb')?.focus();return}
  ddClose();
});
document.addEventListener('keydown',e=>{const w=e.target.closest?.('.dd.open');if(!w)return;
  if(e.key==='Escape'){ddClose();w.querySelector('.ddb').focus()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const it=[...w.querySelectorAll('.ddm button')],i=it.indexOf(document.activeElement);it[(i+(e.key==='ArrowDown'?1:-1)+it.length)%it.length].focus()}});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* the test build (/dev/) keeps its own sign-in, sheet and settings in this browser */
const SP=typeof IS_DEV!=='undefined'&&IS_DEV?'wld.':'wl.';
const store={get(k,d){try{const v=localStorage.getItem(SP+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(SP+k,JSON.stringify(v))}catch(e){}}};
let lang=store.get('ui','en'),names=store.get('names',null)||({uk:'ua',ru:'ru',en:'orig'})[lang];
let tracks=[],pend={},editing=new Set();let tab=store.get('tab','Смотрю'),rows=[],groups=[],cur=null;
const t=()=>T[lang];
const DEV=matchMedia('(max-width:700px)').matches?'m':'d';
let gsize=store.get('size','m'),wide=store.get('wide',false),perPage=store.get('per',DEV==='m'?24:48),pgN=1,catF=store.get('catf','');
function applyLayout(){document.documentElement.dataset.size=gsize;document.documentElement.classList.toggle('wide',wide)}
applyLayout();
const isCheck=r=>/^проверить/.test(r.note);
const nameOf=r=>{const o=names==='ua'?[r.ua,r.ru,r.orig]:names==='ru'?[r.ru,r.ua,r.orig]:[r.orig,r.ua,r.ru];return o.find(Boolean)||'—'};

