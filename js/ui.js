// MyWatchlist: list, title page, settings page
'use strict';
/* release date as a number for sorting: text YYYY-MM-DD or a Sheets serial number */
const relKey=v=>{if(v===''||v==null)return 0;if(typeof v==='number'||/^\d{4,5}$/.test(v))return Math.round((+v-25569)*864e5);const m=/^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(v);return m?Date.UTC(+m[1],+m[2]-1,+(m[3]||1)):0};
function build(){
  const m=new Map();
  rows.forEach(r=>{const k=r.fr||r.ext||r.orig||r.ua||r.ru;if(!m.has(k))m.set(k,{k,rows:[]});m.get(k).rows.push(r)});
  groups=[...m.values()];
  const meta=store.get('meta',{});
  groups.forEach(g=>{
    /* chronological: by release date (the sheet's «Дата выхода», else the cached one), then season, then the order they were added */
    const dk=r=>relKey(r.date)||(meta[shikiId(r)]&&meta[shikiId(r)].d*1000)||0;
    g.rows.sort((a,b)=>{const x=dk(a),y=dk(b);if(x&&y&&x!==y)return x-y;if(x&&!y)return -1;if(y&&!x)return 1;return (a.season&&b.season&&a.fmt===b.fmt?a.season-b.season:0)||a.id-b.id});
    const fc={},fn={};g.rows.forEach(r=>{if(!r.season)fc[r.fmt]=(fc[r.fmt]||0)+1});g.rows.forEach(r=>{if(!r.season&&fc[r.fmt]>1)r._n=fn[r.fmt]=(fn[r.fmt]||0)+1;else delete r._n});
    g.head=g.rows[0];
  });
}
const shikiId=r=>{const m=/^shiki:(\d+)$/.exec(r.ext||'');return m?+m[1]:0};
/* own name, date and episodes of one entry, cached on this device */
const metaQ=new Set();
async function loadMeta(list){
  const meta=store.get('meta',{});let got=0;
  for(const id of list){
    if(metaQ.has(id)||(meta[id]&&meta[id].e!==undefined&&meta[id].u!==undefined))continue;metaQ.add(id);
    try{const a=await jget(`${SHIKI}/api/animes/${id}`);const d=Date.parse(a.aired_on||'')/1000||meta[id]?.d||0;
      const m=store.get('meta',{});m[id]={n:a.russian||a.name,d,k:a.kind,y:(a.aired_on||'').slice(0,4)||meta[id]?.y||'',e:a.episodes||0,ea:a.episodes_aired||0,s:a.status,u:a.url||''};store.set('meta',m);got++}
    catch(e){metaQ.delete(id);break}
    await new Promise(r=>setTimeout(r,400));
  }
  return got;
}
/* TMDB keeps a poster, name and episode count for every season of a series */
/* a season with no ID of its own uses the series ID of its title */
const tvExt=r=>r.ext||((r.fr&&rows.find(x=>x!==r&&(x.fr===r.fr||x.ext===r.fr)&&/^tmdb:tv:/.test(x.ext)))||{}).ext||'';
const tvKey=r=>{const m=/^tmdb:tv:(\d+)$/.exec(tvExt(r));return m&&r.season?`tv:${m[1]}:${r.season}`:''};
const mkey=r=>shikiId(r)||tvKey(r);
async function loadTv(list){
  let got=0;
  for(const r of list){const k=tvKey(r);if(metaQ.has(k))continue;metaQ.add(k);
    try{const [,id,n]=k.split(':');const a=await jget(`${PROXY}/tmdb/tv/${id}/season/${n}?language=${tmdbLang()}`);
      const m=store.get('meta',{});m[k]={n:a.name||'',y:(a.air_date||'').slice(0,4),e:(a.episodes||[]).length,d:Date.parse(a.air_date||'')/1000||0,p:a.poster_path?'https://image.tmdb.org/t/p/w342'+a.poster_path:''};store.set('meta',m);got++}
    catch(e){}
  }
  return got;
}
/* where the entry's information comes from: a link back to the source (Shikimori and TMDB ask for it) */
const srcLink=r=>{const e=tvExt(r);let m;
  const nm=enc(String(r.orig||'').split(' / ')[0]||r.ru||r.ua||'');
  /* Shikimori pages need a slug (/animes/z5-…): it comes with the title's data; until then, a search for the name */
  if((m=/^shiki:(\d+)$/.exec(e))){const u=(store.get('meta',{})[m[1]]||{}).u;return ['Shikimori',u?SHIKI+u:`${SHIKI}/animes?search=${nm}`]}
  if((m=/^mal:(\d+)$/.exec(e))){const u=(store.get('meta',{})['h'+m[1]]||{}).u;return ['Hikka',u?`https://hikka.io/anime/${u}`:`https://hikka.io/anime?search=${nm}`]}
  if((m=/^tmdb:(movie|tv):(\d+)$/.exec(e)))return ['TMDB',`https://www.themoviedb.org/${m[1]}/${m[2]}`];
  return null};
/* release date as text in the interface language; the sheet may hold a text date or a Sheets serial number */
const relDate=v=>{if(v===''||v==null)return '';let d;if(typeof v==='number'||/^\d{4,5}$/.test(v))d=new Date(Math.round((+v-25569)*864e5));else{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(v);if(!m)return String(v);d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]))}
  return isNaN(d)?'':d.toLocaleDateString(({uk:'uk-UA',ru:'ru-RU',en:'en-GB'})[lang],{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})};
const yearOf=v=>{if(!v)return '';if(/^\d{4}-/.test(v))return String(v).slice(0,4);if(/^\d{4,5}$/.test(v))return String(new Date(Math.round((+v-25569)*864e5)).getUTCFullYear());return ''};
const shortName=(n,base)=>{n=String(n||'').trim();base=String(base||'').trim();if(base&&n.toLowerCase().startsWith(base.toLowerCase())){const s=n.slice(base.length).replace(/^[\s:.,\-–—!]+/,'').trim();if(s)return s}return n};
/* newer Shikimori titles keep posters under /uploads/… instead of the usual address: look the real one up once and save it in «Постер» */
const pmQ=new Set(),pmDone=new Set();let pmT=null;
document.addEventListener('error',e=>{const im=e.target;if(im.tagName!=='IMG'||!im.dataset.pm)return;const id=+im.dataset.pm;im.remove();
  const r=rows.find(x=>x.id==id);if(r&&shikiId(r)&&!pmDone.has(id)){pmQ.add(id);clearTimeout(pmT);pmT=setTimeout(posterFix,300)}},true);
const wait=ms=>new Promise(res=>setTimeout(res,ms));
async function posterOne(r){
  const sid0=shikiId(r);
  for(let i=0;i<3;i++){
    try{const a=await jget(`${SHIKI}/api/animes/${sid0}`);const u=a.image&&(a.image.original||a.image.preview);return u&&!/missing/.test(u)?SHIKI+u.replace(/\?.*$/,''):''}
    catch(e){if(e.message==='404')break;await wait(2500)} // 429: Shikimori asks to slow down
  }
  /* removed from Shikimori: Hikka has the same title under the same (MyAnimeList) number */
  if(!PROXY)return null;
  try{const h=await jget(`${PROXY}/hikka/search?q=${enc(r.orig||r.ua||r.ru)}`);const m=(h.list||[]).find(a=>a.mal_id===sid0);return m&&m.image||''}catch(e){return null}
}
async function posterFix(){
  const list=[...pmQ];pmQ.clear();const found=[];
  for(const id of list){pmDone.add(id);const r=rows.find(x=>x.id==id);if(!r)continue;
    const url=await posterOne(r);if(url===null){pmDone.delete(id);continue}
    if(url)rows.filter(x=>x.ext===r.ext).forEach(x=>{if(!found.some(f=>f.id==x.id))found.push({id:x.id,url})});
    await wait(400)}
  savePosters(found);
}
async function savePosters(found){
  if(!found.length)return;
  try{await loadAll();if(!('img' in cols))await addColumn('img');
    const data=found.map(f=>{const r=rows.find(x=>x.id==f.id);return r&&{range:`'Список'!${colL(cols.img)}${r._row}`,values:[[f.url]]}}).filter(Boolean);
    await api(`${SH}/${sid}/values:batchUpdate`,{method:'POST',body:JSON.stringify({valueInputOption:'RAW',data})});
    await loadAll();if(cur){cur=groups.find(g=>g.k===cur.k)||null;if(cur&&!editing.size&&!nameEd)drawPage()}else if(!['pg','st','ad','lk'].some(c=>document.body.classList.contains(c)))render()}
  catch(e){console.error(e)}
}
function gStatus(g){const s=g.rows.map(r=>r.status);return STATUSES.find(x=>x!=='Просмотрено'&&s.includes(x)&&x==='Смотрю')||(s.every(x=>x==='Просмотрено')?'Просмотрено':s.find(x=>x!=='Просмотрено')||s[0])}
function gRating(g){const v=g.rows.map(r=>+r.rating).filter(Boolean);return v.length?Math.round(v.reduce((a,b)=>a+b)/v.length*10)/10:0}
function gChanged(g){return Math.max(...g.rows.map(r=>r.t||0))}

function renderChrome(){
  document.documentElement.lang=lang==='uk'?'uk':lang;
  $('t-title').innerHTML=t().title+(IS_DEV?' <span class="devb">DEV</span>':'');$('reauth-t').textContent=t().reauth;$('reauth-b').textContent=t().cont;$('q').placeholder=t().search;
  $('t-demo').textContent=t().demo;
  const sv=$('sort').value||store.get('sort','recent');
  $('sort').innerHTML=Object.entries(t().sort).map(([k,l])=>`<option value="${k}">${l}</option>`).join('');$('sort').value=sv;dd($('sort'));
}
/* category row: Всё · Аниме · Фильмы · Сериалы · Мультфильмы (empty ones hidden) */
function renderCats(){const L=t(),n=c=>groups.filter(g=>!c||g.head.cat===c).length;
  const cs=['',...Object.keys(L.cat)].filter(c=>!c||n(c)||c===catF);
  $('cats').innerHTML=cs.map(c=>`<button class="${c===catF?'on':''}" data-c="${esc(c)}">${esc(c?L.cat[c]:L.catAll)}<span>${n(c)}</span></button>`).join('')}
function renderTabs(){renderCats();
  const inCat=groups.filter(g=>!catF||g.head.cat===catF);
  const cnt=s=>inCat.filter(g=>s==='all'?true:s==='check'?g.rows.some(isCheck):g.rows.some(r=>r.status===s)).length;
  $('tabs').innerHTML=[['all',t().all],...STATUSES.map(s=>[s,t().st[s]]),['check',t().check]].map(([k,l])=>
    `<button class="tab ${k==='check'?'warn':''} ${k===tab?'on':''}" data-v="${k}">${esc(l)}<span>${cnt(k)}</span></button>`).join('');
}
function render(){
  const q=$('q').value.trim().toLowerCase(),cat=catF,sort=$('sort').value;
  let list=groups.filter(g=>
    (tab==='all'||(tab==='check'?g.rows.some(isCheck):g.rows.some(r=>r.status===tab)))&&
    (!cat||g.head.cat===cat)&&
    (!q||g.rows.some(r=>[r.ua,r.ru,r.orig].some(x=>String(x).toLowerCase().includes(q)))));
  const gAdded=g=>Math.max(...g.rows.map(r=>+r.id||0));
  const cmp={recent:(a,b)=>gAdded(b)-gAdded(a),changed:(a,b)=>gChanged(b)-gChanged(a)||gAdded(b)-gAdded(a),rating:(a,b)=>gRating(b)-gRating(a),
    title:(a,b)=>nameOf(a.head).localeCompare(nameOf(b.head),lang)}[sort];
  list.sort(cmp);
  /* round the page to whole rows, so only the last page can end with a short row */
  gridCols=Math.max(1,getComputedStyle($('grid')).gridTemplateColumns.split(' ').filter(Boolean).length);
  const per=perPage?Math.ceil(perPage/gridCols)*gridCols:0;
  /* the first page starts with the «+ Добавить» tile, so it holds one title less */
  const pages=per?Math.max(1,Math.ceil((list.length+1)/per)):1;if(pgN>pages)pgN=pages;if(pgN<1)pgN=1;
  drawPager(pages);if(per)list=pgN===1?list.slice(0,per-1):list.slice((pgN-1)*per-1,pgN*per-1);
  const addTile=pgN===1?`<button class="c addc" id="addc"><div class="ph"><b>+</b><span>${esc(t().addBtn)}</span></div></button>`:'';
  $('grid').innerHTML=addTile+list.map(g=>{
    const h=g.head,st=gStatus(g),L=t(),n=g.rows.length,done=g.rows.filter(r=>r.status==='Просмотрено').length;
    const meta=[L.cat[h.cat]||h.cat,n>1?L.seasons(n):(L.fmt[h.fmt]||h.fmt),yearOf(h.date)].filter(Boolean).join(' · ');
    const rs=g.rows.map(r=>+r.rating).filter(Boolean),lo=Math.min(...rs),hi=Math.max(...rs);
    const score=rs.length?`<span class="score">★ ${lo===hi?hi:lo+'–'+hi}${rs.length<n?` <small>(${rs.length}/${n})</small>`:''}</span>`:st==='В планах'?'':`<span class="score none">${L.noR}</span>`;
    const stTxt=n>1&&st!=='Просмотрено'&&done?`${L.st[st]} · ${done} ${L.of} ${n}`:L.st[st]||st;
    return `<button class="c" data-k="${esc(g.k)}">
      <div class="ph"><i>${esc(nameOf(h).slice(0,1))}</i>${h.poster?`<img loading="lazy" alt="" src="${esc(h.thumb||h.poster)}" data-pm="${h.id}">`:''}
      ${rs.length?`<span class="rt">★ ${lo===hi?hi:lo+'–'+hi}</span>`:''}${g.rows.some(isCheck)?'<span class="ck"></span>':''}</div>
      ${n>1?`<div class="bar">${g.rows.map(r=>`<i style="--sc:${SC[r.status]||'#999'}"></i>`).join('')}</div>`:''}
      <h3>${esc(nameOf(h))}</h3><p>${esc(meta)}</p><div class="info"><span class="pill" style="--sc:${SC[st]||'#999'}">${esc(stTxt)}</span>${rs.length&&rs.length<n?`<span class="score none">★ ${rs.length}/${n}</span>`:''}</div></button>`}).join('')+(list.length?'':`<div class="empty">${t().empty}</div>`);
}
/* page numbers under the grid: 1 … 4 5 [6] 7 8 … 20 */
let gridCols=0;
addEventListener('resize',()=>{clearTimeout(drawPager.t);drawPager.t=setTimeout(()=>{if(!perPage||document.body.classList.contains('pg'))return;const c=getComputedStyle($('grid')).gridTemplateColumns.split(' ').filter(Boolean).length;if(c&&c!==gridCols)render()},200)});
function drawPager(n){const L=t(),el=$('pager');if(n<2){el.innerHTML='';return}
  const set=new Set([1,n]);const rad=innerWidth<520?1:2;for(let i=pgN-rad;i<=pgN+rad;i++)if(i>0&&i<=n)set.add(i);const ps=[...set].sort((a,b)=>a-b);let h='',prev=0;
  ps.forEach(p=>{if(p-prev>1)h+='<span class="gap">…</span>';h+=`<button data-pg="${p}" class="${p===pgN?'on':''}">${p}</button>`;prev=p});
  el.innerHTML=`<button data-pg="${pgN-1}" ${pgN===1?'disabled':''} aria-label="${L.pPrev}">‹</button>${h}<button data-pg="${pgN+1}" ${pgN===n?'disabled':''} aria-label="${L.pNext}">›</button>`}
let selId=null,delArm=null,nameEd=false,pp=null;
/* a key that puts an entry into a title of its own */
const SOLO=r=>r.ext&&!groups.some(g=>g.k===r.ext&&g.rows.some(x=>x!==r))?'':'solo:'+r.id;
/* Hikka pages need a slug too: look it up once by name and keep it with the title's data */
const hkQ=new Set();
async function hikkaSlug(r){const id=+(/^mal:(\d+)$/.exec(r.ext||'')||[])[1];if(!id||!PROXY||hkQ.has(id))return false;
  const meta=store.get('meta',{});if(meta['h'+id])return false;hkQ.add(id);
  try{const h=await jget(`${PROXY}/hikka/search?q=${enc(String(r.orig||'').split(' / ')[0]||r.ua||r.ru)}`);const a=(h.list||[]).find(x=>x.mal_id===id);
    const m=store.get('meta',{});m['h'+id]={u:a&&a.slug||''};store.set('meta',m);return !!(a&&a.slug)}catch(e){hkQ.delete(id);return false}}
/* poster choices for one entry: Shikimori, Hikka, TMDB */
async function posterChoices(r){
  const out=[],add=u=>{if(u&&!out.includes(u))out.push(u)};add((r.poster||r.img||'').replace(/#pick$/,'').replace('/system/animes/preview/','/system/animes/original/'));
  const sid0=shikiId(r),mal=sid0||+((/^mal:(\d+)$/.exec(r.ext)||[])[1]||0),tm=/^tmdb:(movie|tv):(\d+)$/.exec(tvExt(r));
  if(sid0){if(SHP[sid0])add(SHP[sid0].o);add(`${SHIKI}/system/animes/original/${sid0}.jpg`);try{const a=await jget(`${SHIKI}/api/animes/${sid0}`);if(a.image&&a.image.original)add(SHIKI+a.image.original.replace(/\?.*$/,''))}catch(e){}}
  if(mal&&PROXY){try{const h=await jget(`${PROXY}/hikka/search?q=${enc(String(r.orig||'').split(' / ')[0]||r.ua)}`);const m=(h.list||[]).find(a=>a.mal_id===mal);if(m)add(m.image)}catch(e){}}
  if(tm&&PROXY){try{if(tm[1]==='tv'&&r.season){const s=await jget(`${PROXY}/tmdb/tv/${tm[2]}/season/${r.season}?language=en-US`);if(s.poster_path)add('https://image.tmdb.org/t/p/w500'+s.poster_path)}
    const a=await jget(`${PROXY}/tmdb/${tm[1]}/${tm[2]}?language=${tmdbLang()}`);if(a.poster_path)add('https://image.tmdb.org/t/p/w500'+a.poster_path)}catch(e){}}
  return out;
}
const pickRow=g=>(g.rows.find(r=>r.status==='Смотрю')||g.rows.find(r=>r.status!=='Просмотрено'&&r.status!=='В планах')||g.rows[0]);
function openCard(k){const g=groups.find(g=>g.k===k);if(g)location.hash='t-'+pickRow(g).id}
let listY=0;
function goList(){location.hash='list';if(location.hash!=='#list')route();else setTimeout(()=>{if(document.body.classList.contains('pg')||document.body.classList.contains('st'))route()},50)}
function route(){
  const m=location.hash.match(/^#t-(\d+)$/);cur=m&&groups.find(g=>g.rows.some(r=>r.id==m[1]));selId=cur?+m[1]:null;pend={};editing=new Set();nameEd=false;pp=null;
  const st=location.hash==='#prefs',ad=location.hash==='#add',lkp=location.hash==='#link';const was=['pg','st','ad','lk'].some(c=>document.body.classList.contains(c));if(!was&&(cur||st||ad||lkp))listY=scrollY;
  document.body.classList.toggle('pg',!!cur);document.body.classList.toggle('st',st);document.body.classList.toggle('ad',ad);document.body.classList.toggle('lk',lkp);
  if(cur){drawPage();scrollTo(0,0)}else if(st){drawPrefs();scrollTo(0,0)}else if(ad){drawAdd();scrollTo(0,0)}else if(lkp){if(['done','error'].includes(lk.state))lk={state:'intro'};drawLink();scrollTo(0,0)}else{render();if(was)scrollTo(0,listY)}
}
function drawPrefs(){
  const L=t();$('pback').innerHTML=BK+esc(L.back);
  $('sbody').innerHTML=`<div class="set"><h2>${L.settings}</h2>
    <div class="fld"><label for="s-ui">${L.uiLang}</label><select id="s-ui">${[['uk','Українська'],['ru','Русский'],['en','English']].map(([k,l])=>`<option value="${k}" ${k===lang?'selected':''}>${l}</option>`).join('')}</select></div>
    <div class="fld"><label for="s-nl">${L.namesLang}</label><select id="s-nl">${[['ua','Українська'],['ru','Русский'],['orig','Original (romaji)']].map(([k,l])=>`<option value="${k}" ${k===names?'selected':''}>${l}</option>`).join('')}</select><p>${L.namesHint}</p></div>
    <h3>${L.devH}</h3><p class="small">${L.devHint(DEV)}</p>
    <div class="fld"><label for="s-sz">${L.gridSize}</label><select id="s-sz">${['s','m','l'].map(k=>`<option value="${k}" ${k===gsize?'selected':''}>${L.sizes[k]}</option>`).join('')}</select></div>
    <div class="fld"><label for="s-wd">${L.pageW}</label><select id="s-wd">${['c','w'].map(k=>`<option value="${k}" ${k===(wide?'w':'c')?'selected':''}>${L.widths[k]}</option>`).join('')}</select></div>
    <div class="fld"><label for="s-pp">${L.perPage}</label><select id="s-pp">${[12,24,48,96,0].map(k=>`<option value="${k}" ${k===perPage?'selected':''}>${k||L.perAll}</option>`).join('')}</select></div>
    <div class="later"><h3>${L.acc}</h3>${me?`<p>${L.signedAs} <b>${esc(me.emailAddress||me.displayName||'')}</b></p>`:''}
    <div class="acts"><a class="btn" href="https://docs.google.com/spreadsheets/d/${esc(sid||'')}" target="_blank" rel="noopener">${L.openSheet} ↗</a><button class="btn" id="s-reload">${L.reload}</button><button class="btn" id="s-out">${L.signout}</button></div>
    <h3>${L.lkTitle}</h3><p>${L.lkPref}</p><div class="acts"><a class="btn" href="#link">${L.lkOpen}</a></div>
    <h3>${L.imp}</h3><p>${L.impHint}</p>
    <h3>${L.srcH}</h3><p>${L.srcT} <a href="https://shikimori.one" target="_blank" rel="noopener">Shikimori</a>, <a href="https://hikka.io" target="_blank" rel="noopener">Hikka</a>, <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>.</p><p class="tmdb"><a href="https://www.themoviedb.org" target="_blank" rel="noopener"><img src="img/tmdb.svg" alt="TMDB" width="96" height="12"></a> This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
    <h3>${L.verH}</h3><p class="ver">${L.verT} <b>${esc(APP_VERSION)}</b>${IS_DEV?` <span class="devb">${L.devBuild}</span>`:''} · <a href="https://github.com/EvgeniyBoom/MyWatchlist/blob/main/CHANGELOG.md" target="_blank" rel="noopener">${L.whatsNew} ↗</a></p><p><a href="privacy.html">${L.privacy}</a> · <a href="terms.html">${L.terms}</a></p></div></div>`;
  dd($('s-ui'));dd($('s-sz'));dd($('s-wd'));dd($('s-nl'));dd($('s-pp'));
}
function drawPage(){
  const g=cur,h=g.head,L=t(),n=g.rows.length,st=gStatus(g);
  const meta=store.get('meta',{}),hm=meta[shikiId(h)];
  const lab=r=>{if(r.season)return `${L.season} ${r.season}${r.part?', '+L.part+' '+r.part:''}`;const m=meta[shikiId(r)],sn=m&&shortName(m.n,hm?hm.n:h.ru);
    return sn&&shikiId(r)!==shikiId(h)?sn:(L.fmt[r.fmt]||r.fmt||'—')+(r._n?' '+r._n:'')};
  const rs=g.rows.map(r=>+r.rating).filter(Boolean),avg=rs.length?Math.round(rs.reduce((a,b)=>a+b)/rs.length*10)/10:0;
  const sel=g.rows.find(r=>r.id==selId)||g.rows[0],tr=tracks.filter(x=>x.tid==sel.id);
  const q=x=>encodeURIComponent([x.artist,x.title].filter(Boolean).join(' '));
  $('back').innerHTML=BK+esc(L.back);
  const blk=(r,solo)=>{const pd=pend[r.id]||{},ps=pd.status,pr=pd.rating;
      const chg=[ps!==undefined?L.st[ps]:'',pr!==undefined?(pr?'★ '+pr:L.noneR):'','note' in pd?L.note.toLowerCase():'',
        'season' in pd||'part' in pd?`${L.season} ${pd.season??r.season}${(pd.part??r.part)?', '+L.part+' '+(pd.part??r.part):''}`:'','fmt' in pd?L.fmt[pd.fmt]||pd.fmt:'',
        'fr' in pd?(pd.fr===SOLO(r)?L.mvSolo:L.mvTo+' «'+nameOf((groups.find(x=>x.k===pd.fr)||{}).head||{})+'»'):''].filter(Boolean).join(', ');
      const ed=editing.has(r.id);
      return `<div class="s ${solo?'solo':''} ${ed?'ed':''}">
      <div class="h"><b>${solo?'':esc(lab(r))}</b>${ed?'':`<button class="edit" data-ed="${r.id}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>${L.edit}</button>`}</div>
      ${ed?`<div class="lab">${L.stl}</div><div class="sts">${STATUSES.map(s=>`<button data-st="${r.id}" data-v="${s}" style="--sc:${SC[s]}" class="${(ps??r.status)===s?'on':''}">${L.st[s]}</button>`).join('')}</div>
      <div class="lab">${L.rtl}</div><div class="rate">${[1,2,3,4,5,6,7,8,9,10].map(n=>`<button data-r="${r.id}" data-n="${n}" class="${(pr!==undefined?pr:+r.rating)===n?'on':''}">${n}</button>`).join('')}<button data-rc="${r.id}" aria-label="clear">✕</button></div>
      ${isCheck(r)?'':`<div class="lab">${L.note}</div><textarea class="nt" data-en="${r.id}" rows="2" maxlength="500" placeholder="${esc(L.notePh)}">${esc(pd.note??r.note)}</textarea>`}
      <details class="mv" ${['season','part','fmt','fr'].some(k=>k in pd)?'open':''}><summary>${L.mvH}</summary><div class="frow">
        <div class="fld"><label>${L.season}</label><input data-ef="season" data-id="${r.id}" inputmode="numeric" value="${esc(pd.season??r.season)}"></div>
        <div class="fld"><label>${L.partL}</label><input data-ef="part" data-id="${r.id}" inputmode="numeric" value="${esc(pd.part??r.part)}"></div>
        <div class="fld"><label>${L.fmtL}</label><select data-ef="fmt" data-id="${r.id}">${FORMATS.concat(FORMATS.includes(r.fmt)||!r.fmt?[]:[r.fmt]).map(f=>`<option value="${f}" ${f===(pd.fmt??r.fmt)?'selected':''}>${L.fmt[f]||f}</option>`).join('')}</select></div></div>
        <div class="fld"><label>${L.mvTitle}</label><input data-ef="fr" data-id="${r.id}" list="mv-list" placeholder="${esc(nameOf(cur.head))}" autocomplete="off">
        <datalist id="mv-list"><option value="${esc(L.mvSoloOpt)}">${groups.filter(x=>x!==cur).map(x=>`<option value="${esc(nameOf(x.head))}">`).join('')}</datalist><p>${L.mvHint}</p></div></details>
      <div class="cfm"><span>${chg?`${L.willBe}: <b>${esc(chg)}</b>`:L.noChg}</span><button class="btn p" data-save="${r.id}" ${chg?'':'disabled'}>${L.save}</button><button class="btn" data-cancel="${r.id}">${L.cancel}</button><button class="btn del ${delArm==r.id?'arm':''}" data-del="${r.id}">${delArm==r.id?L.delSure:L.del}</button></div>`
      :`<div class="view"><span class="stbig" style="--sc:${SC[r.status]||'#999'}">${esc(L.st[r.status]||r.status)}</span>
        <div class="rv">${r.rating?`<b>${r.rating}<small> / 10</small></b><span class="meter">${[1,2,3,4,5,6,7,8,9,10].map(n=>`<i class="${n<=r.rating?'f':''}"></i>`).join('')}</span>`:`<span class="none">${r.status==='В планах'?'':L.noR}</span>`}</div></div>`}
      ${r.note&&!isCheck(r)&&!ed?`<div class="memo"><span>${L.note}</span><p>${esc(r.note)}</p></div>`:''}</div>`};
  const sm=meta[mkey(sel)],own=sm?[n>1?sm.n:'',n>1?sm.y:'',sm.e?`${sm.ea&&sm.ea<sm.e?sm.ea+'/':''}${sm.e} ${L.eps}`:(sm.ea?sm.ea+' '+L.eps:'')].filter(Boolean).join(' · '):'';
  const big=sel.thumb?sel.poster:bigPoster(sel.img||(sm&&sm.p)||sel.poster||h.poster||''); // thumb: a current Shikimori poster was found
  $('pbody').innerHTML=`${big?`<div class="bdw"><div class="bd" style="background-image:url('${esc(big)}')"></div></div>`:''}<div class="hero"><div class="ph hp"><i>${esc(nameOf(h).slice(0,1))}</i>${big?`<img alt="" src="${esc(big)}" data-pm="${sel.poster?sel.id:h.id}">`:''}</div>
    <div class="hi"><h2>${esc(nameOf(h))}</h2>${nameEd?`<div class="nedit">${[['ua',L.lua],['ru',L.lru],['orig',L.lor]].map(([k,l])=>`<div class="fld"><label for="n-${k}">${l}</label><input id="n-${k}" value="${esc(h[k])}"></div>`).join('')}
      <div class="cfm"><span>${n>1?L.namesAll:L.fixHint2}</span><button class="btn p" data-nsave="1">${L.save}</button><button class="btn" data-ncancel="1">${L.cancel}</button></div></div>`
      :`<ul class="names">
      ${[['ua',L.lua],['ru',L.lru],['orig',L.lor]].map(([k,l])=>`<li>${l}: <b>${esc(h[k]||'—')}</b></li>`).join('')}<li><button class="lnk ned" data-ned="1"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>${L.editNames}</button> <button class="lnk ned" data-find="${sel.id}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>${L.findDb}</button> <button class="lnk ned" data-pp="1"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/></svg>${L.ppBtn}</button>${(s=>s?` <a class="lnk ned srcl" href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[0])} ↗</a>`:'')(srcLink(sel))}</li></ul>
      ${pp?`<div class="ppk">${pp.loading?`<p class="note">${L.searching}</p>`:`<p class="note">${L.ppHint}</p><div class="ppl">${pp.list.map(u=>`<button data-ppu="${esc(u)}" class="${u===(sel.img||sel.poster)?'on':''}"><img alt="" src="${esc(u)}" loading="lazy" onerror="this.parentNode.remove()"></button>`).join('')}</div>
        <div class="ppo"><input id="pp-url" placeholder="${esc(L.ppUrl)}"><button class="btn" data-ppurl="1">${L.save}</button><button class="btn" data-ppx="1">${L.cancel}</button></div>`}</div>`:''}`}
      <p class="note" style="margin:0 0 10px">${esc([L.cat[sel.cat||h.cat]||sel.cat||h.cat,L.fmt[sel.fmt]||sel.fmt,relDate(sel.date)?L.released+': '+relDate(sel.date):''].filter(Boolean).join(' · '))}</p>
      ${(sel.genres||h.genres)?`<div class="gnr">${String(sel.genres||h.genres).split(',').map(x=>x.trim()).filter(Boolean).map(x=>`<span>${esc(genreName(x))}</span>`).join('')}</div>`:''}
      ${own?`<p class="own"><b>${esc(own)}</b></p>`:''}
      ${n>1?`<div class="sl" role="tablist">${g.rows.map(r=>`<button role="tab" aria-selected="${r===sel}" class="${r===sel?'on':''}" data-sel="${r.id}" title="${esc(lab(r))}" style="--sc:${SC[r.status]||'#999'}"><span class="lb">${esc(lab(r))}</span>${isCheck(r)?'<span class="ckd"></span>':''}</button>`).join('')}<button class="addto" data-addto="${esc(g.k)}">+ ${L.addSeason}</button></div>`:`<div class="sl"><button class="addto" data-addto="${esc(g.k)}">+ ${L.addSeason}</button></div>`}
      ${blk(sel,true)}
      ${isCheck(sel)?`<div class="warnbox">${esc(sel.note)}<br><button class="btn" data-find="${sel.id}">${L.find}</button> <button class="btn" data-ned="1">${L.fixMan}</button></div>`:''}
    </div>
    <div class="ht"><h3>${L.tracks}</h3>${tr.length?tr.map(x=>`<div class="tr"><span class="ty">${esc([x.type,x.num].filter(Boolean).join(' ')||'♪')}</span>
      <span class="nm">${esc(x.title||x.artist||'')}${x.title&&x.artist?`<small>${esc(x.artist)}</small>`:''}</span>
      <a href="https://www.youtube.com/results?search_query=${q(x)}" target="_blank" rel="noopener">YouTube</a>
      <a href="https://open.spotify.com/search/${q(x)}" target="_blank" rel="noopener">Spotify</a></div>`).join(''):`<p class="note">${L.tracksNone}</p>`}
    </div></div>`;
  /* fetch own data of this title's entries once, then redraw (order, names, episodes) */
  const tvNeed=PROXY?g.rows.filter(r=>tvKey(r)&&!meta[tvKey(r)]&&!metaQ.has(tvKey(r))):[];
  if(n>1&&tvNeed.length){const sel0=selId;loadTv([...tvNeed].sort((a,b)=>(b===sel)-(a===sel))).then(got=>{if(!got)return;
    const m=store.get('meta',{}),found=g.rows.map(r=>({id:r.id,url:(m[tvKey(r)]||{}).p})).filter(f=>f.url&&rows.find(r=>r.id==f.id)?.img!==f.url);
    if(cur===g&&selId===sel0&&!editing.size&&!nameEd)drawPage();savePosters(found)})}
  if(/^mal:/.test(sel.ext||'')){const s0=selId;hikkaSlug(sel).then(ok=>{if(ok&&selId===s0&&!editing.size&&!nameEd)drawPage()})}
  /* genres and release date missing (e.g. added after the data check): fetch once and save to the sheet */
  const miss=g.rows.filter(r=>r.ext&&(!r.genres||!r.date)&&!adTried.has(r.id));
  if(miss.length&&!editing.size){const k0=g.k;autoData(miss).then(ok=>{if(ok&&cur&&cur.k===k0&&!editing.size&&!nameEd){cur=groups.find(x=>x.k===k0)||cur;drawPage()}})}
  const need=g.rows.map(shikiId).filter(i=>i&&!(meta[i]&&meta[i].e!==undefined&&meta[i].u!==undefined)&&!metaQ.has(i));
  if(need.length){const sel0=selId;loadMeta([shikiId(sel),...need.filter(i=>i!==shikiId(sel))]).then(got=>{if(got&&cur===g&&selId===sel0&&!editing.size){build();cur=groups.find(x=>x.k===g.k);if(cur)drawPage()}})}
}
let tt;function toast(s,ms){$('toast').textContent=s;$('toast').classList.add('on');clearTimeout(tt);tt=setTimeout(()=>$('toast').classList.remove('on'),ms||1600)}

