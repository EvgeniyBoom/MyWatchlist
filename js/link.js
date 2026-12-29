// MyWatchlist: data check wizard: 1) IDs for titles without one, 2) own ID for every season / OVA / film, 3) posters, genres, release dates
'use strict';
const SK = {'TV Сериал':'tv','Фильм':'movie','OVA':'ova','ONA':'ona','Спецвыпуск':'special','TV Спецвыпуск':'special'};
const FK = {'Сериал':'tv','Фильм':'movie','OVA':'ova','ONA':'ona','Спешл':'special'};
let lk = {state:'intro'};

/* an entry keeps its ID if nobody else in the title has the same one (or it comes from Hikka / TMDB) */
const ownId = (g, r) => r.ext && (!/^shiki:/.test(r.ext) || g.rows.filter(x => x.ext === r.ext).length === 1);
/* the Shikimori ID used to look up the franchise */
const frId = g => { const m = /^shiki:(\d+)$/.exec(g.k); if (m) return +m[1]; const r = g.rows.find(r => shikiId(r)); return r ? shikiId(r) : 0; };
/* titles where some entry has no ID of its own yet (shares one, or has none) */
function linkTargets(){
  return groups.filter(g => g.rows.length > 1 && frId(g) && g.rows.some(r => !ownId(g, r)));
}

function guessLinks(g, d){
  const yr = new Date().getFullYear();
  const all = (d.nodes || []).filter(n => SK[n.kind] && n.year && n.year <= yr).sort((a, b) => a.date - b.date);
  const hid = frId(g), head = (d.nodes || []).find(n => n.id === hid);
  const base = ((head && head.name) || g.head.ru || '').trim();
  const re = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:\\s+(\\d+))?(?:\\.?\\s*Часть\\s*(\\d+))?$');
  const tv = {};
  all.filter(n => SK[n.kind] === 'tv').forEach(n => { const m = re.exec(n.name.trim()); if (m) tv[(+(m[1] || 1)) + '.' + (+(m[2] || 1))] = n; });
  const rs = [...g.rows].sort((a, b) => a.id - b.id), used = new Set(), map = {}, sure = {};
  rs.forEach(r => { if (!ownId(g, r)) return; const o = shikiId(r); map[r.id] = o; sure[r.id] = true; if (o) used.add(o); }); // already has its own ID
  const kindOf = r => r.season && (FK[r.fmt] || 'tv') === 'tv' ? 'tv' : (FK[r.fmt] || 'tv');
  rs.forEach(r => {
    if (r.id in map || kindOf(r) !== 'tv' || !r.season) return;
    const n = tv[(+r.season) + '.' + (+r.part || 1)];
    if (n && !used.has(n.id)) { map[r.id] = n.id; sure[r.id] = true; used.add(n.id); }
  });
  const left = {};
  rs.forEach(r => { if (!(r.id in map)) (left[kindOf(r)] = left[kindOf(r)] || []).push(r); });
  Object.entries(left).forEach(([k, list]) => {
    const pref = all.filter(n => SK[n.kind] === k && !used.has(n.id));
    const ns = [...pref.filter(n => n.name.startsWith(base)), ...pref.filter(n => !n.name.startsWith(base))];
    const exact = k !== 'tv' && pref.length === list.length;
    list.forEach((r, i) => { const n = exact ? pref[i] : ns[i]; map[r.id] = n ? n.id : 0; if (n) used.add(n.id); sure[r.id] = !!n && exact; });
  });
  return {k:g.k, nodes:all, map, sure, ok:rs.every(r => sure[r.id])};
}


/* ---------- shared ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
let lkRun = 0; // bumped on cancel: a running step stops at its next pause
async function shikiGet(path){
  for (let i = 0; i < 3; i++) {
    try { return await jget(`${SHIKI}/api/${path}`); }
    catch (e) { if (e.message === '404') throw e; await sleep(2500); } // 429: Shikimori asks to slow down
  }
  throw new Error('busy');
}
async function shikiGenres(id){
  const r = await fetch(`${SHIKI}/api/graphql`, {method:'POST', headers:{'content-type':'application/json'},
    body:JSON.stringify({query:`{animes(ids:"${+id}"){genres{name}}}`})});
  if (!r.ok) throw new Error(r.status);
  const d = await r.json(); return ((d.data?.animes || [])[0]?.genres || []).map(g => g.name);
}
/* write fields of many entries: [{id, patch}] */
async function batchWrite(list){
  await loadAll();
  for (const k of ['fr', 'img', 'genres', 'date']) if (list.some(x => x.patch[k]) && !(k in cols)) await addColumn(k);
  const data = [];
  list.forEach(({id, patch}) => { const r = rows.find(x => x.id == id); if (!r) return;
    Object.entries(patch).forEach(([k, v]) => { if (k in cols) data.push({range:`'Список'!${colL(cols[k])}${r._row}`, values:[[v]]}); }); });
  for (let i = 0; i < data.length; i += 400)
    await api(`${SH}/${sid}/values:batchUpdate`, {method:'POST', body:JSON.stringify({valueInputOption:'RAW', data:data.slice(i, i + 400)})});
  await loadAll(); renderTabs();
}
const prog = (label) => { lk.done++; drawLink(); };

/* ---------- step 1: titles with no ID at all ---------- */
const idTargets = () => groups.filter(g => g.rows.every(r => !r.ext));
const qOf = h => String(h.orig || '').split(' / ')[0].trim() || h.ru || h.ua;
async function findCands(g){
  const h = g.head, q = qOf(h), out = [];
  if (h.cat === 'Аниме') {
    const [d, hk] = await Promise.all([shikiGet(`animes?search=${enc(q)}&limit=6`).catch(() => []),
      PROXY && (h.orig || h.ua) ? jget(`${PROXY}/hikka/search?q=${enc(String(h.orig || '').split(' / ')[0] || h.ua)}`).catch(() => ({})) : {}]);
    d.forEach(a => out.push({ext:'shiki:' + a.id, ru:a.russian || '', orig:a.name || '', ua:'', kind:KIND[a.kind] || a.kind || '', year:(a.aired_on || '').slice(0, 4)}));
    (hk.list || []).slice(0, 4).forEach(a => {
      const o = out.find(c => c.ext === 'shiki:' + a.mal_id); if (o) { o.ua = a.title_ua || ''; return; }
      out.push({ext:'mal:' + a.mal_id, ru:'', orig:a.title_ja || a.title_en || '', ua:a.title_ua || '', kind:KIND[a.media_type] || a.media_type || '', year:String(a.year || ''), img:a.image || ''});
    });
  } else if (PROXY) {
    const d = await jget(`${PROXY}/tmdb/search/multi?query=${enc(q)}&language=ru-RU&include_adult=false`).catch(() => ({}));
    (d.results || []).filter(x => x.media_type === 'movie' || x.media_type === 'tv').slice(0, 6).forEach(x => out.push({ext:`tmdb:${x.media_type}:${x.id}`,
      ru:x.title || x.name || '', orig:x.original_title || x.original_name || '', ua:'', kind:x.media_type === 'movie' ? 'Фильм' : 'Сериал',
      year:(x.release_date || x.first_air_date || '').slice(0, 4), img:x.poster_path ? 'https://image.tmdb.org/t/p/w342' + x.poster_path : ''}));
  }
  const same = c => [[c.orig, String(h.orig || '').split(' / ')[0]], [c.orig, h.orig], [c.ru, h.ru], [c.ua, h.ua]].some(([a, b]) => a && b && normT(a) === normT(b));
  const hits = out.filter(same), fmtOk = c => !h.fmt || c.kind === h.fmt || (h.fmt === 'Сериал' && c.kind === 'ONA');
  const best = hits.find(fmtOk) || hits[0];
  // not sure: suggest only a candidate whose name contains the title's name (or the other way round), else «skip»
  const near = c => [[c.orig, String(h.orig || '').split(' / ')[0]], [c.ru, h.ru], [c.ua, h.ua]].some(([a, b]) => { a = normT(a); b = normT(b); return a.length > 2 && b.length > 2 && (a.includes(b) || b.includes(a)); });
  const words = v => new Set(String(v || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const overlap = (a, b) => { const A = words(a), B = words(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach(w => { if (B.has(w)) n++; }); return n / Math.max(A.size, B.size); };
  const score = c => (near(c) ? 1 : Math.max(overlap(c.orig, String(h.orig || '').split(' / ')[0]), overlap(c.ru, h.ru))) + (fmtOk(c) ? .05 : 0);
  const top = out.map(c => [c, score(c)]).sort((a, b) => b[1] - a[1])[0];
  const guess = top && top[1] >= .4 ? top[0] : null;
  return {k:g.k, cands:out, pick:best ? best.ext : (guess ? guess.ext : ''), ok:!!best && (hits.length === 1 || hits.filter(fmtOk).length === 1)};
}
async function runIds(run){
  const list = idTargets();
  Object.assign(lk, {step:1, state:'run', ids:[], done:0, total:list.length}); drawLink();
  for (const g of list) {
    if (run !== lkRun) return;
    try { lk.ids.push(await findCands(g)); } catch (e) { lk.ids.push({k:g.k, cands:[], pick:'', ok:false}); }
    prog(); await sleep(g.head.cat === 'Аниме' ? 750 : 250);
  }
  if (lk.ids.length) { lk.state = 'review'; drawLink(); } else runLinks(run);
}
async function saveIds(){
  const run = lkRun; lk.state = 'saving'; drawLink();
  try {
    const list = [];
    for (const it of lk.ids) {
      const g = groups.find(x => x.k === it.k), c = it.cands.find(x => x.ext === it.pick); if (!g || !c) continue;
      const tv = /^tmdb:tv:/.test(c.ext);
      g.rows.forEach(r => {
        const p = {};
        if (r === g.head || (tv && r.season)) p.ext = c.ext;
        if (g.rows.length > 1) p.fr = c.ext;
        ['ua', 'ru', 'orig'].forEach(k => { if (!r[k] && c[k]) p[k] = c[k]; }); // only fill names that are empty
        if (Object.keys(p).length) list.push({id:r.id, patch:p});
      });
    }
    await batchWrite(list); toast(t().saved);
    runLinks(run);
  } catch (e) { console.error(e); lk.state = 'review'; drawLink(); toast(t().saveErr, 4000); }
}

/* ---------- step 2: own ID for every season / OVA / film ---------- */
async function runLinks(run){
  if (run !== lkRun) return;
  const list = linkTargets();
  Object.assign(lk, {step:2, state:'run', items:[], done:0, total:list.length}); drawLink();
  for (const g of list) {
    if (run !== lkRun) return;
    try { lk.items.push(guessLinks(g, await shikiGet(`animes/${frId(g)}/franchise`))); }
    catch (e) { lk.items.push({k:g.k, nodes:[], map:{}, sure:{}, ok:false, err:true}); }
    prog(); await sleep(750);
  }
  if (lk.items.length) { lk.state = 'review'; drawLink(); } else runData(run);
}
async function saveLinks(){
  const run = lkRun; lk.state = 'saving'; drawLink();
  try {
    const meta = store.get('meta', {}), list = [];
    for (const it of lk.items) {
      const g = groups.find(x => x.k === it.k); if (!g) continue;
      for (const r of g.rows) {
        const nid = +(it.map[r.id] || 0), n = it.nodes.find(x => x.id === nid);
        if (n) meta[n.id] = {...(meta[n.id] || {}), n:n.name, d:n.date, k:n.kind, y:n.year};
        list.push({id:r.id, patch:{ext:n ? 'shiki:' + n.id : r.ext, fr:it.k}});
      }
    }
    store.set('meta', meta);
    await batchWrite(list); toast(t().saved);
    runData(run);
  } catch (e) { console.error(e); lk.state = 'review'; drawLink(); toast(t().saveErr, 4000); }
}

/* ---------- step 3: poster, genres and release date for every entry ---------- */
const DEMO = new Set(['Shounen', 'Seinen', 'Shoujo', 'Josei']);
const dataTargets = () => rows.filter(r => r.ext && !r.date);
const iso = v => typeof v === 'number' ? new Date(v * 1000).toISOString().slice(0, 10) : String(v || '').slice(0, 10);
async function fetchData(r, cache){
  const ext = r.ext;
  let m = /^shiki:(\d+)$/.exec(ext);
  if (m) {
    try {
      const a = cache[ext] || (cache[ext] = await shikiGet(`animes/${m[1]}`));
      const u = a.image && (a.image.original || '');
      let gs = (a.genres || []).map(g => g.name);
      // newer titles often have no genres in the REST API yet, while GraphQL already has them
      if (!gs.length) gs = await shikiGenres(m[1]).catch(() => []);
      return {genres:gs.filter(g => !DEMO.has(g)).join(', '), date:a.aired_on || '',
        img:!r.img && /\/uploads\//.test(u) ? SHIKI + u.replace(/\?.*$/, '') : ''};
    } catch (e) { if (e.message !== '404') throw e; m = [0, m[1]]; } // removed from Shikimori: ask Hikka below
  }
  const mal = m ? m[1] : (/^mal:(\d+)$/.exec(ext) || [])[1];
  if (mal) {
    if (!PROXY) return null;
    const h = await jget(`${PROXY}/hikka/search?q=${enc(String(r.orig || '').split(' / ')[0] || r.ua)}`);
    const a = (h.list || []).find(x => x.mal_id === +mal); if (!a) return null;
    return {genres:(a.genres || []).map(g => g.name_en).filter(Boolean).join(', '), date:a.start_date ? iso(a.start_date) : '', img:!r.img || !/^mal:/.test(ext) ? a.image || '' : ''};
  }
  m = /^tmdb:(movie|tv):(\d+)$/.exec(ext);
  if (m && PROXY) {
    const key = `tmdb:${m[1]}:${m[2]}`, a = cache[key] || (cache[key] = await jget(`${PROXY}/tmdb/${m[1]}/${m[2]}?language=en-US`));
    const out = {genres:(a.genres || []).map(g => g.name).join(', '), date:a.release_date || a.first_air_date || '', img:''};
    if (m[1] === 'tv' && r.season) {
      const s = await jget(`${PROXY}/tmdb/tv/${m[2]}/season/${r.season}?language=en-US`).catch(() => null);
      if (s) { out.date = s.air_date || out.date; if (s.poster_path) out.img = 'https://image.tmdb.org/t/p/w342' + s.poster_path; }
    }
    if (!out.img && !r.img && a.poster_path) out.img = 'https://image.tmdb.org/t/p/w342' + a.poster_path;
    return out;
  }
  return null;
}
/* fill in missing genres and release date of a few entries without the wizard; each entry is tried once a visit */
const adTried = new Set();
async function autoData(list){
  const upd = [], cache = {};
  for (const r of list) {
    if (adTried.has(r.id)) continue; adTried.add(r.id);
    try {
      const d = await fetchData(r, cache); if (!d) continue;
      const patch = {}; if (!r.genres && d.genres) patch.genres = d.genres; if (!r.date && d.date) patch.date = d.date;
      if (Object.keys(patch).length) upd.push({id:r.id, patch});
    } catch (e) { console.warn('data', e); }
  }
  if (!upd.length) return false;
  try { await batchWrite(upd); return true; } catch (e) { console.error(e); return false; }
}
async function runData(run){
  if (run !== lkRun) return;
  const list = dataTargets(), cache = {}, upd = [];
  Object.assign(lk, {step:3, state:'run', done:0, total:list.length, got:0}); drawLink();
  for (const r of list) {
    if (run !== lkRun) return;
    try {
      const d = await fetchData(r, cache);
      if (d && (d.date || d.genres)) { const p = {date:d.date || '', genres:d.genres || ''}; if (d.img && d.img !== r.img) p.img = d.img; upd.push({id:r.id, patch:p}); lk.got++; }
    } catch (e) { console.error(e); }
    prog(); await sleep(/^shiki:/.test(r.ext) ? 750 : 250);
  }
  lk.state = 'saving'; drawLink();
  try { if (upd.length) await batchWrite(upd); runMerge(run); }
  catch (e) { console.error(e); lk.state = 'error'; drawLink(); }
}

/* ---------- step 4: films / OVA / other seasons that sit in a title of their own join their franchise ---------- */
async function runMerge(run){
  if (run !== lkRun) return;
  const list = groups.filter(g => frId(g)), meta = store.get('meta', {}), slug = {};
  Object.assign(lk, {step:4, state:'run', done:0, total:list.length, merges:[]}); drawLink();
  for (const g of list) {
    if (run !== lkRun) return;
    const id = frId(g);
    if (meta[id] && meta[id].f !== undefined) slug[g.k] = meta[id].f;
    else { try { const a = await shikiGet(`animes/${id}`); slug[g.k] = a.franchise || ''; meta[id] = {...(meta[id] || {}), f:slug[g.k]}; store.set('meta', meta); } catch (e) {} await sleep(750); }
    prog();
  }
  const by = {};
  list.forEach(g => { const f = slug[g.k]; if (f) (by[f] = by[f] || []).push(g); });
  const tvOf = g => g.rows.some(r => r.fmt === 'Сериал' || r.season);
  const dOf = g => Math.min(...g.rows.map(r => Date.parse(r.date) || 9e15));
  Object.values(by).filter(a => a.length > 1).forEach(a => {
    const main = [...a].sort((x, y) => (tvOf(y) - tvOf(x)) || (y.rows.length - x.rows.length) || (dOf(x) - dOf(y)))[0];
    lk.merges.push({k:main.k, kids:a.filter(g => g !== main).map(g => ({k:g.k, on:true}))});
  });
  if (lk.merges.length) { lk.state = 'review'; drawLink(); } else { lk.state = 'done'; drawLink(); }
}
async function saveMerge(){
  lk.state = 'saving'; drawLink();
  try {
    const list = [];
    lk.merges.forEach(m => m.kids.filter(c => c.on).forEach(c => { const g = groups.find(x => x.k === c.k); if (g) g.rows.forEach(r => list.push({id:r.id, patch:{fr:m.k}})); }));
    if (list.length) await batchWrite(list);
    lk.got = (lk.got || 0) + list.length; lk.state = 'done'; drawLink(); toast(t().saved);
  } catch (e) { console.error(e); lk.state = 'review'; drawLink(); toast(t().saveErr, 4000); }
}

/* ---------- posters: Shikimori keeps them small (225×320); Hikka has the larger MyAnimeList ones ---------- */
const posterTargets = () => rows.filter(r => ((shikiId(r) && !SHP[shikiId(r)]) || /^mal:/.test(r.ext)) && (!r.img || /shikimori\./.test(r.img)));
async function runPosters(run){
  const list = posterTargets(), upd = [], seen = {};
  Object.assign(lk, {step:5, state:'run', done:0, total:list.length, got:0}); drawLink();
  for (const r of list) {
    if (run !== lkRun) return;
    const mal = shikiId(r) || +r.ext.split(':')[1], q = String(r.orig || '').split(' / ')[0] || r.ua || r.ru;
    try {
      if (!(mal in seen)) {
        const h = await jget(`${PROXY}/hikka/search?q=${enc(q)}`);
        (h.list || []).forEach(a => { if (a.mal_id && a.image) seen[a.mal_id] = a.image; });
        if (!(mal in seen)) seen[mal] = '';
        await sleep(300);
      }
      if (seen[mal]) { upd.push({id:r.id, patch:{img:seen[mal]}}); lk.got++; }
    } catch (e) { console.error(e); }
    prog();
  }
  lk.state = 'saving'; drawLink();
  try { if (upd.length) await batchWrite(upd); lk.state = 'done'; drawLink(); toast(t().saved); }
  catch (e) { console.error(e); lk.state = 'error'; drawLink(); }
}

/* ---------- tracks: compare with AnimeThemes, fix names, add missing, drop duplicates ---------- */
async function runTracks(run){
  const list = rows.filter(trOwn);
  Object.assign(lk, {step:6, state:'run', done:0, total:list.length, got:0, tr:[]}); drawLink();
  const need = [...new Set(list.map(malOf).filter(m => !atFresh(m)))];
  for (let i = 0; i < need.length; i += 25) { // 25 anime per request
    if (run !== lkRun) return;
    try { await atFetch(need.slice(i, i + 25)); } catch (e) { console.warn('tracks', e); }
    lk.done = Math.min(list.length, Math.round((i + 25) / need.length * list.length * 0.9)); drawLink(); await sleep(800);
  }
  lk.done = 0;
  const plans = new Map();
  for (const r of list) {
    if (run !== lkRun) return;
    try { if (atFresh(malOf(r))) plans.set(r.id, trPlan(r.id, atCache[malOf(r)].list, atSlug(malOf(r)))); } catch (e) { console.warn('tracks', r.id, e); }
    prog();
  }
  /* tracks that match nothing in their own entry: look for the song in another entry, first of the same title */
  const grpOf = id => groups.find(g => g.rows.some(x => x.id == id));
  const loose = [];
  plans.forEach((p, id) => p.rest.forEach(x => loose.push(x)));
  groups.filter(g => g.rows.some(r => plans.has(r.id))).forEach(g => g.rows.filter(r => !plans.has(r.id)).forEach(r => trOf(r.id).forEach(x => loose.push(x))));
  const same = (a, b) => { const x = trNorm(a), y = trNorm(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 5 && (x.includes(y) || y.includes(x)))); };
  const moves = new Map();
  for (const x of loose) {
    const g = grpOf(x.tid), order = [...(g ? g.rows.filter(r => plans.has(r.id) && r.id != x.tid) : []), ...list.filter(r => plans.has(r.id) && r.id != x.tid && !(g && g.rows.includes(r)))];
    for (const r of order) {
      const a = atCache[malOf(r)].list.find(a => a.title && same(a.title, x.title)); if (!a) continue;
      const p = plans.get(r.id), k = p.add.indexOf(a);
      if (k >= 0) { p.add.splice(k, 1); moves.set(x, {to:r, a}); } // it becomes that entry's track
      else moves.set(x, {to:r, a, dup:true}); // that entry has it already
      break;
    }
  }
  for (const r of list) {
    const p = plans.get(r.id); if (!p) continue;
    const items = [...p.fix.map(f => ({k:'fix', row:f.row, x:f.to})), ...p.add.map(x => ({k:'add', x})), ...p.dup.map(d => ({k:'dup', row:d}))];
    if (items.length) lk.tr.push({r, items:items.map(i => ({...i, on:true}))});
  }
  moves.forEach((m, x) => { const src = rows.find(r => r.id == x.tid) || m.to;
    let g = lk.tr.find(e => e.r.id == src.id); if (!g) { g = {r:src, items:[]}; lk.tr.push(g); }
    g.items.push(m.dup ? {k:'dup', row:x, on:true, where:m.to} : {k:'move', row:x, x:{...m.a, link:m.a.link || x.link}, to:m.to, on:true}); });
  lk.state = 'review'; drawLink();
}
async function saveTracks(){
  lk.state = 'saving'; drawLink();
  try {
    const on = lk.tr.flatMap(g => g.items.filter(i => i.on).map(i => ({...i, tid:g.r.id})));
    await trUpdate([...on.filter(i => i.k === 'fix').map(i => ({row:i.row, x:i.x})), ...on.filter(i => i.k === 'move').map(i => ({row:i.row, x:i.x, tid:i.to.id}))]);
    await trAppend(on.filter(i => i.k === 'add').map(i => ({tid:i.tid, x:i.x})));
    await trClear(on.filter(i => i.k === 'dup').map(i => i.row));
    lk.got = on.length; await loadAll(); lk.state = 'done'; drawLink(); toast(t().saved);
  } catch (e) { console.error(e); lk.state = 'review'; drawLink(); toast(t().saveErr, 4000); }
}

/* ---------- previews: find each track on Deezer, show the doubtful ones to pick by hand ---------- */
async function runPreviews(run){
  Object.assign(lk, {step:7, state:'saving', showList:false}); drawLink();
  const extra = trExtra(tracks); // one version per song first, so nothing is searched twice
  if (extra.length) { try { await trClear(extra); await loadAll(); } catch (e) { console.error(e); } }
  const list = tracks.filter(x => x.title && !dzId(x.link));
  Object.assign(lk, {step:7, state:'run', done:0, total:list.length, got:0, dz:[], cut:extra.length}); drawLink();
  for (const x of list) {
    if (run !== lkRun) return;
    const k = dzKey(x);
    if (!(k in dzMatch) || (!dzMatch[k] && !dzC[k])) {
      try { const m = await dzLook(x); dzMatch[k] = m ? m.id : 0; store.set('dzm4', dzMatch); if (m) lk.got++; } catch (e) { console.warn('deezer', e); }
      await sleep(250);
    }
    prog();
  }
  lk.dz = list.filter(x => !dzOf(x) && (dzC[dzKey(x)] || []).length); lk.state = 'review'; drawLink(); // nothing to offer: not shown
}

/* ---------- screen ---------- */
function drawLink(){
  const L = t(), b = $('lbody');
  $('lback').innerHTML = BK + esc(L.back);
  const head = `<h2>${L.lkTitle}</h2>${lk.step && lk.step < 5 && lk.state !== 'intro' ? `<p class="note">${L.lkStep(lk.step)}: <b>${L.lkSteps[lk.step - 1]}</b></p>` : ''}`;
  if (lk.state === 'intro') {
    const a = idTargets().length, c = linkTargets().length, d = dataTargets().length;
    b.innerHTML = `<div class="set">${head}<p class="lead">${L.lkIntro}</p>
      <ol class="lksteps">${L.lkSteps.map((s, i) => `<li><b>${s}</b> <span class="note">${i === 3 ? L.lkAll : L.lkCount([a, c, d][i])}</span></li>`).join('')}</ol>
      <div class="acts"><button class="btn p" id="lgo">${L.lkStart}</button><button class="btn" id="lgo4">${L.lkOnly4}</button><button class="btn" id="lgo5">${L.lkOnly5}</button><button class="btn" id="lgo6">${L.lkOnly6}</button><button class="btn" id="lgo7">${L.lkOnly7}</button></div></div>`;
    return;
  }
  if (lk.state === 'run') {
    b.innerHTML = `<div class="set">${head}<p>${L.lkRun} ${lk.done} / ${lk.total}</p>
      <div class="prog"><i style="width:${lk.total ? lk.done / lk.total * 100 : 0}%"></i></div><p class="note">${L.lkKeepOpen}</p></div>`;
    return;
  }
  if (lk.state === 'saving' || lk.state === 'done' || lk.state === 'error') {
    b.innerHTML = `<div class="set">${head}<p>${lk.state === 'saving' ? L.lkSaving : lk.state === 'error' ? L.saveErr : L.lkDone(lk.got || 0)}</p>${lk.state !== 'saving' ? `<a class="btn p" href="#list">${L.back}</a>` : ''}</div>`;
    return;
  }
  const foot = `<div class="cfm"><span>${L.lkSaveHint}</span><button class="btn p" id="lsave">${L.lkNext}</button><a class="btn" href="#list">${L.cancel}</a></div>`;
  const parts = (arr, item) => { const un = arr.map((it, i) => [it, i]).filter(([it]) => !it.ok), su = arr.map((it, i) => [it, i]).filter(([it]) => it.ok);
    return `<p class="lead">${L.lkSum(su.length, un.length)}</p>${un.length ? `<h3 class="lkh">${L.lkCheck}</h3>${un.map(([it, i]) => item(it, i)).join('')}` : ''}
      ${su.length ? `<details class="lkd"><summary>${L.lkAuto(su.length)}</summary>${su.map(([it, i]) => item(it, i)).join('')}</details>` : ''}`; };
  if (lk.step === 1) {
    const item = (it, idx) => { const g = groups.find(x => x.k === it.k); if (!g) return '';
      return `<div class="lki ${it.ok ? '' : 'warn'}"><h3>${esc(nameOf(g.head))}</h3><div class="lkr"><span class="${it.ok ? '' : 'q'}">${esc([L.cat[g.head.cat] || g.head.cat, g.rows.length > 1 ? L.seasons(g.rows.length) : L.fmt[g.head.fmt] || g.head.fmt].filter(Boolean).join(' · '))}</span>
        <select data-ii="${idx}"><option value="">${L.lkSkip}</option>${it.cands.map(c => `<option value="${esc(c.ext)}" ${c.ext === it.pick ? 'selected' : ''}>${esc([c.ru || c.ua || c.orig, c.orig && (c.ru || c.ua) ? c.orig : '', L.fmt[c.kind] || c.kind, c.year, /^mal:/.test(c.ext) ? 'Hikka' : ''].filter(Boolean).join(' · '))}</option>`).join('')}</select></div></div>`; };
    b.innerHTML = `<div class="set">${head}${parts(lk.ids, item)}${foot}</div>`;
    return;
  }
  if (lk.step === 7) {
    const ent = x => { const r = rows.find(y => y.id == x.tid); return r ? nameOf(r) + (r.season ? ` · ${L.season} ${r.season}` : '') : ''; };
    const have = tracks.filter(x => dzOf(x)).length;
    b.innerHTML = `<div class="set">${head}<p class="lead">${L.lkDzSum(have, lk.dz.length, lk.cut || 0)}</p>
      ${lk.showList ? '' : `<div class="acts"><a class="btn p" href="#list">${L.close}</a>${lk.dz.length ? `<button class="btn" id="ldzl">${L.lkDzShow}</button>` : ''}</div>`}
      ${!lk.showList ? '' : lk.dz.map(x => `<div class="tr"><span class="ty">${esc([x.type, x.num].filter(Boolean).join(' '))}</span><span class="nm">${esc(x.title)}<small>${esc([x.artist, ent(x)].filter(Boolean).join(' · '))}</small></span>
        <button class="trb${dzPick && dzPick.row == x._row ? ' on' : ''}" data-dzpick="${x._row}">▶? ${L.dzChoose}</button>${dzPick && dzPick.row == x._row ? dzCands(x, 'lk') : ''}</div>`).join('')}
      ${lk.showList ? `<a class="btn p" href="#list">${L.close}</a>` : ''}</div>`;
    return;
  }
  if (lk.step === 6) {
    const entName = r => [nameOf(r), r.season ? `${L.season} ${r.season}${r.part ? ', ' + L.part + ' ' + r.part : ''}` : (L.fmt[r.fmt] || r.fmt || '')].filter(Boolean).join(' · ');
    const tl = x => `<b>${esc([x.type, x.num].filter(Boolean).join(' '))}</b> ${esc(x.title || '—')}${x.artist ? ` <small>${esc(x.artist)}</small>` : ''}`;
    b.innerHTML = `<div class="set">${head}${lk.tr.length ? `<p class="lead">${L.lkTrLead}</p>${lk.tr.map((g, i) => `<div class="lki"><h3>${esc(nameOf(g.r))}${g.r.season ? ` <small>${esc(L.season + ' ' + g.r.season + (g.r.part ? ', ' + L.part + ' ' + g.r.part : ''))}</small>` : ''}</h3>
      ${g.items.map((it, j) => `<label class="lkr lkc"><input type="checkbox" data-ti="${i}" data-tj="${j}" ${it.on ? 'checked' : ''}> <span class="lkt ${it.k}"><em>${L['lkTr' + it.k[0].toUpperCase() + it.k.slice(1)]}</em>
        ${it.k === 'fix' ? `${tl(it.row)} → ${tl(it.x)}` : it.k === 'move' ? `${tl(it.row)} → <b>${esc(entName(it.to))}</b>: ${tl(it.x)}` : tl(it.k === 'add' ? it.x : it.row)}${it.where ? ` <small>(${esc(L.lkTrThere)} ${esc(entName(it.where))})</small>` : ''}</span></label>`).join('')}</div>`).join('')}
      <div class="cfm"><span>${L.lkTrHint}</span><button class="btn p" id="lsave">${L.save}</button><a class="btn" href="#list">${L.cancel}</a></div>`
      : `<p>${L.lkTrNone}</p><a class="btn p" href="#list">${L.back}</a>`}</div>`;
    return;
  }
  if (lk.step === 4) {
    const nm = k => { const g = groups.find(x => x.k === k); return g ? `${nameOf(g.head)} <small>${esc([L.fmt[g.head.fmt] || g.head.fmt, yearOf(g.head.date)].filter(Boolean).join(' · '))}</small>` : k; };
    b.innerHTML = `<div class="set">${head}<p class="lead">${L.lkMergeLead}</p>${lk.merges.map((m, i) => `<div class="lki"><h3>${nm(m.k)}</h3>
      ${m.kids.map((c, j) => `<label class="lkr lkc"><input type="checkbox" data-mi="${i}" data-mj="${j}" ${c.on ? 'checked' : ''}> <span>+ ${nm(c.k)}</span></label>`).join('')}</div>`).join('')}
      <div class="cfm"><span>${L.lkMergeHint}</span><button class="btn p" id="lsave">${L.save}</button><a class="btn" href="#list">${L.cancel}</a></div></div>`;
    return;
  }
  const item = (it, idx) => {
    const g = groups.find(x => x.k === it.k); if (!g) return '';
    const rs = [...g.rows].sort((a, b) => a.id - b.id);
    const opts = cur => `<option value="0">${L.lkKeep}</option>` + it.nodes.map(n => `<option value="${n.id}" ${n.id === cur ? 'selected' : ''}>${esc(n.name)} · ${esc(n.kind)} · ${n.year}</option>`).join('');
    return `<div class="lki ${it.ok ? '' : 'warn'}"><h3>${esc(nameOf(g.head))}</h3>${it.err ? `<p class="note">${L.searchErr}</p>` : ''}
      ${rs.map(r => `<div class="lkr"><span class="${it.sure[r.id] ? '' : 'q'}">${esc(r.season ? `${L.season} ${r.season}${r.part ? ', ' + L.part + ' ' + r.part : ''}` : (L.fmt[r.fmt] || r.fmt || '—'))} <small>${esc(L.st[r.status] || r.status)}</small></span>
        <select data-li="${idx}" data-rid="${r.id}">${opts(it.map[r.id] || 0)}</select></div>`).join('')}</div>`;
  };
  b.innerHTML = `<div class="set">${head}${parts(lk.items, item)}${foot}</div>`;
}

$('lback').onclick = () => { lkRun++; lk = {state:'intro'}; goList(); };
$('lbody').addEventListener('click', e => {
  if (e.target.id === 'lgo') { const run = ++lkRun; runIds(run); }
  if (e.target.id === 'lgo5') { const run = ++lkRun; runPosters(run); }
  if (e.target.id === 'ldzl') { lk.showList = true; drawLink(); }
  if (e.target.id === 'lgo7') { const run = ++lkRun; runPreviews(run); }
  if (e.target.id === 'lgo6') { const run = ++lkRun; runTracks(run); }
  if (e.target.id === 'lgo4') { const run = ++lkRun; lk.got = 0; runMerge(run); }
  if (e.target.id === 'lsave') { if (lk.step === 1) saveIds(); else if (lk.step === 4) saveMerge(); else if (lk.step === 6) saveTracks(); else saveLinks(); }
});
$('lbody').addEventListener('change', e => {
  const tc = e.target.closest('input[data-ti]'); if (tc) { lk.tr[+tc.dataset.ti].items[+tc.dataset.tj].on = tc.checked; return; }
  const mc = e.target.closest('input[data-mi]'); if (mc) { lk.merges[+mc.dataset.mi].kids[+mc.dataset.mj].on = mc.checked; return; }
  const i = e.target.closest('select[data-ii]'); if (i) { lk.ids[+i.dataset.ii].pick = i.value; return; }
  const s = e.target.closest('select[data-li]'); if (!s) return;
  const it = lk.items[+s.dataset.li]; it.map[+s.dataset.rid] = +s.value; it.sure[+s.dataset.rid] = true;
});
