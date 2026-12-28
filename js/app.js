// MyWatchlist: start screens, event handlers, start-up
'use strict';
/* ---------- gate screens ---------- */
let gs=null,gx=null;
function gate(state,extra){
  gs=state;gx=extra;const L=t();document.body.classList.toggle('gate',!!state);if(!state)return;
  const box=c=>$('gate').innerHTML=`<div class="gbox"><h1>${L.title}</h1>${c}<div class="glang"><div class="seg">${[['en','EN'],['uk','UA'],['ru','RU']].map(([k,l])=>`<button data-l="${k}" class="${k===lang?'on':''}">${l}</button>`).join('')}</div></div></div>`;
  if(state==='signin')box(`<p>${L.gText}</p><ul class="gfeat">${L.gFeat.map(f=>`<li>${f}</li>`).join('')}</ul><button class="btn p big1" id="g-in">${L.signin}</button><p class="small">${L.gPriv}</p><p class="small glinks"><a href="privacy.html">${L.privacy}</a> · <a href="terms.html">${L.terms}</a></p>`);
  if(state==='loading')box(`<p>${L.loading}</p>`);
  if(state==='nosheet')box(`<h2>${L.noSheet}</h2><p>${L.noSheetT}</p><label class="btn p big1">${L.fromFile}<input type="file" id="g-file" accept=".xlsx,.xls,.csv" hidden></label><button class="btn" id="g-empty">${L.emptySheet}</button>${IS_DEV?`<button class="btn" id="g-copy">${L.copyMain}</button><p class="note">${L.devSheet}</p>`:''}<button class="lnk" id="g-out">${L.signout}</button>`);
  if(state==='preview')box(`<h2>${esc(imp.name)}</h2><p>${L.prev(imp.list.length,imp.tracks.length)}</p><button class="btn p big1" id="g-go">${L.createIt}</button><button class="btn" id="g-back">${L.cancel}</button>`);
  if(state==='error')box(`<p>${esc(extra||L.err)}</p><button class="btn p" id="g-retry">${L.retry}</button><button class="lnk" id="g-out">${L.signout}</button>`);
}
async function start(){
  try{
    gate('loading');
    if(!await findSheet()){gate('nosheet');return}
    const [,hadPrefs]=await Promise.all([loadAll(),loadPrefs()]);if(hadPrefs===false)savePrefs();
    if(!groups.some(g=>g.rows.some(r=>r.status===tab))&&tab!=='all'&&tab!=='check')tab='all';
    gate(null);renderChrome();renderTabs();route();
    api(`${DR}/about?fields=user(displayName,emailAddress)`).then(a=>{me=a.user}).catch(()=>{});
  }catch(e){console.error(e);gate('error',String(e.message||e))}
}
function signOut(){try{if(tok&&window.google)google.accounts.oauth2.revoke(tok.v,()=>{})}catch(e){}
  tok=null;sid=null;rows=[];groups=[];tracks=[];store.set('tok',null);store.set('sid',null);store.set('signed',0);location.hash='list';gate('signin')}
$('gate').addEventListener('click',async e=>{
  const lb=e.target.closest('[data-l]');if(lb){lang=lb.dataset.l;store.set('ui',lang);if(!store.get('names',null))names=({uk:'ua',ru:'ru',en:'orig'})[lang];renderChrome();gate(gs,gx);return}
  const id=e.target.id;
  if(id==='g-in'){try{await signIn();start()}catch(err){toast(t().authFail,3000)}}
  if(id==='g-copy'){imp=null;gate('loading');try{await copyMain();start()}catch(err){gate('error',err.message)}}
  if(id==='g-empty'){imp=null;gate('loading');try{await doImport();start()}catch(err){gate('error',err.message)}}
  if(id==='g-go'){gate('loading');try{await doImport();start()}catch(err){gate('error',err.message)}}
  if(id==='g-back'){imp=null;gate('nosheet')}
  if(id==='g-retry')start();
  if(id==='g-out')signOut();
});
$('gate').addEventListener('change',async e=>{if(e.target.id!=='g-file'||!e.target.files[0])return;
  try{imp=await readFile(e.target.files[0]);gate('preview')}catch(err){console.error(err);toast(t().badFile,4000)}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&sid&&rows.length&&Date.now()-loadedAt>60000&&!editing.size)refresh()});

$('gear').onclick=()=>{location.hash='prefs'};
$('pback').onclick=goList;
$('sbody').addEventListener('change',e=>{
  if(e.target.id==='s-ui'){lang=e.target.value;store.set('ui',lang)}
  if(e.target.id==='s-nl'){names=e.target.value;store.set('names',names)}
  if(e.target.id==='s-sz'){gsize=e.target.value;store.set('size',gsize);applyLayout()}
  if(e.target.id==='s-wd'){wide=e.target.value==='w';store.set('wide',wide);applyLayout()}
  if(e.target.id==='s-pp'){perPage=+e.target.value;store.set('per',perPage);pgN=1}
  renderChrome();renderTabs();drawPrefs();savePrefs();toast(t().prefSaved);
});
$('sbody').addEventListener('click',async e=>{
  if(e.target.id==='s-out')signOut();
  if(e.target.id==='s-reload'){await refresh();toast(t().reloaded)}
});
$('tabs').onclick=e=>{const b=e.target.closest('.tab');if(!b)return;tab=b.dataset.v;store.set('tab',tab);pgN=1;renderTabs();render()};
$('pager').onclick=e=>{const b=e.target.closest('[data-pg]');if(!b||b.disabled)return;pgN=+b.dataset.pg;render();scrollTo(0,0)};
$('grid').onclick=e=>{if(e.target.closest('#addc')){openAdd();return}const c=e.target.closest('.c');if(c)openCard(c.dataset.k)};
/* phone: swipe the list left or right to turn its pages */
{let sx=0,sy=0,on=false;
  $('grid').addEventListener('touchstart',e=>{const t=e.touches[0];on=e.touches.length===1;sx=t.clientX;sy=t.clientY},{passive:true});
  $('grid').addEventListener('touchend',e=>{if(!on)return;on=false;const t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;
    if(Math.abs(dx)<70||Math.abs(dx)<Math.abs(dy)*2)return;
    const b=$('pager').querySelector(`[data-pg="${pgN+(dx<0?1:-1)}"]`);if(!b||b.disabled)return;
    pgN=+b.dataset.pg;render();scrollTo(0,0)},{passive:true});}
$('q').addEventListener('input',()=>{pgN=1;render()});
$('cats').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;catF=b.dataset.c;store.set('catf',catF);pgN=1;renderTabs();render()};
$('sort').addEventListener('input',()=>{store.set('sort',$('sort').value);savePrefs();pgN=1;render()});
$('pbody').addEventListener('click',e=>{
  const norm=(k,v)=>k==='rating'?(+v||''):v;
  const setP=(id,k,v)=>{const row=rows.find(x=>x.id==id),d={...(pend[id]||{})};if(norm(k,row[k])===norm(k,v))delete d[k];else d[k]=norm(k,v);if(Object.keys(d).length)pend[id]=d;else delete pend[id];drawPage()};
  const r=e.target.closest('[data-r]');if(r){const id=r.dataset.r,row=rows.find(x=>x.id==id),n=+r.dataset.n,eff=pend[id]&&'rating' in pend[id]?pend[id].rating:(+row.rating||'');setP(id,'rating',n);return}
  const rc=e.target.closest('[data-rc]');if(rc){setP(rc.dataset.rc,'rating','');return}
  const s=e.target.closest('[data-st]');if(s){setP(s.dataset.st,'status',s.dataset.v);return}
  const ed=e.target.closest('[data-ed]');if(ed){editing.add(+ed.dataset.ed);drawPage();return}
  const sv=e.target.closest('[data-save]');if(sv){const id=sv.dataset.save,d=pend[id];if(!d)return;delete pend[id];editing.delete(+id);change(id,d);return}
  const cc=e.target.closest('[data-cancel]');if(cc){delete pend[cc.dataset.cancel];editing.delete(+cc.dataset.cancel);delArm=null;drawPage();return}
  const dl=e.target.closest('[data-del]');if(dl){const id=+dl.dataset.del;if(delArm!==id){delArm=id;drawPage();return}delArm=null;removeRow(id);return}
  const o=e.target.closest('[data-ok]');if(o)change(o.dataset.ok,{note:''});
  const fd=e.target.closest('[data-find]');if(fd){openAdd(null,+fd.dataset.find);return}
  if(e.target.closest('[data-ned]')){nameEd=true;drawPage();setTimeout(()=>$('n-ua')?.focus(),30);return}
  if(e.target.closest('[data-ncancel]')){nameEd=false;drawPage();return}
  if(e.target.closest('[data-nsave]')){const nm={ua:$('n-ua').value.trim(),ru:$('n-ru').value.trim(),orig:$('n-orig').value.trim()};if(!nm.ua&&!nm.ru&&!nm.orig){toast(t().manualHint,3000);return}
    const g=cur,id=selId;nameEd=false;fixTitle(g,nm).then(()=>{cur=groups.find(x=>x.rows.some(r=>r.id==id))||null;if(cur&&location.hash==='#t-'+id)drawPage()});return}
  const at=e.target.closest('[data-addto]');if(at){openAdd(at.dataset.addto);return}
  if(e.target.closest('[data-pp]')){const r=rows.find(x=>x.id==selId),id=selId;pp={loading:true};drawPage();posterChoices(r).then(list=>{if(selId===id&&pp){pp={list};drawPage()}});return}
  if(e.target.closest('[data-ppx]')){pp=null;drawPage();return}
  const pu=e.target.closest('[data-ppu]')||(e.target.closest('[data-ppurl]')&&/^https:\/\//.test($('pp-url').value.trim())&&{dataset:{ppu:$('pp-url').value.trim()}});
  if(pu){const id=selId;pp=null;writeRows([{id,patch:{img:pu.dataset.ppu.replace(/#pick$/,'')+'#pick'}}],true).then(()=>{cur=groups.find(x=>x.rows.some(r=>r.id==id))||null;if(cur&&selId===id)drawPage()});return}
  const sl=e.target.closest('[data-sel]');if(sl){selId=+sl.dataset.sel;pend={};editing=new Set();nameEd=false;pp=null;history.replaceState(null,'','#t-'+selId);drawPage()}
});
/* a note is typed freely: kept as a pending change without redrawing the page */
$('pbody').addEventListener('input',e=>{const n=e.target.closest('[data-en]');if(!n)return;const id=+n.dataset.en,row=rows.find(x=>x.id==id),v=n.value.trim();
  const d={...(pend[id]||{})};if(String(row.note??'')===v)delete d.note;else d.note=v;if(Object.keys(d).length)pend[id]=d;else delete pend[id];
  const b=n.closest('.s').querySelector('[data-save]');if(b)b.disabled=!pend[id];});
$('pbody').addEventListener('change',e=>{
  const f=e.target.closest('[data-ef]');if(!f)return;const id=+f.dataset.id,k=f.dataset.ef,row=rows.find(x=>x.id==id);let v=f.value.trim();
  if(k==='season'||k==='part'){if(v!==''&&!/^\d+$/.test(v)){toast(t().badSeason,3000);return}v=v===''?'':+v}
  if(k==='fr'){if(!v)return;if(v===t().mvSoloOpt)v=SOLO(row);else{const g=groups.find(x=>x!==cur&&nameOf(x.head)===v);if(!g){toast(t().mvNone,3000);return}v=g.k}}
  const d={...(pend[id]||{})};if(String(row[k]??'')===String(v))delete d[k];else d[k]=v;if(Object.keys(d).length)pend[id]=d;else delete pend[id];drawPage();
});
$('back').onclick=goList;
addEventListener('hashchange',route);
renderChrome();
if(tokOk())start();else gate('signin');
