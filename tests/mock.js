// Fakes Google sign-in, Drive, Sheets and the proxy, so tests run without any account.
const {makeList}=require('./fixtures');
async function mockApp(page,{prefs=null,list=makeList(),local={},tracks=[]}={}){local={tab:'all',...local};
  const state={list:JSON.parse(JSON.stringify(list)),tracks:[['ID тайтла','Тип','Номер','Исполнитель','Название','Ссылка'],...JSON.parse(JSON.stringify(tracks))],prefs,writes:[]};
  await page.addInitScript(local=>{
    for(const p of ['wl.','wld.']){ // the main site and the test build under /dev/
      localStorage.setItem(p+'tok',JSON.stringify({v:'test',exp:Date.now()+36e5}));localStorage.setItem(p+'signed','1');
      for(const [k,v] of Object.entries(local))localStorage.setItem(p+k,JSON.stringify(v));}
    window.google={accounts:{oauth2:{initTokenClient(){return {requestAccessToken(){}}},hasGrantedAllScopes:()=>true,revoke(){}}}};
  },local);
  // nothing leaves the test machine
  await page.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  const json=(r,o,status=200)=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(o)});
  await page.route('https://accounts.google.com/**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
  await page.route('https://www.googleapis.com/drive/v3/**',r=>{const u=r.request().url();
    if(u.includes('/files?'))return json(r,{files:[{id:'S1',name:'Watch List'}]});
    if(u.includes('/about'))return json(r,{user:{displayName:'Test'}});return json(r,{})});
  await page.route('https://sheets.googleapis.com/**',async r=>{const req=r.request(),u=decodeURIComponent(req.url()),m=req.method(),body=req.postData()?JSON.parse(req.postData()):null;
    if(m!=='GET')state.writes.push({url:u,body});
    if(u.includes('Настройки')){
      if(m==='PUT'){if(state.prefs===null)return r.fulfill({status:400,body:'Unable to parse range'});state.prefs=body.values.filter(x=>x[0]);return json(r,{})}
      return state.prefs===null?r.fulfill({status:400,body:'Unable to parse range'}):json(r,{values:state.prefs})}
    if(body&&JSON.stringify(body).includes('addSheet')){state.prefs=state.prefs||[];return json(r,{})}
    if(u.includes("'Треки'!A1:append")){state.tracks.push(...body.values);return json(r,{})}
    if(u.includes('values:batchClear')){body.ranges.forEach(x=>{const mm=/'Треки'!A(\d+)/.exec(x);if(mm&&state.tracks[+mm[1]-1])state.tracks[+mm[1]-1]=[]});return json(r,{})}
    if(u.includes('values:batchUpdate')&&body.data.some(d=>d.range.includes('Треки'))){body.data.forEach(d=>{const mm=/'Треки'!A(\d+)/.exec(d.range);if(mm)state.tracks[+mm[1]-1]=d.values[0]});return json(r,{})}
    if(u.includes('values:batchGet'))return json(r,{valueRanges:[{values:state.list},{values:state.tracks}]});
    if(u.includes('fields=sheets'))return json(r,{sheets:[{properties:{sheetId:0,title:'Список'}}]});
    if(m==='PUT'){const mm=/'Список'!([A-Z]+)(\d+)/.exec(u);if(mm){const c=mm[1].charCodeAt(0)-65,row=state.list[+mm[2]-1];if(row){while(row.length<=c)row.push('');body.values[0].forEach((v,i)=>row[c+i]=v)}}return json(r,{})}
    if(u.includes('values:batchUpdate')){body.data.forEach(d=>{const mm=/'Список'!([A-Z]+)(\d+)/.exec(d.range);if(mm){const c=mm[1].charCodeAt(0)-65,row=state.list[+mm[2]-1];if(row){while(row.length<=c)row.push('');d.values[0].forEach((v,i)=>row[c+i]=v)}}});return json(r,{})}
    const one=/'Список'!A(\d+)\?/.exec(u);if(one)return json(r,{values:[[state.list[+one[1]-1]?.[0]]]});
    return json(r,{})});
  return state;
}
module.exports={mockApp};
