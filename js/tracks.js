// MyWatchlist: tracks (OP / ED / OST): AnimeThemes, the title page block, manual add / edit / delete
'use strict';
const AT = 'https://graphql.animethemes.moe/';
const TR_TYPES = ['OP', 'ED', 'OST', 'Insert'];
/* the MyAnimeList number: Shikimori uses the same one, Hikka entries keep it as mal:ID */
const malOf = r => shikiId(r) || +((/^mal:(\d+)$/.exec(r.ext || '') || [])[1] || 0);
/* only an entry with an ID of its own gets themes: seasons that still share one would all get the first season's */
const trOwn = r => !!malOf(r) && rows.filter(x => x.ext === r.ext).length === 1;
const trNorm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const trOf = id => tracks.filter(x => x.tid == id).sort((a, b) => TR_TYPES.indexOf(a.type) - TR_TYPES.indexOf(b.type) || (+a.num || 0) - (+b.num || 0));

/* OP / ED from AnimeThemes (GraphQL: the old JSON API answers 503 to everyone), kept in this browser for a week */
const atCache = store.get('at', {});
const AT_Q = 'query($ids:[Int!]){findAnimeByExternalSite(site:MAL,id:$ids){slug resources{nodes{site externalId}} animethemes{type sequence slug song{title{romaji} performances{alias artist{name{main}}}} animethemeentries{videos{nodes{link}}}}}}';
async function atFetch(ids){ // many anime in one request; one with no themes gets an empty list
  const r = await fetch(AT, {method:'POST', headers:{'Content-Type':'application/json', Accept:'application/json'}, body:JSON.stringify({query:AT_Q, variables:{ids}})});
  if (!r.ok) throw new Error(r.status);
  const d = await r.json(); if (d.errors && !d.data) throw new Error(d.errors[0].message);
  const got = {}, slugs = {}; ids.forEach(id => { got[id] = []; });
  (d.data.findAnimeByExternalSite || []).forEach(a => {
    const mal = ((a.resources && a.resources.nodes) || []).filter(x => x.site === 'MAL').map(x => x.externalId).find(x => x in got);
    if (!mal) return; slugs[mal] = a.slug;
    const list = got[mal], seen = new Set(list.map(x => x.type + x.num));
    (a.animethemes || []).forEach(t => {
      if (t.type !== 'OP' && t.type !== 'ED') return;
      const num = t.sequence || 1, key = t.type + num; if (seen.has(key)) return; seen.add(key); // one per OP 1, ED 2 …: other versions are left out
      const s = t.song || {}, vs = (t.animethemeentries || []).flatMap(e => ((e.videos && e.videos.nodes) || []).map(v => v.link)).filter(Boolean), v = {link:vs[0]};
      list.push({type:t.type, num, title:(s.title && s.title.romaji) || '', artist:(s.performances || []).map(p => p.alias || (p.artist && p.artist.name && p.artist.name.main)).filter(Boolean).join(', '),
        link:a.slug && t.slug ? `https://animethemes.moe/anime/${a.slug}/${t.slug}` : '', video:v.link || '', alts:vs.slice(1, 4)});
    });
  });
  Object.entries(got).forEach(([id, list]) => { atCache[id] = {t:Date.now(), list, slug:slugs[id] || ''}; }); store.set('at', atCache);
  return got;
}
const atFresh = mal => { const c = atCache[mal]; return c && Date.now() - c.t < 7 * 864e5; };
async function atThemes(mal){ if (!atFresh(mal)) await atFetch([mal]); return atCache[mal].list; }
const atSlug = mal => (atCache[mal] && atCache[mal].slug) || '';
/* the video of a saved track, if AnimeThemes gave one */
const trAlts = x => { for (const c of Object.values(atCache)) for (const y of c.list || []) if (y.link === x.link) return y.alts || []; return []; };
const trVideo = x => { const m = /^https:\/\/animethemes\.moe\/anime\/([^/]+)\/([^/?#]+)/.exec(x.link || ''); if (!m) return '';
  for (const c of Object.values(atCache)) for (const y of c.list || []) if (y.link === x.link) return y.video; return ''; };

/* compare the saved tracks of one entry with AnimeThemes: what to fix, what to add, which rows are duplicates */
function trPlan(id, list, slug){
  const used = new Set(), fix = [], add = [], dup = [];
  // tracks of another anime (left from an entry that was deleted, whose number this one got): AnimeThemes links show it
  if (slug) trOf(id).forEach(x => { const m = /^https:\/\/animethemes\.moe\/anime\/([^/]+)\//.exec(x.link || ''); if (m && m[1] !== slug) { used.add(x); dup.push(x); } });
  const mine = trOf(id).filter(x => !used.has(x));
  for (const a of list) {
    let m = mine.find(x => !used.has(x) && x.type === a.type && +x.num === +a.num);
    if (!m && a.title) m = mine.find(x => !used.has(x) && x.type === a.type && trNorm(x.title) && trNorm(x.title) === trNorm(a.title));
    if (!m) { add.push(a); continue; }
    used.add(m);
    if (String(m.num) !== String(a.num) || (a.title && m.title !== a.title) || (a.artist && m.artist !== a.artist) || (a.link && !m.link))
      fix.push({row:m, to:{type:a.type, num:a.num, title:a.title || m.title, artist:a.artist || m.artist, link:m.link || a.link}});
    // the same song written down more than once
    mine.filter(x => !used.has(x) && x.type === a.type && (+x.num === +a.num || (trNorm(x.title) && trNorm(x.title) === trNorm(a.title)))).forEach(x => { used.add(x); dup.push(x); });
  }
  return {fix, add, dup, rest:mine.filter(x => !used.has(x))};
}

/* ---------- writing to «Треки» ---------- */
const trRow = (tid, x) => { const w = Math.max(...Object.values(tcols)) + 1, row = Array(w).fill('');
  const v = {tid, type:x.type, num:x.num, artist:x.artist || '', title:x.title || '', link:x.link || ''};
  Object.keys(v).forEach(k => { if (k in tcols) row[tcols[k]] = v[k]; }); return row; };
async function trAppend(items){ // [{tid, x}]
  if (!items.length) return;
  await api(`${SH}/${sid}/values/${enc("'Треки'!A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {method:'POST', body:JSON.stringify({values:items.map(i => trRow(i.tid, i.x))})});
}
async function trUpdate(items){ // [{row, x, tid?}]: tid moves the track to another entry
  const data = items.map(i => ({range:`'Треки'!A${i.row._row}`, values:[trRow(i.tid ?? i.row.tid, i.x)]}));
  for (let i = 0; i < data.length; i += 400) await api(`${SH}/${sid}/values:batchUpdate`, {method:'POST', body:JSON.stringify({valueInputOption:'RAW', data:data.slice(i, i + 400)})});
}
async function trClear(list){ // rows to remove: cleared, the empty row is skipped when the sheet is read
  if (!list.length) return;
  await api(`${SH}/${sid}/values:batchClear`, {method:'POST', body:JSON.stringify({ranges:list.map(x => `'Треки'!A${x._row}:Z${x._row}`)})});
}

/* ---------- title page: add missing OP / ED by themselves ---------- */
const trTried = new Set(), trFail = new Set();
async function autoTracks(r){
  if (!trOwn(r) || trTried.has(r.id)) return false; trTried.add(r.id);
  try {
    const list = await atThemes(malOf(r)), slug = atSlug(malOf(r)), p = trPlan(r.id, list, slug);
    const wrong = p.dup.filter(x => (/^https:\/\/animethemes\.moe\/anime\/([^/]+)\//.exec(x.link) || [])[1] !== slug && /animethemes\.moe/.test(x.link));
    if (!p.add.length && !wrong.length) return false;
    await trClear(wrong); await trAppend(p.add.map(x => ({tid:r.id, x}))); await loadAll(); return true;
  } catch (e) { console.warn('tracks', e); trFail.add(r.id); return false; } // a failed try is repeated on the next visit
}

/* ---------- title page block ---------- */
let trEd = null, trPlay = ''; // trEd: {id: track row or 'new', v: values}
function trBlock(sel){
  if (trEd && (trEd.id === 'new' ? trEd.tid : trEd.id.tid) != sel.id) trEd = null; // another entry was picked
  const L = t(), list = trOf(sel.id), q = x => encodeURIComponent([x.artist, x.title].filter(Boolean).join(' '));
  const form = (v, isNew) => `<div class="trf">
    <div class="frow"><div class="fld"><label>${L.trType}</label><select data-tf="type">${TR_TYPES.map(x => `<option ${x === v.type ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="fld"><label>${L.trNum}</label><input data-tf="num" inputmode="numeric" value="${esc(v.num)}"></div></div>
    <div class="fld"><label>${L.trTitle}</label><input data-tf="title" value="${esc(v.title)}"></div>
    <div class="fld"><label>${L.trArtist}</label><input data-tf="artist" value="${esc(v.artist)}"></div>
    <div class="fld"><label>${L.trLink}</label><input data-tf="link" placeholder="https://…" value="${esc(v.link)}"></div>
    <div class="cfm"><button class="btn p" data-trsave="1">${L.save}</button><button class="btn" data-trx="1">${L.cancel}</button>${isNew ? '' : `<button class="btn del" data-trdel="1">${L.trDel}</button>`}</div></div>`;
  const item = x => {
    if (trEd && trEd.id === x) return form(trEd.v, false);
    const vid = trVideo(x), key = x._row;
    return `<div class="tr"><span class="ty">${esc([x.type, x.num].filter(Boolean).join(' ') || '♪')}</span>
      <span class="nm">${esc(x.title || x.artist || '')}${x.title && x.artist ? `<small>${esc(x.artist)}</small>` : ''}</span>
      ${vid ? `<button class="trb" data-trplay="${key}">▶ ${L.trPlay}</button>` : x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${/animethemes\.moe/.test(x.link) ? 'AnimeThemes' : L.trLink}</a>` : ''}
      <a href="https://www.youtube.com/results?search_query=${q(x)}" target="_blank" rel="noopener">YouTube</a>
      <a href="https://open.spotify.com/search/${q(x)}" target="_blank" rel="noopener">Spotify</a>
      <button class="trb ic" data-tred="${key}" aria-label="${esc(L.edit)}">✎</button>
      ${trPlay === String(key) && vid ? `<video class="trv" src="${esc(vid)}" data-alts="${esc(trAlts(x).join(' '))}" data-page="${esc(x.link)}" controls playsinline preload="metadata"></video>` : ''}</div>`;
  };
  return `<div class="ht"><h3>${L.tracks}</h3>${list.length ? list.map(item).join('') : `<p class="note">${trOwn(sel) && !trTried.has(sel.id) ? L.trLoading : L.tracksNone}</p>`}
    ${trEd && trEd.id === 'new' ? form(trEd.v, true) : `<button class="btn trn" data-trnew="1">${L.trAdd}</button>`}</div>`;
}
$('pbody').addEventListener('click', async e => {
  const el = e.target.closest('[data-trplay],[data-tred],[data-trnew],[data-trx],[data-trsave],[data-trdel]'); if (!el) return;
  e.stopPropagation();
  const sel = cur && (cur.rows.find(r => r.id == selId) || cur.rows[0]); if (!sel) return;
  const byRow = k => tracks.find(x => String(x._row) === String(k));
  if (el.dataset.trplay) { trPlay = trPlay === el.dataset.trplay ? '' : el.dataset.trplay; drawPage(); trVol(); return; }
  if (el.dataset.tred) { const x = byRow(el.dataset.tred); if (x) { trEd = {id:x, v:{type:x.type, num:x.num, title:x.title, artist:x.artist, link:x.link}}; drawPage(); } return; }
  if (el.dataset.trnew) { const n = trOf(sel.id).filter(x => x.type === 'OP').length; trEd = {id:'new', tid:sel.id, v:{type:'OP', num:n + 1, title:'', artist:'', link:''}}; drawPage(); return; }
  if (el.dataset.trx) { trEd = null; drawPage(); return; }
  if (!trEd) return;
  const box = el.closest('.trf'); box.querySelectorAll('[data-tf]').forEach(f => { trEd.v[f.dataset.tf] = f.value.trim(); });
  const v = trEd.v;
  if (el.dataset.trsave && !v.title && !v.artist) { toast(t().trNeed, 3000); return; }
  if (v.link && !/^https?:\/\//.test(v.link)) { toast(t().trBadLink, 3000); return; }
  el.disabled = true;
  try {
    if (el.dataset.trdel) await trClear([trEd.id]);
    else if (trEd.id === 'new') await trAppend([{tid:sel.id, x:{...v, num:v.num === '' ? '' : +v.num || v.num}}]);
    else await trUpdate([{row:trEd.id, x:{...v, num:v.num === '' ? '' : +v.num || v.num}}]);
    trEd = null; await loadAll(); cur = groups.find(g => g.rows.some(r => r.id == sel.id)) || cur; drawPage(); toast(t().saved);
  } catch (err) { console.error(err); el.disabled = false; toast(t().saveErr, 4000); }
}, true);

/* the player keeps the sound level from one video to the next */
function trVol(){ const v = document.querySelector('video.trv'); if (!v) return; const s = store.get('vol', null);
  if (s) { v.volume = s.v; v.muted = s.m; } }
document.addEventListener('volumechange', e => { if (e.target.matches && e.target.matches('video.trv')) store.set('vol', {v:e.target.volume, m:e.target.muted}); }, true);

/* AnimeThemes' video server sometimes answers 503: try another copy of the same video, then point to the site */
document.addEventListener('error', e => { const v = e.target; if (!v.matches || !v.matches('video.trv')) return;
  const alts = (v.dataset.alts || '').split(' ').filter(Boolean);
  if (alts.length) { const t0 = v.currentTime; v.dataset.alts = alts.slice(1).join(' '); v.src = alts[0]; v.addEventListener('loadedmetadata', () => { if (t0) v.currentTime = t0; }, {once:true}); return; }
  if (v.nextElementSibling && v.nextElementSibling.classList.contains('trerr')) return;
  v.insertAdjacentHTML('afterend', `<p class="note trerr">${esc(t().trVidErr)} <a href="${esc(v.dataset.page)}" target="_blank" rel="noopener">AnimeThemes ↗</a></p>`);
}, true);
