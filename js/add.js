// MyWatchlist: search and add new titles (Shikimori, Hikka and TMDB via the proxy)
'use strict';
const PROXY = 'https://watchlist-proxy.shatalov-evhenii.workers.dev'; // Cloudflare Worker address, e.g. https://watchlist-proxy.NAME.workers.dev
const SHIKI = 'https://shikimori.io';
const KIND = {tv:'Сериал',movie:'Фильм',ova:'OVA',ona:'ONA',special:'Спешл',tv_special:'Спешл',music:'Клип',pv:'Клип',cm:'Клип'};
const FORMATS = ['Сериал','Фильм','OVA','ONA','Спешл'], CATS = ['Аниме','Фильмы','Сериалы','Мультфильмы'];
const normT = s => String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');

let adds = {src:'anime', q:'', res:[], busy:false, err:'', pick:null, link:null};
let addTimer = null, addSeq = 0;

function openAdd(linkK, fixId){
  $('abody').innerHTML = ''; // start clean: no search box or results left from the previous visit
  adds = {src:'anime', q:'', res:[], busy:false, err:'', pick:null, link:linkK||null, fix:fixId||null};
  const fr = fixId && rows.find(r => r.id == fixId);
  if (fr) { adds.link = null; adds.q = fr.orig || fr.ru || fr.ua; adds.src = /^tmdb:/.test(fr.ext) || fr.cat !== 'Аниме' ? 'tmdb' : 'anime'; location.hash = 'add'; runSearch(); return; }
  const g = linkK && groups.find(x=>x.k===linkK);
  if (g) { adds.q = g.head.orig || g.head.ru || g.head.ua; adds.src = /^tmdb:/.test(g.head.ext) ? 'tmdb' : g.head.cat==='Аниме' ? 'anime' : 'tmdb'; }
  location.hash = 'add';
  if (adds.q) runSearch();
}

async function jget(url){ const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); }
/* a busy source (Shikimori allows 5 requests a second) gets one more try after a short pause */
async function jretry(url){ try { return await jget(url); } catch (e) { await new Promise(r => setTimeout(r, 700)); return jget(url); } }
const tmdbLang = () => ({uk:'uk-UA', ru:'ru-RU', en:'en-US'})[lang];

async function runSearch(){
  const q = adds.q.trim(), seq = ++addSeq;
  if (q.length < 2) { adds.res = []; adds.busy = false; adds.err = ''; drawAdd(); return; }
  adds.busy = true; adds.err = ''; drawAdd(true);
  try {
    let res;
    if (adds.src === 'anime') {
      // Shikimori hides some titles (e.g. Girls/Boys Love), so Hikka results are mixed in too
      // one source failing is not a failed search: show what the other one found
      let [d, hk] = await Promise.all([jretry(`${SHIKI}/api/animes?search=${enc(q)}&limit=16`).catch(() => null),
        PROXY ? jretry(`${PROXY}/hikka/search?q=${enc(q)}`).catch(() => null) : {}]);
      if (!d && !hk) throw new Error('search');
      res = (d||[]).map(a => ({src:'shiki', id:a.id, ext:'shiki:'+a.id, ru:a.russian||'', orig:a.name||'', ua:'',
        kind:a.kind, fmt:KIND[a.kind]||'', year:(a.aired_on||'').slice(0,4), eps:a.episodes||a.episodes_aired||0,
        img:a.image?.preview ? SHIKI + a.image.preview.replace(/\?.*$/,'') : '', big:a.image?.original ? SHIKI + a.image.original.replace(/\?.*$/,'') : ''}));
      hk = hk || {};
      const have = new Set(res.map(x => x.id));
      res.forEach(x => { const h = (hk.list||[]).find(a => a.mal_id === x.id); if (h) x.ua = h.title_ua || ''; });
      (hk.list||[]).filter(a => a.mal_id && !have.has(a.mal_id)).forEach(a => res.push({src:'hikka', id:a.mal_id, ext:'mal:'+a.mal_id,
        ru:'', ua:a.title_ua||'', orig:a.title_ja||a.title_en||'', title:a.title_ua||a.title_en||a.title_ja||'', kind:a.media_type, fmt:KIND[a.media_type]||'',
        year:String(a.year||''), eps:a.episodes_total||a.episodes_released||0, img:a.image||''}));
      // Hikka ranks better for UA/EN/romaji queries: follow its order, then the rest of Shikimori
      const rank = new Map((hk.list||[]).map((a, i) => [a.mal_id, i]));
      res = res.map((x, i) => [x, rank.has(x.id) ? rank.get(x.id) : 100 + i]).sort((a, b) => a[1] - b[1]).map(a => a[0]);
      // Hikka does not understand Russian: for a Cyrillic query, find the Japanese title on TMDB and ask Hikka with it
      if (PROXY && /[а-яё]/i.test(q)) {
        const tm = await jget(`${PROXY}/tmdb/search/multi?query=${enc(q)}&language=ru-RU&include_adult=false`).catch(() => ({}));
        const ja = (tm.results||[]).filter(x => (x.genre_ids||[]).includes(16) && x.original_language === 'ja').slice(0, 2);
        const extra = [];
        for (const x of ja) {
          const h = await jget(`${PROXY}/hikka/search?q=${enc(x.original_name || x.original_title || '')}`).catch(() => ({}));
          (h.list||[]).slice(0, 3).forEach(a => {
            if (!a.mal_id || res.some(r => r.id === a.mal_id) || extra.some(r => r.id === a.mal_id)) return;
            extra.push({src:'hikka', id:a.mal_id, ext:'mal:'+a.mal_id, ru:extra.length ? '' : (x.name || x.title || ''), ua:a.title_ua||'', orig:a.title_ja||a.title_en||'',
              title:a.title_ua||a.title_en||a.title_ja||'', kind:a.media_type, fmt:KIND[a.media_type]||'', year:String(a.year||''), eps:a.episodes_total||a.episodes_released||0, img:a.image||''});
          });
        }
        res = [...extra, ...res];
      }
    } else {
      if (!PROXY) throw new Error('noproxy');
      const d = await jretry(`${PROXY}/tmdb/search/multi?query=${enc(q)}&language=${tmdbLang()}&include_adult=false`);
      res = (d.results||[]).filter(x => x.media_type==='movie' || x.media_type==='tv').slice(0,16).map(x => ({
        src:'tmdb', id:x.id, mt:x.media_type, ext:`tmdb:${x.media_type}:${x.id}`, title:x.title||x.name||'',
        orig:x.original_title||x.original_name||'', ru:'', ua:'', fmt:x.media_type==='movie'?'Фильм':'Сериал',
        year:(x.release_date||x.first_air_date||'').slice(0,4), anim:(x.genre_ids||[]).includes(16), olang:x.original_language,
        img:x.poster_path ? 'https://image.tmdb.org/t/p/w342'+x.poster_path : ''}));
    }
    if (seq !== addSeq) return;
    adds.res = res; adds.busy = false; drawAdd();
  } catch (e) {
    if (seq !== addSeq) return;
    adds.busy = false; adds.err = e.message === 'noproxy' ? t().noProxy : t().searchErr; drawAdd();
  }
}

/* existing rows that look like this result */
function inList(x){ return rows.filter(r => (r.ext && r.ext === x.ext) || (x.orig && normT(r.orig) === normT(x.orig))); }

async function pickResult(i){
  const x = adds.res[i]; if (!x) return; adds.delArm = false;
  const p = {ua:'', ru:x.ru, orig:x.orig, ext:x.ext, img:x.img, fmt:x.fmt, season:'', part:'', status:'В планах', rating:'', link:adds.link, loading:true, src:x.src};
  p.ua = x.ua || ''; p.big = x.big || ''; if (x.src === 'hikka' && x.ru) p.ru = x.ru;
  p.cat = x.src!=='tmdb' ? 'Аниме' : x.anim ? (x.olang==='ja' ? 'Аниме' : 'Мультфильмы') : x.mt==='movie' ? 'Фильмы' : 'Сериалы';
  adds.pick = p; drawAdd(); scrollTo(0,0);
  try {
    if (x.src === 'hikka') {
      if (!p.link && !adds.fix) { const g = groups.find(g => g.rows.some(r => r.ext === x.ext)); if (g) p.link = g.k; }
    } else if (x.src === 'shiki') {
      const tasks = [];
      if (PROXY && !p.ua) tasks.push(jget(`${PROXY}/hikka/search?q=${enc(x.orig)}`).then(h => { const m = (h.list||[]).find(a => a.mal_id === x.id); if (m) p.ua = m.title_ua || ''; }).catch(()=>{}));
      if (!p.link && !adds.fix) tasks.push(jget(`${SHIKI}/api/animes/${x.id}/franchise`).then(f => {
        const ids = new Set((f.nodes||[]).map(n => 'shiki:'+n.id));
        const g = groups.find(g => g.rows.some(r => ids.has(r.ext)));
        if (g) p.link = g.k;
      }).catch(()=>{}));
      await Promise.all(tasks);
    } else {
      const [ru, uk] = await Promise.all(['ru-RU','uk-UA'].map(l => jget(`${PROXY}/tmdb/${x.mt}/${x.id}?language=${l}`).catch(()=>({}))));
      p.ru = ru.title || ru.name || ''; p.ua = uk.title || uk.name || '';
      if (x.mt === 'tv') p.nseasons = ru.number_of_seasons || uk.number_of_seasons || 0;
    }
  } catch (e) {}
  if (adds.fix) { const fx = rows.find(r => r.id == adds.fix); if (fx) ['ua','ru','orig'].forEach(k => { if (!p[k]) p[k] = fx[k] || ''; }); p.loading = false; if (adds.pick === p) drawAdd(); return; }
  if (p.link) applyLink(p);
  else if (x.kind === 'tv' || x.mt === 'tv') p.season = 1;
  p.dups = inList({ext:p.ext, orig:p.orig, season:p.season});
  p.loading = false;
  if (adds.pick === p) drawAdd();
}

function applyLink(p){
  const g = groups.find(x => x.k === p.link); if (!g) { p.link = null; return; }
  const h = g.head;
  p.own = p.own || {ua:p.ua, ru:p.ru, orig:p.orig};
  p.ua = h.ua; p.ru = h.ru; p.orig = h.orig; p.cat = h.cat;
  if (p.fmt === 'Сериал') { const mx = Math.max(0, ...g.rows.map(r => +r.season || 0)); p.season = mx + 1; }
}
function unLink(p){ if (p.own) Object.assign(p, p.own); p.link = null; p.season = p.fmt === 'Сериал' ? 1 : ''; }

function manualAdd(){
  adds.pick = {ua:'', ru:'', orig:adds.q.trim(), ext:'', img:'', fmt:'Сериал', cat:'Аниме', season:'', part:'', status:'В планах', rating:'', link:adds.link, manual:true};
  if (adds.pick.link) applyLink(adds.pick);
  drawAdd(); scrollTo(0,0);
}

function drawAdd(keepFocus){
  const L = t(), A = adds, P = A.pick;
  $('aback').innerHTML = BK + esc(P ? L.toResults : L.back);
  const lg = A.link && groups.find(g => g.k === A.link), fx = A.fix && rows.find(r => r.id == A.fix);
  if (!P) {
    const box = $('abody').querySelector('#aq');
    const html = `<div class="set"><h2>${fx ? L.fixTitle : L.addTitle}</h2>${fx ? `<p class="note">${L.fixFor}: <b>${esc(nameOf(fx))}</b></p>` : ''}${lg ? `<p class="note">${L.addTo}: <b>${esc(nameOf(lg.head))}</b></p>` : ''}
      <div class="asrc seg">${[['anime',L.srcAnime],['tmdb',L.srcTmdb]].map(([k,l]) => `<button data-src="${k}" class="${A.src===k?'on':''}">${l}</button>`).join('')}</div>
      <input id="aq" type="search" autocomplete="off" placeholder="${esc(L.addPh)}" value="${esc(A.q)}">
      <div id="ares"></div></div>`;
    if (!box) $('abody').innerHTML = html;
    else $('abody').querySelectorAll('.asrc button').forEach(b => b.classList.toggle('on', b.dataset.src === A.src));
    const res = A.busy ? `<p class="note">${L.searching}</p>` : A.err ? `<p class="note">${esc(A.err)}</p>` :
      A.q.trim().length < 2 ? `<p class="note">${L.addHint}</p>` :
      (A.res.length ? A.res.map((x,i) => { const d = inList(x).length;
        return `<button class="ar" data-pick="${i}"><span class="ai">${x.img ? `<img alt="" loading="lazy" src="${esc(x.img)}" onerror="this.remove()">` : ''}</span>
          <span class="at"><b>${esc(x.src==='shiki' ? (names==='orig' ? x.orig : x.ru || x.orig) : x.src==='hikka' ? (names==='orig' ? x.orig : names==='ru' ? x.ru || x.ua || x.orig : x.ua || x.ru || x.orig) : (x.title || x.orig))}</b>
          <small>${esc([x.src==='shiki' ? (names==='orig' ? x.ru : x.orig) : x.orig !== x.title ? x.orig : '', x.src==='hikka' ? 'Hikka' : '', L.fmt[x.fmt]||x.fmt, x.year, x.eps ? x.eps + ' ' + L.eps : ''].filter(Boolean).join(' · '))}</small></span>
          ${d ? `<span class="dupb">${L.inList}</span>` : ''}</button>`; }).join('') : `<p class="note">${L.nothing}</p>`) +
      (fx ? '' : `<button class="lnk" id="amanual">${L.manual}</button>`);
    $('ares').innerHTML = res;
    if (!keepFocus && !box) setTimeout(() => $('aq')?.focus(), 30);
    return;
  }
  if (fx) {
    const inp = (k, lab) => `<div class="fld"><label for="f-${k}">${lab}</label><input id="f-${k}" data-f="${k}" value="${esc(P[k])}"></div>`;
    $('abody').innerHTML = `<div class="addf">
      <div class="ph">${P.img ? `<img alt="" src="${esc(P.img)}" onerror="this.remove()">` : ''}<i>${esc((P.ru||P.orig||P.ua||'?').slice(0,1))}</i></div>
      <div class="set"><h2>${esc(P.ru || P.orig || P.ua)}</h2>${P.loading ? `<p class="note">${L.loadingNames}</p>` : ''}
      ${(() => { const fg = groups.find(x => x.rows.some(r => r.id == A.fix)), d = [...new Set(inList(P).filter(r => !fg || !fg.rows.includes(r)).map(r => groups.find(g => g.rows.includes(r))))].filter(Boolean);
        return d.length ? `<div class="warnbox">${L.dupFix}<br>${d.map(g => `<a class="btn" href="#t-${g.head.id}">${esc(nameOf(g.head))} →</a>`).join(' ')} <button class="btn del ${A.delArm ? 'arm' : ''}" id="afdel" data-to="${d[0].head.id}">${A.delArm ? L.delSure : L.delDup}</button></div>` : ''; })()}
      <div class="frow">${inp('ua', L.lua)}${inp('ru', L.lru)}${inp('orig', L.lor)}</div>
      <div class="cfm"><span>${L.fixHint}</span><button class="btn p" id="afix" ${P.loading||!(P.ua||P.ru||P.orig)?'disabled':''}>${L.save}</button><button class="btn" id="acancel">${L.cancel}</button></div>
      </div></div>`;
    return;
  }
  const g = P.link && groups.find(x => x.k === P.link);
  const inp = (k, lab) => `<div class="fld"><label for="f-${k}">${lab}</label><input id="f-${k}" data-f="${k}" value="${esc(P[k])}" ${g && ['ua','ru','orig'].includes(k) ? 'disabled' : ''}></div>`;
  $('abody').innerHTML = `<div class="addf">
    <div class="ph">${P.img ? `<img alt="" src="${esc(P.img)}" onerror="this.remove()">` : ''}<i>${esc((P.ru||P.orig||P.ua||'?').slice(0,1))}</i></div>
    <div class="set"><h2>${esc(P.ru || P.orig || P.ua || L.newTitle)}</h2>
    ${P.loading ? `<p class="note">${L.loadingNames}</p>` : ''}
    ${P.dups?.length ? `<div class="warnbox">${L.dupWarn}<br>${[...new Set(P.dups.map(r => groups.find(g => g.rows.includes(r))))].filter(Boolean).map(g => `<a class="btn" href="#t-${g.head.id}">${esc(nameOf(g.head))} →</a>`).join(' ')}</div>` : ''}
    ${g ? `<div class="linkb">${L.linkedTo} <b>${esc(nameOf(g.head))}</b> <button class="lnk" id="aunlink">${L.unlink}</button></div>` : ''}
    <div class="frow">${inp('ua', L.lua)}${inp('ru', L.lru)}${inp('orig', L.lor)}</div>
    <div class="frow">
      <div class="fld"><label for="f-cat">${L.catL}</label><select id="f-cat" data-f="cat">${CATS.map(c => `<option value="${c}" ${c===P.cat?'selected':''}>${L.cat[c]}</option>`).join('')}</select></div>
      <div class="fld"><label for="f-fmt">${L.fmtL}</label><select id="f-fmt" data-f="fmt">${FORMATS.concat(FORMATS.includes(P.fmt)||!P.fmt?[]:[P.fmt]).map(c => `<option value="${c}" ${c===P.fmt?'selected':''}>${L.fmt[c]||c}</option>`).join('')}</select></div>
      <div class="fld"><label for="f-season">${L.season}</label><input id="f-season" data-f="season" value="${esc(P.season)}" inputmode="numeric" placeholder="1 / 1-3 / 1,3">
        <p>${P.nseasons>1?`${L.allSeasonsOf} ${P.nseasons}. <button class="lnk" id="aall">${L.allSeasons}</button>`:L.seasonHint}</p></div>${inp('part', L.partL)}
    </div>
    <div class="lab">${L.stl}</div><div class="sts">${STATUSES.map(s => `<button data-ast="${s}" style="--sc:${SC[s]}" class="${P.status===s?'on':''}">${L.st[s]}</button>`).join('')}</div>
    <div class="lab">${L.rtl}</div><div class="rate">${[1,2,3,4,5,6,7,8,9,10].map(n => `<button data-ar="${n}" class="${+P.rating===n?'on':''}">${n}</button>`).join('')}<button data-ar="" aria-label="clear">✕</button></div>
    <div class="lab">${L.note}</div><textarea class="nt" id="f-note" data-f="note" rows="2" maxlength="500" placeholder="${esc(L.notePh)}">${esc(P.note||'')}</textarea>
    <div class="cfm"><span>${P.manual ? L.manualHint : L.addReady}</span><button class="btn p" id="ago" ${P.loading||!(P.ua||P.ru||P.orig)?'disabled':''}>${L.addBtn}</button><button class="btn" id="acancel">${L.cancel}</button></div>
    </div></div>`;
  ['f-cat','f-fmt'].forEach(id => dd($(id)));
}

function parseSeasons(v){
  v = String(v ?? '').replace(/\s/g, '');
  if (!v) return [''];
  const out = [];
  for (const part of v.split(',')) {
    const m = /^(\d+)(?:[-–](\d+))?$/.exec(part); if (!m) return null;
    const a = +m[1], b = m[2] ? +m[2] : a; if (b < a || b - a > 50) return null;
    for (let i = a; i <= b; i++) if (!out.includes(i)) out.push(i);
  }
  return out;
}

async function commitAdd(){
  const P = adds.pick; if (!P || adds.busy) return;
  adds.busy = true; $('ago').disabled = true;
  try {
    const seasons = parseSeasons(P.season); if (!seasons) { toast(t().badSeason, 3000); adds.busy = false; $('ago').disabled = false; return; }
    let next = Math.max(0, ...rows.map(r => +r.id || 0), ...tracks.map(x => +x.tid || 0)) + 1; // never the number of a deleted entry whose tracks are still there const first = next;
    // every entry keeps its own ID; the «Франшиза» column ties it to the title it was added to
    const ext = P.ext || '', fr = P.link && P.link !== ext ? P.link : '';
    const vals = seasons.map(sn => ({id:next++, ua:P.ua, ru:P.ru, orig:P.orig, season:sn, part:seasons.length>1?'':P.part, fmt:P.fmt, cat:P.cat,
      status:P.status, rating:P.rating===''?'':+P.rating, changed:fmtDt(Date.now()), note:String(P.note||'').trim(), ext, img:/^(tmdb|mal):/.test(ext) || !ext ? (P.img || '') : P.big && !/\/system\/animes\//.test(P.big) ? P.big : '', fr}));
    if (vals[0].img && !('img' in cols)) await addColumn('img');
    if (fr && !('fr' in cols)) await addColumn('fr');
    const width = Math.max(...Object.values(cols)) + 1;
    const out = vals.map(val => { const row = Array(width).fill(''); Object.keys(val).forEach(k => { if (k in cols) row[cols[k]] = val[k]; }); return row; });
    await api(`${SH}/${sid}/values/${enc("'Список'!A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {method:'POST', body:JSON.stringify({values:out})});
    await loadAll(); renderTabs();
    adds.busy = false; toast(t().added);
    location.hash = 't-' + first;
  } catch (e) { console.error(e); adds.busy = false; toast(t().saveErr, 4000); drawAdd(); }
}

$('aback').onclick = () => { if (adds.pick) { adds.pick = null; $('abody').innerHTML = ''; drawAdd(); } else if (adds.fix) location.hash = 't-' + adds.fix; else goList(); };
async function commitFix(){
  const P = adds.pick, id = adds.fix, g = groups.find(x => x.rows.some(r => r.id == id)); if (!P || !g || adds.busy) return;
  adds.busy = true; $('afix').disabled = true;
  await fixTitle(g, {ua:P.ua.trim(), ru:P.ru.trim(), orig:P.orig.trim()}, {id, ext:P.ext, img:/^(tmdb|mal):/.test(P.ext) ? P.img : P.big && !/\/system\/animes\//.test(P.big) ? P.big : ''});
  adds.busy = false; adds.fix = null; location.hash = 't-' + id;
}
$('abody').addEventListener('input', e => {
  if (e.target.id === 'aq') { adds.q = e.target.value; clearTimeout(addTimer); addTimer = setTimeout(runSearch, 350); return; }
  const f = e.target.dataset.f; if (f && adds.pick) { adds.pick[f] = e.target.value; if (f==='orig'||f==='ru'||f==='ua') ($('ago')||$('afix')).disabled = !(adds.pick.ua||adds.pick.ru||adds.pick.orig); }
});
$('abody').addEventListener('change', e => { const f = e.target.dataset.f; if (f && adds.pick) adds.pick[f] = e.target.value; });
$('abody').addEventListener('click', e => {
  const s = e.target.closest('[data-src]'); if (s) { adds.src = s.dataset.src; adds.res = []; drawAdd(true); runSearch(); return; }
  const p = e.target.closest('[data-pick]'); if (p) { pickResult(+p.dataset.pick); return; }
  if (e.target.id === 'amanual') { manualAdd(); return; }
  const st = e.target.closest('[data-ast]'); if (st) { adds.pick.status = st.dataset.ast; drawAdd(); return; }
  const r = e.target.closest('[data-ar]'); if (r) { adds.pick.rating = r.dataset.ar; drawAdd(); return; }
  if (e.target.id === 'aunlink') { unLink(adds.pick); drawAdd(); return; }
  if (e.target.id === 'aall') { adds.pick.season = '1-' + adds.pick.nseasons; drawAdd(); return; }
  if (e.target.id === 'ago') { commitAdd(); return; }
  if (e.target.id === 'afix') { commitFix(); return; }
  if (e.target.id === 'afdel') { if (!adds.delArm) { adds.delArm = true; drawAdd(); return; }
    const id = adds.fix, to = e.target.dataset.to; adds.delArm = false; adds.fix = null; adds.pick = null;
    removeRow(id); saveQ.then(() => { location.hash = 't-' + to; }); return; }
  if (e.target.id === 'acancel') { adds.pick = null; $('abody').innerHTML = ''; drawAdd(); }
});
