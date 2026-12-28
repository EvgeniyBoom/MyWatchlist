// MyWatchlist: Google sign-in, Drive and Sheets, xlsx import
'use strict';
/* ---------- Google: sign-in, Drive, Sheets ---------- */
const CLIENT_ID='342966418602-qcpv063h6ksjeskm39pml8iaghsc20kg.apps.googleusercontent.com';
const SCOPE='https://www.googleapis.com/auth/drive.file';
const SH='https://sheets.googleapis.com/v4/spreadsheets',DR='https://www.googleapis.com/drive/v3';
const LIST_H=['ID','Название (укр)','Название (рус)','Оригинальное название','Сезон','Часть','Формат','Категория','Статус','Оценка','Дата изменения','Заметка','ID в базе','Постер','Франшиза','Жанры','Дата выхода'];
const LIST_K=['id','ua','ru','orig','season','part','fmt','cat','status','rating','changed','note','ext','img','fr','genres','date'];
const TR_H=['ID тайтла','Тип','Номер','Исполнитель','Название','Ссылка'],TR_K=['tid','type','num','artist','title','link'];
const REF=[['Статус','Формат','Категория','Тип трека'],['Смотрю','Сериал','Аниме','OP'],['Просмотрено','Фильм','Фильмы','ED'],['В планах','OVA','Сериалы','OST'],['Отложено','ONA','Мультфильмы',''],['Брошено','Спешл','','']];
let tcols={},tok=store.get('tok',null),sid=store.get('sid',null),cols={},tc=null,authWait=null,me=null;
const enc=encodeURIComponent,colL=i=>{let s='';i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=(i-m-1)/26}return s};
const tokOk=()=>tok&&tok.exp>Date.now();

function gisReady(){return new Promise(res=>{const w=()=>window.google?.accounts?.oauth2?res():setTimeout(w,80);w()})}
async function signIn(){
  await gisReady();
  return new Promise((res,rej)=>{
    tc=tc||google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID,scope:SCOPE,callback:()=>{}});
    tc.callback=r=>{if(r.error)return rej(r);if(!google.accounts.oauth2.hasGrantedAllScopes(r,SCOPE))return rej({error:'scope'});
      tokSave(r);res()};
    tc.error_callback=e=>rej(e);
    tc.requestAccessToken({prompt:store.get('signed',0)?'':'consent',...(me&&me.emailAddress?{login_hint:me.emailAddress}:{})});
  });
}
/* Google gives a browser app a token for one hour only, with no silent refresh.
   So while the person is using the site, the token is renewed on one of their clicks shortly before it runs out:
   Google opens and closes its window by itself, and the «session expired» screen is not needed */
const RENEW_MS=10*60e3;let renewing=false;
function tokSave(r){tok={v:r.access_token,exp:Date.now()+(r.expires_in-120)*1000};store.set('tok',tok);store.set('signed',1)}
document.addEventListener('click',()=>{
  if(renewing||!tok||!store.get('signed',0)||!window.google?.accounts?.oauth2)return;
  const left=tok.exp-Date.now();if(left>RENEW_MS||left<=0)return;
  renewing=true;
  const c=google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID,scope:SCOPE,
    callback:r=>{renewing=false;if(!r.error&&google.accounts.oauth2.hasGrantedAllScopes(r,SCOPE))tokSave(r)},
    error_callback:()=>{renewing=false}});
  c.requestAccessToken({prompt:'',...(me&&me.emailAddress?{login_hint:me.emailAddress}:{})});
},true);
function needAuth(){
  if(!authWait)authWait=new Promise(res=>{const b=$('reauth');b.classList.add('on');
    $('reauth-b').onclick=()=>signIn().then(()=>{b.classList.remove('on');authWait=null;res()}).catch(()=>toast(t().authFail))});
  return authWait;
}
async function api(url,opt={},retry=1){
  if(!tokOk())await needAuth();
  const r=await fetch(url,{...opt,headers:{Authorization:'Bearer '+tok.v,'Content-Type':'application/json'}});
  if(r.status===401&&retry){tok=null;store.set('tok',null);await needAuth();return api(url,opt,0)}
  if(!r.ok){const e=new Error(r.status+' '+(await r.text()).slice(0,300));e.status=r.status;throw e}
  return r.status===204?{}:r.json();
}
/* the test build has a sheet of its own, so trying things there never touches the real list */
const SHEET_KEY=IS_DEV?'watchlist_dev':'watchlist',SHEET_NAME=IS_DEV?'Watch List (dev)':'Watch List';
async function findSheet(){
  const q=enc(`appProperties has { key='${SHEET_KEY}' and value='1' } and trashed=false`);
  const r=await api(`${DR}/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=20&fields=files(id,name)`);
  const f=r.files||[];sid=(f.find(x=>x.id===sid)||f[0]||{}).id||null;store.set('sid',sid);return sid;
}
/* settings follow the account: kept in the sheet «Настройки» (Ключ | Значение).
   ui, names, sort are shared; size, wide, per are kept per device type (.m phone, .d computer) */
const PREF_S=['ui','names','sort'],PREF_D=['size','wide','per'];let prefT=null,prefRemote={};
async function loadPrefs(){
  let r;try{r=await api(`${SH}/${sid}/values/${enc("'Настройки'!A1:B40")}?valueRenderOption=UNFORMATTED_VALUE`)}catch(e){return e.status===400?false:null}
  prefRemote={};(r.values||[]).slice(1).forEach(([k,x])=>{if(k&&x!==''&&x!=null)prefRemote[String(k)]=String(x)});
  const v={},g=k=>prefRemote[k+'.'+DEV]??prefRemote[k];[...PREF_S,...PREF_D].forEach(k=>{if(g(k)!=null)v[k]=g(k)});
  if(v.ui&&T[v.ui]){lang=v.ui;store.set('ui',lang)}
  if(['ua','ru','orig'].includes(v.names)){names=v.names;store.set('names',names)}
  if(['s','m','l'].includes(v.size)){gsize=v.size;store.set('size',gsize)}
  if(v.wide){wide=v.wide.toLowerCase()==='true';store.set('wide',wide)}
  if(v.per&&+v.per>=0){perPage=+v.per;store.set('per',perPage)}
  if(v.sort&&T.en.sort[v.sort])store.set('sort',v.sort);
  applyLayout();return Object.keys(v).length>0;
}
function savePrefs(){clearTimeout(prefT);prefT=setTimeout(async()=>{if(!sid)return;
  const p={...prefRemote,ui:lang,names,sort:store.get('sort','recent')};
  p['size.'+DEV]=gsize;p['wide.'+DEV]=wide?'true':'false';p['per.'+DEV]=String(perPage);PREF_D.forEach(k=>delete p[k]);prefRemote=p;
  const keys=[...PREF_S,...['m','d'].flatMap(d=>PREF_D.map(k=>k+'.'+d))].filter(k=>p[k]!=null);
  const values=[['Ключ','Значение'],...keys.map(k=>[k,p[k]])];while(values.length<40)values.push(['','']);
  const put=()=>api(`${SH}/${sid}/values/${enc("'Настройки'!A1")}?valueInputOption=RAW`,{method:'PUT',body:JSON.stringify({values})});
  try{await put()}catch(e){if(e.status!==400)return;
    try{await api(`${SH}/${sid}:batchUpdate`,{method:'POST',body:JSON.stringify({requests:[{addSheet:{properties:{title:'Настройки',gridProperties:{frozenRowCount:1}}}}]})});await put()}catch(e2){console.warn('prefs',e2)}}
},800)}
async function createSheet(){
  const s=await api(SH,{method:'POST',body:JSON.stringify({properties:{title:SHEET_NAME},sheets:[
    {properties:{sheetId:0,title:'Список',gridProperties:{frozenRowCount:1}}},
    {properties:{sheetId:1,title:'Треки',gridProperties:{frozenRowCount:1}}},
    {properties:{sheetId:2,title:'Справочник',gridProperties:{frozenRowCount:1}}}]})});
  const id=s.spreadsheetId;
  await api(`${DR}/files/${id}`,{method:'PATCH',body:JSON.stringify({appProperties:{[SHEET_KEY]:'1'}})});
  await api(`${SH}/${id}/values:batchUpdate`,{method:'POST',body:JSON.stringify({valueInputOption:'RAW',data:[
    {range:"'Список'!A1",values:[LIST_H]},{range:"'Треки'!A1",values:[TR_H]},{range:"'Справочник'!A1",values:REF}]})});
  const bold=sh=>({repeatCell:{range:{sheetId:sh,startRowIndex:0,endRowIndex:1},cell:{userEnteredFormat:{textFormat:{bold:true},backgroundColor:{red:.93,green:.93,blue:.93}}},fields:'userEnteredFormat(textFormat,backgroundColor)'}});
  const list=(sh,c,ref)=>({setDataValidation:{range:{sheetId:sh,startRowIndex:1,startColumnIndex:c,endColumnIndex:c+1},rule:{condition:{type:'ONE_OF_RANGE',values:[{userEnteredValue:`='Справочник'!$${ref}$2:$${ref}$20`}]},showCustomUi:true,strict:false}}});
  await api(`${SH}/${id}:batchUpdate`,{method:'POST',body:JSON.stringify({requests:[bold(0),bold(1),bold(2),
    list(0,8,'A'),list(0,6,'B'),list(0,7,'C'),list(1,1,'D'),
    {setDataValidation:{range:{sheetId:0,startRowIndex:1,startColumnIndex:9,endColumnIndex:10},rule:{condition:{type:'NUMBER_BETWEEN',values:[{userEnteredValue:'1'},{userEnteredValue:'10'}]},strict:true}}},
    {addConditionalFormatRule:{index:0,rule:{ranges:[{sheetId:0,startRowIndex:1,startColumnIndex:11,endColumnIndex:12}],booleanRule:{condition:{type:'TEXT_STARTS_WITH',values:[{userEnteredValue:'проверить'}]},format:{backgroundColor:{red:1,green:.95,blue:.6}}}}}},
    {updateDimensionProperties:{range:{sheetId:0,dimension:'COLUMNS',startIndex:1,endIndex:4},properties:{pixelSize:240},fields:'pixelSize'}},
    {updateDimensionProperties:{range:{sheetId:0,dimension:'COLUMNS',startIndex:11,endIndex:12},properties:{pixelSize:280},fields:'pixelSize'}}]})});
  sid=id;store.set('sid',sid);return id;
}
const dt=v=>{if(v===''||v==null)return 0;if(typeof v==='number')return Math.round((v-25569)*864e5+new Date().getTimezoneOffset()*6e4);const d=Date.parse(String(v).replace(' ','T'));return isNaN(d)?0:d};
const fmtDt=ms=>{const d=new Date(ms),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`};
const posterOf=ext=>{const m=/^shiki:(\d+)$/.exec(ext||'');return m?`https://shikimori.io/system/animes/original/${m[1]}.jpg`:''};
/* always show the largest size a service offers */
const bigPoster=u=>String(u||'').replace('/system/animes/preview/','/system/animes/original/').replace(/\/t\/p\/w\d+\//,'/t/p/w780/');
/* Shikimori gives its current posters (/uploads/poster/…) only through GraphQL; /system/animes/ID.jpg is an older, smaller copy.
   They are looked up in batches of 50, kept in this browser, and used wherever the sheet has no poster of its own */
const SHP=store.get('shp',{});
/* replaced automatically: no poster, the old Shikimori address, or a Hikka one filled in by «Улучшить постеры».
   A poster picked by hand («Сменить постер») ends with #pick and is always kept */
const oldShiki=u=>!u||(!/#pick$/.test(u)&&/shikimori\.[a-z]+\/system\/animes\/|cdn\.hikka\.io\//.test(u));
const shikiPoster=r=>{const m=/^shiki:(\d+)$/.exec(r.ext||'');return m&&oldShiki(String(r.img||'').trim())?SHP[m[1]]||null:null};
const applyShp=r=>{const sp=shikiPoster(r);if(sp){r.poster=sp.o;r.thumb=sp.m}return r};
let shpBusy=false;
async function shpFetch(){
  if(shpBusy)return;shpBusy=true;let got=0;
  try{
    const ids=[...new Set(rows.map(r=>{const m=/^shiki:(\d+)$/.exec(r.ext||'');return m&&oldShiki(String(r.img||'').trim())&&!(m[1] in SHP)?m[1]:null}).filter(Boolean))];
    for(let i=0;i<ids.length;i+=50){
      const part=ids.slice(i,i+50);
      const res=await fetch(`${SHIKI}/api/graphql`,{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({query:`{animes(ids:"${part.join(',')}",limit:50){id poster{originalUrl main2xUrl}}}`})});
      if(!res.ok)break;
      const d=await res.json();part.forEach(id=>SHP[id]=0);
      (d.data?.animes||[]).forEach(a=>{const u=a.poster&&a.poster.originalUrl;if(u&&!/missing/.test(u)){SHP[a.id]={o:u,m:a.poster.main2xUrl||u};got++}});
      store.set('shp',SHP);
      if(i+50<ids.length)await new Promise(r=>setTimeout(r,1000)); // Shikimori allows 5 requests a second, 90 a minute
    }
  }catch(e){console.error(e)}
  shpBusy=false;
  if(got){rows.forEach(applyShp);if(cur){cur=groups.find(g=>g.k===cur.k)||cur;if(!editing.size)drawPage()}else if(!['pg','st','ad','lk'].some(c=>document.body.classList.contains(c)))render()}
}
async function loadAll(){
  const r=await api(`${SH}/${sid}/values:batchGet?ranges=${enc("'Список'!A1:Z")}&ranges=${enc("'Треки'!A1:Z")}&valueRenderOption=UNFORMATTED_VALUE`);
  const [lv,tv]=r.valueRanges.map(x=>x.values||[]);
  const hd=(lv[0]||[]).map(x=>String(x).trim());cols={};LIST_H.forEach((h,i)=>{const j=hd.indexOf(h);if(j>=0)cols[LIST_K[i]]=j});
  rows=lv.slice(1).map((v,i)=>{const r={_row:i+2};LIST_K.forEach(k=>{r[k]=k in cols?(v[cols[k]]??''):''});
      ['ua','ru','orig','note','ext','status','fmt','cat','part','fr','genres','date'].forEach(k=>r[k]=String(r[k]).trim());
      r.rating=+r.rating||'';r.t=dt(r.changed);r.poster=bigPoster(String(r.img||'').trim()||posterOf(r.ext));return applyShp(r)})
    .filter(r=>r.id!==''&&(r.ua||r.ru||r.orig));
  const th=(tv[0]||[]).map(x=>String(x).trim()),tc2={};TR_H.forEach((h,i)=>{const j=th.indexOf(h);if(j>=0)tc2[TR_K[i]]=j});
  tcols=Object.keys(tc2).length?tc2:Object.fromEntries(TR_K.map((k,i)=>[k,i]));
  tracks=tv.slice(1).map((v,i)=>{const x={_row:i+2};TR_K.forEach(k=>x[k]=k in tc2?(String(v[tc2[k]]??'').trim()):'');return x}).filter(x=>x.tid!=='');
  rows.forEach(r=>r.id=+r.id||r.id);tracks.forEach(x=>x.tid=+x.tid||x.tid);
  build();loadedAt=Date.now();
  setTimeout(shpFetch,0);
}
async function addColumn(k){const i=Math.max(...Object.values(cols))+1;await api(`${SH}/${sid}/values/${enc(`'Список'!${colL(i)}1`)}?valueInputOption=RAW`,{method:'PUT',body:JSON.stringify({values:[[LIST_H[LIST_K.indexOf(k)]]]})});cols[k]=i}
let saveQ=Promise.resolve(),loadedAt=0;
function removeRow(id){
  const gk=cur&&cur.k;
  saveQ=saveQ.then(async()=>{
    let r=rows.find(x=>x.id==id);if(!r)return;
    const a=await api(`${SH}/${sid}/values/${enc(`'Список'!${colL(cols.id)}${r._row}`)}?valueRenderOption=UNFORMATTED_VALUE`);
    if(String(a.values?.[0]?.[0]??'')!==String(id)){await loadAll();r=rows.find(x=>x.id==id);if(!r)throw new Error('row')}
    const meta=await api(`${SH}/${sid}?fields=sheets.properties(sheetId,title)`);
    const sh=(meta.sheets||[]).find(s=>s.properties.title==='Список');if(!sh)throw new Error('sheet');
    await api(`${SH}/${sid}:batchUpdate`,{method:'POST',body:JSON.stringify({requests:[{deleteDimension:{range:{sheetId:sh.properties.sheetId,dimension:'ROWS',startIndex:r._row-1,endIndex:r._row}}}]})});
    try{await trClear(tracks.filter(x=>x.tid==id))}catch(e){console.warn('tracks',e)} // its tracks go too
    await loadAll();editing=new Set();pend={};
    const g=gk&&groups.find(x=>x.k===gk);
    renderTabs();if(g){location.hash='t-'+g.rows[0].id;cur=g;selId=g.rows[0].id;drawPage()}else goList();
    toast(t().deleted);
  }).catch(e=>{console.error(e);toast(t().saveErr,4000);refresh()});
}
function saveRow(id){
  saveQ=saveQ.then(async()=>{
    let r=rows.find(x=>x.id==id);if(!r)return;
    const a=await api(`${SH}/${sid}/values/${enc(`'Список'!${colL(cols.id)}${r._row}`)}?valueRenderOption=UNFORMATTED_VALUE`);
    if(String(a.values?.[0]?.[0]??'')!==String(id)){const keep={status:r.status,rating:r.rating,note:r.note,t:r.t,season:r.season,part:r.part,fmt:r.fmt,fr:r.fr};await loadAll();r=rows.find(x=>x.id==id);if(!r)throw new Error('row');Object.assign(r,keep)}
    if(r.fr&&!('fr' in cols))await addColumn('fr');
    const val={status:r.status,rating:r.rating||'',changed:fmtDt(r.t),note:r.note,season:r.season,part:r.part,fmt:r.fmt,fr:r.fr||''};
    const data=Object.keys(val).filter(k=>k in cols).map(k=>({range:`'Список'!${colL(cols[k])}${r._row}`,values:[[val[k]]]}));
    await api(`${SH}/${sid}/values:batchUpdate`,{method:'POST',body:JSON.stringify({valueInputOption:'RAW',data})});
    toast(t().saved);
  }).catch(e=>{console.error(e);toast(t().saveErr,4000);refresh()});
}
/* write fields of several entries at once: [{id, patch}]; rows are looked up again right before writing */
function writeRows(list,keepDate){
  saveQ=saveQ.then(async()=>{
    await loadAll();
    for(const k of ['img','fr'])if(list.some(x=>x.patch[k])&&!(k in cols))await addColumn(k);
    const data=[];
    list.forEach(({id,patch})=>{const r=rows.find(x=>x.id==id);if(!r)return;
      Object.entries(keepDate?patch:{...patch,changed:fmtDt(Date.now())}).forEach(([k,v])=>{if(k in cols)data.push({range:`'Список'!${colL(cols[k])}${r._row}`,values:[[v]]})})});
    if(data.length)await api(`${SH}/${sid}/values:batchUpdate`,{method:'POST',body:JSON.stringify({valueInputOption:'RAW',data})});
    await loadAll();renderTabs();toast(t().fixed);
  }).catch(e=>{console.error(e);toast(t().saveErr,4000);refresh()});
  return saveQ;
}
/* the same names for every entry of a title; clears the «проверить» mark; optional new ID / poster for one entry */
function fixTitle(g,nm,one){
  const nk=/^(shiki|tmdb|mal):/.test(g.k)&&!(one&&g.k===rows.find(r=>r.id==one.id)?.ext&&one.ext)?g.k:(one&&one.ext)||g.k;
  const list=g.rows.map(r=>{const p={ua:nm.ua,ru:nm.ru,orig:nm.orig};if(isCheck(r))p.note='';
    if(g.rows.length>1&&r.fr!==nk)p.fr=nk;
    if(one&&r.id==one.id){p.ext=one.ext;if(one.img||'img' in cols)p.img=one.img||''}
    else if(one&&/^tmdb:tv:/.test(one.ext||'')&&!r.ext&&r.season)p.ext=one.ext; // a series has one TMDB ID for all its seasons
    return {id:r.id,patch:p}});
  return writeRows(list);
}
function change(id,patch){
  const r=rows.find(x=>x.id==id);Object.assign(r,patch,{t:Date.now()});
  build();if(cur){cur=groups.find(g=>g.rows.some(x=>x.id==id))||null;if(cur)drawPage();else goList()}renderTabs();render();saveRow(id);
}
async function refresh(){try{await loadAll();renderTabs();if(cur){cur=groups.find(g=>g.k===cur.k)||null;if(cur&&!editing.size)drawPage()}else if(!document.body.classList.contains('st'))render()}catch(e){console.error(e)}}

/* ---------- import from xlsx ---------- */
function loadXLSX(){return window.XLSX?Promise.resolve():new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';s.onload=res;s.onerror=rej;document.head.appendChild(s)})}
let imp=null;
async function readFile(f){
  await loadXLSX();
  const wb=XLSX.read(await f.arrayBuffer());
  const aoa=n=>wb.Sheets[n]?XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',raw:true}):null;
  const L=aoa('Список')||aoa(wb.SheetNames[0]);if(!L||!L.length)throw new Error('fmt');
  const hd=L[0].map(x=>String(x).trim()),ix=LIST_H.map(h=>hd.indexOf(h));
  if(ix[1]<0&&ix[2]<0&&ix[3]<0)throw new Error('fmt');
  let next=1;const out=L.slice(1).filter(r=>[1,2,3].some(i=>ix[i]>=0&&String(r[ix[i]]).trim())).map(r=>LIST_H.map((h,i)=>{let v=ix[i]>=0?r[ix[i]]:'';if(i===10&&typeof v==='number')v=fmtDt(dt(v));return v??''}));
  out.forEach(r=>{if(+r[0]>=next)next=+r[0]+1});out.forEach(r=>{if(r[0]===''){r[0]=next++}});
  const TT=aoa('Треки');let tr=[];if(TT&&TT.length){const th=TT[0].map(x=>String(x).trim()),tx=TR_H.map(h=>th.indexOf(h));if(tx[0]>=0)tr=TT.slice(1).filter(r=>r[tx[0]]!=='').map(r=>TR_H.map((h,i)=>tx[i]>=0?r[tx[i]]:''))}
  return {name:f.name,list:out,tracks:tr};
}
/* test build: start from a copy of the main sheet; the main sheet itself is not changed */
async function copyMain(){
  const r=await api(`${DR}/files?q=${enc("appProperties has { key='watchlist' and value='1' } and trashed=false")}&orderBy=modifiedTime%20desc&pageSize=1&fields=files(id)`);
  const main=(r.files||[])[0];if(!main)throw new Error('no main sheet');
  const c=await api(`${DR}/files/${main.id}/copy?fields=id`,{method:'POST',body:JSON.stringify({name:SHEET_NAME})});
  await api(`${DR}/files/${c.id}`,{method:'PATCH',body:JSON.stringify({appProperties:{watchlist:null,watchlist_dev:'1'}})});
  sid=c.id;store.set('sid',sid);return c.id;
}
async function doImport(){
  const id=await createSheet();
  if(imp){const ap=(rng,values)=>values.length&&api(`${SH}/${id}/values/${enc(rng)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,{method:'POST',body:JSON.stringify({values})});
    await ap("'Список'!A1",imp.list);await ap("'Треки'!A1",imp.tracks)}
  imp=null;
}

