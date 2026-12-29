// MyWatchlist: tracks (OP / ED / OST): AnimeThemes, the title page block, manual add / edit / delete
'use strict';
const AT = 'https://graphql.animethemes.moe/';
const TR_TYPES = ['OP', 'ED', 'OST', 'Insert'];
/* the MyAnimeList number: Shikimori uses the same one, Hikka entries keep it as mal:ID */
const malOf = r => shikiId(r) || +((/^mal:(\d+)$/.exec(r.ext || '') || [])[1] || 0);
/* only an entry with an ID of its own gets themes: seasons that still share one would all get the first season's */
const trOwn = r => !!malOf(r) && rows.filter(x => x.ext === r.ext).length === 1;
/* a song's name without its version note: "TOP -Japanese ver.-", "Song (TV Size)", "Song ~Yui final ver.~" are all the same song */
const trBare = s => trNorm(String(s || '').replace(/\s+-[^-]{2,40}-\s*$/, ' ').replace(/\s*[(\[~～][^)\]~～]*[)\]~～]\s*/g, ' '));
const trNorm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const trOf = id => tracks.filter(x => x.tid == id).sort((a, b) => TR_TYPES.indexOf(a.type) - TR_TYPES.indexOf(b.type) || (+a.num || 0) - (+b.num || 0));

/* OP / ED from AnimeThemes (GraphQL: the old JSON API answers 503 to everyone), kept in this browser for a week */
const atCache = store.get('at3', {}); // at3: one version per song
const AT_Q = 'query($ids:[Int!]){findAnimeByExternalSite(site:MAL,id:$ids){slug resources{nodes{site externalId}} animethemes{type sequence slug song{title{romaji} performances{alias artist{name{main}}}}}}}';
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
      if (!['OP', 'ED', 'IN'].includes(t.type)) return;
      const type = t.type === 'IN' ? 'Insert' : t.type, num = t.sequence || 1, key = type + num, tk = type + '|' + trNorm(t.song && t.song.title && t.song.title.romaji);
      if (tk.length > type.length + 1 && seen.has(tk)) return; seen.add(tk); // one version of a song: the first singer's if (seen.has(key)) return; seen.add(key); // one per OP 1, ED 2 …: other versions are left out
      const s = t.song || {};
      list.push({type, num, title:(s.title && s.title.romaji) || '', artist:(s.performances || []).map(p => p.alias || (p.artist && p.artist.name && p.artist.name.main)).filter(Boolean).join(', '),
        link:a.slug && t.slug ? `https://animethemes.moe/anime/${a.slug}/${t.slug}` : ''});
    });
  });
  Object.entries(got).forEach(([id, list]) => { atCache[id] = {t:Date.now(), list, slug:slugs[id] || ''}; }); store.set('at3', atCache);
  return got;
}
const atFresh = mal => { const c = atCache[mal]; return c && Date.now() - c.t < 7 * 864e5; };
async function atThemes(mal){ if (!atFresh(mal)) await atFetch([mal]); return atCache[mal].list; }
const atSlug = mal => (atCache[mal] && atCache[mal].slug) || '';
/* compare the saved tracks of one entry with AnimeThemes: what to fix, what to add, which rows are duplicates */
function trPlan(id, list, slug){
  const used = new Set(), fix = [], add = [], dup = [];
  // tracks of another anime (left from an entry that was deleted, whose number this one got): AnimeThemes links show it
  if (slug) trOf(id).forEach(x => { const m = /^https:\/\/animethemes\.moe\/anime\/([^/]+)\//.exec(x.link || ''); if (m && m[1] !== slug) { used.add(x); dup.push(x); } });
  const mine = trOf(id).filter(x => !used.has(x));
  const T = x => trNorm(x.title), A = x => trNorm(String(x.artist || '').split(',')[0]);
  const artOk = (x, a) => !A(x) || !A(a) || A(x) === A(a);
  // pass 1: the same song (title and artist) wherever it is numbered; pass 2: the same number; pass 3: the same title with no artist against it
  const pairs = new Map();
  const pass = test => list.forEach(a => { if (pairs.has(a)) return; const m = mine.find(x => !used.has(x) && x.type === a.type && test(x, a)); if (m) { used.add(m); pairs.set(a, m); } });
  pass((x, a) => T(x) && T(x) === T(a) && A(x) && A(x) === A(a));
  pass((x, a) => +x.num === +a.num && (!T(x) || T(x) === T(a) || artOk(x, a)));
  pass((x, a) => T(x) && T(x) === T(a) && artOk(x, a));
  pass((x, a) => trBare(x.title) && trBare(x.title) === trBare(a.title)); // another singer's or language version of the song: becomes the one kept
  for (const a of list) {
    const m = pairs.get(a);
    if (!m) { add.push(a); continue; }
    if (String(m.num) !== String(a.num) || (a.title && m.title !== a.title) || (a.artist && m.artist !== a.artist) || (a.link && !m.link))
      fix.push({row:m, to:{type:a.type, num:a.num, title:a.title || m.title, artist:a.artist || m.artist, link:m.link || a.link}});
  }
  // the same song written down more than once
  // the same song written down more than once, other singers' versions included: one version is kept
  for (const [a, m] of pairs) mine.filter(x => !used.has(x) && x.type === a.type && trBare(x.title) && (trBare(x.title) === trBare(m.title) || trBare(x.title) === trBare(a.title))).forEach(x => { used.add(x); dup.push(x); });
  return {fix, add, dup, rest:mine.filter(x => !used.has(x))};
}

/* other singers' versions of a song in one entry: the lowest number is kept, the rest are extra */
function trExtra(list){
  const first = new Map(), extra = [];
  const at = x => /animethemes\.moe/.test(x.link || '') ? 0 : 1; // the AnimeThemes name is kept when numbers are equal
  [...list].sort((a, b) => (+a.num || 0) - (+b.num || 0) || at(a) - at(b)).forEach(x => { const t0 = trBare(x.title); if (!t0) return; const k = x.tid + '|' + x.type + '|' + t0;
    if (first.has(k)) extra.push(x); else first.set(k, x); });
  return extra;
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
    const copy = x => ['type', 'num', 'title', 'artist'].map(k => trNorm(x[k])).join('|'), firsts = new Map();
    trOf(r.id).forEach(x => { if (!firsts.has(copy(x))) firsts.set(copy(x), x); });
    const same = trOf(r.id).filter(x => firsts.get(copy(x)) !== x); // exact copies are removed by themselves
    const wrong = [...new Set([...same, ...p.dup.filter(x => /animethemes\.moe/.test(x.link)), ...trExtra(trOf(r.id))])]; // copies, other versions and other anime's tracks that were added by themselves
    if (!p.add.length && !wrong.length) return false;
    await trClear(wrong); await trAppend(p.add.map(x => ({tid:r.id, x}))); await loadAll(); return true;
  } catch (e) { console.warn('tracks', e); trFail.add(r.id); return false; } // a failed try is repeated on the next visit
}

/* ---------- title page block ---------- */
let trEd = null; // {id: track row or 'new', v: values}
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
    const key = x._row;
    return `<div class="tr"><span class="ty">${esc([x.type, x.num].filter(Boolean).join(' ') || '♪')}</span>
      <span class="nm">${esc(x.title || x.artist || '')}${x.title && x.artist ? `<small>${esc(x.artist)}</small>` : ''}</span>
      ${dzOf(x) ? `<button class="trb${dzPlaying === 'd' + dzOf(x) ? ' on' : ''}" data-dzt="${dzOf(x)}" aria-label="${esc(L.ostPrev)}">${dzPlaying === 'd' + dzOf(x) ? '❚❚' : '▶'} 30s</button>` : x.title && dzMatch[dzKey(x)] === 0 ? `<button class="trb ic2" data-dzpick="${key}" title="${esc(L.dzPickT)}">▶?</button>` : ''}${dzId(x.link) ? '' : x.link && !/animethemes\.moe/.test(x.link) ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${L.trLink}</a>` : ''}
      <a href="https://www.youtube.com/results?search_query=${q(x)}" target="_blank" rel="noopener">YouTube</a>
      <a href="https://open.spotify.com/search/${q(x)}" target="_blank" rel="noopener">Spotify</a>
      <button class="trb ic" data-tred="${key}" aria-label="${esc(L.edit)}">✎</button>${dzPick && dzPick.row == key ? dzCands(x, 'pg') : ''}</div>`;
  };
  return `<div class="ht"><h3>${L.tracks}</h3>${list.length ? list.map(item).join('') : `<p class="note">${trOwn(sel) && !trTried.has(sel.id) ? L.trLoading : L.tracksNone}</p>`}
    ${trEd && trEd.id === 'new' ? form(trEd.v, true) : `<div class="acts trn"><button class="btn" data-trnew="1">${L.trAdd}</button></div>`}</div>`;
}
$('pbody').addEventListener('click', async e => {
  const el = e.target.closest('[data-ost],[data-ostq],[data-osta],[data-ostback],[data-ostx],[data-ostadd],[data-dz],[data-dzt],[data-tred],[data-trnew],[data-trx],[data-trsave],[data-trdel]'); if (!el) return;
  e.stopPropagation();
  const sel = cur && (cur.rows.find(r => r.id == selId) || cur.rows[0]); if (!sel) return;
  const byRow = k => tracks.find(x => String(x._row) === String(k));
  if (await ostClick(el, sel)) return;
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


/* ---------- soundtracks: Deezer albums with 30-second previews ---------- */
const dzId = l => +((/^https:\/\/www\.deezer\.com\/(?:\w+\/)?track\/(\d+)/.exec(l || '') || [])[1] || 0);
let dzN = 0;
function dz(path, params = {}){ // Deezer's API has no CORS: JSONP
  return new Promise((ok, bad) => {
    const cb = 'dzcb' + (++dzN), sc = document.createElement('script');
    const u = new URL('https://api.deezer.com' + path); Object.entries({...params, output:'jsonp', callback:cb}).forEach(([k, v]) => u.searchParams.set(k, v));
    const done = () => { delete window[cb]; sc.remove(); clearTimeout(tm); };
    const tm = setTimeout(() => { done(); bad(new Error('timeout')); }, 12000);
    window[cb] = d => { done(); d && d.error ? bad(new Error(d.error.message)) : ok(d); };
    sc.onerror = () => { done(); bad(new Error('network')); };
    sc.src = u.href; document.head.appendChild(sc);
  });
}
let ost = null, dzPlaying = ''; // ost: {tid, q, albums, album, tracks, sel:Set, busy, err}
const dzAudio = new Audio(); dzAudio.preload = 'none';
{ const v = store.get('vol', null); if (v) { dzAudio.volume = v.v; dzAudio.muted = v.m; } }
dzAudio.addEventListener('volumechange', () => store.set('vol', {v:dzAudio.volume, m:dzAudio.muted}));
dzAudio.addEventListener('ended', () => { dzPlaying = ''; dzRedraw(); });
function dzStop(){ dzAudio.pause(); dzPlaying = ''; }
const dzRedraw = () => (document.body.classList.contains('lk') ? drawLink() : cur && drawPage());
async function dzPlay(key, url){
  if (dzPlaying === key) { dzStop(); dzRedraw(); return; }
  dzAudio.src = url; dzPlaying = key; dzRedraw();
  try { await dzAudio.play(); } catch (e) { dzPlaying = ''; dzRedraw(); toast(t().ostNoPrev, 3000); }
}
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/* names to search by: English from Shikimori when there is one, then the original */
async function ostQuery(r){
  let en = '';
  const id = shikiId(r);
  if (id) try { const a = await jget(`https://shikimori.io/api/animes/${id}`); en = (a.english || [])[0] || ''; } catch (e) {}
  return [en, String(r.orig || '').split(' / ')[0], r.ru].filter(Boolean);
}
async function ostSearch(qs){
  const seen = new Map();
  for (const q of qs) {
    for (const qq of [q + ' original soundtrack', q]) {
      try { const d = await dz('/search/album', {q:qq, limit:25}); (d.data || []).forEach(a => { if (!seen.has(a.id)) seen.set(a.id, a); }); } catch (e) { console.warn('deezer', e); }
    }
    if ([...seen.values()].some(a => a.nb_tracks >= 8)) break;
  }
  const off = a => /original|soundtrack|ost|サウンドトラック/i.test(a.title) ? 0 : 1;
  return [...seen.values()].filter(a => a.nb_tracks >= 3).sort((a, b) => off(a) - off(b) || b.nb_tracks - a.nb_tracks).slice(0, 12);
}
async function ostLoad(sel, qs){
  ost.busy = true; ost.err = false; ost.album = null; drawPage();
  try { ost.albums = await ostSearch(qs); } catch (e) { ost.err = true; ost.albums = []; }
  ost.busy = false; drawPage();
}
function ostPanel(sel){
  const L = t(), o = ost, q = x => encodeURIComponent([x.artist && x.artist.name, x.title].filter(Boolean).join(' '));
  const head = `<div class="ostbar"><input id="ost-q" value="${esc(o.q)}" placeholder="${esc(L.ostPh)}"><button class="btn" data-ostq="1">${L.ostSearch}</button><button class="btn" data-ostx="1">${L.cancel}</button></div>`;
  let body = '';
  if (o.busy) body = `<p class="note">${L.ostBusy}</p>`;
  else if (o.album) {
    const mine = new Set(trOf(sel.id).map(x => dzId(x.link)).filter(Boolean));
    body = `<div class="ostalb"><button class="btn" data-ostback="1">‹ ${L.ostAlbums}</button><b>${esc(o.album.title)}</b> <small>${esc(o.album.artist.name)}</small></div>
      ${(o.tracks || []).map(x => { const k = 'p' + x.id, has = mine.has(x.id);
        return `<div class="tr ostt"><input type="checkbox" data-ostc="${x.id}" ${o.sel.has(x.id) || has ? 'checked' : ''} ${has ? 'disabled' : ''}>
          <button class="trb${dzPlaying === k ? ' on' : ''}" data-dz="${x.id}" ${x.preview ? '' : 'disabled'}>${dzPlaying === k ? '❚❚' : '▶'}</button>
          <span class="nm">${esc(x.title)}<small>${esc(x.artist.name)} · ${mmss(x.duration)}</small></span>
          <a href="https://www.youtube.com/results?search_query=${q(x)}" target="_blank" rel="noopener">YouTube</a>
          <a href="https://open.spotify.com/search/${q(x)}" target="_blank" rel="noopener">Spotify</a></div>`; }).join('')}
      <div class="cfm"><span>${L.ostHint}</span><button class="btn p" data-ostadd="1" ${o.sel.size ? '' : 'disabled'}>${L.ostAdd(o.sel.size)}</button></div>`;
  } else if (o.albums) body = o.albums.length ? `<div class="ostl">${o.albums.map((a, i) => `<button class="osta" data-osta="${i}"><img src="${esc(a.cover_medium || '')}" alt="" loading="lazy"><span><b>${esc(a.title)}</b><small>${esc(a.artist.name)} · ${L.ostN(a.nb_tracks)}</small></span></button>`).join('')}</div>`
    : `<p class="note">${o.err ? L.searchErr : L.ostNone}</p>`;
  return `<div class="ostp"><h3>${L.ostFind}</h3>${head}${body}</div>`;
}
async function ostClick(el, sel){
  const d = el.dataset;
  if (d.ost) { ost = {tid:sel.id, q:'', sel:new Set()}; const qs = await ostQuery(sel); ost.q = qs[0] || ''; ostLoad(sel, qs); return true; }
  if (d.ostx) { dzStop(); ost = null; drawPage(); return true; }
  if (d.ostq) { const v = (document.getElementById('ost-q') || {}).value || ''; if (!v.trim()) return true; ost.q = v.trim(); ostLoad(sel, [ost.q]); return true; }
  if (d.ostback) { dzStop(); ost.album = null; ost.sel = new Set(); drawPage(); return true; }
  if (d.osta) { const a = ost.albums[+d.osta]; ost.album = a; ost.busy = true; drawPage();
    try { const r = await dz(`/album/${a.id}/tracks`, {limit:200}); ost.tracks = r.data || []; } catch (e) { ost.tracks = []; toast(t().searchErr, 3000); }
    ost.busy = false; drawPage(); return true; }
  if (d.dz) { const x = (ost.tracks || []).find(y => y.id == d.dz); if (x && x.preview) dzPlay('p' + x.id, x.preview); return true; }
  if (d.dzt) { const key = 'd' + d.dzt; if (dzPlaying === key) { dzStop(); drawPage(); return true; }
    try { const x = await dz(`/track/${d.dzt}`); if (!x.preview) throw new Error('no preview'); dzPlay(key, x.preview); } catch (e) { toast(t().ostNoPrev, 3000); } return true; }
  if (d.ostadd) {
    const have = trOf(sel.id).filter(x => x.type === 'OST'), n0 = Math.max(0, ...have.map(x => +x.num || 0));
    const pick = (ost.tracks || []).filter(x => ost.sel.has(x.id));
    el.disabled = true;
    try {
      await trAppend(pick.map((x, i) => ({tid:sel.id, x:{type:'OST', num:n0 + i + 1, title:x.title, artist:x.artist.name, link:`https://www.deezer.com/track/${x.id}`}})));
      dzStop(); ost = null; await loadAll(); cur = groups.find(g => g.rows.some(r => r.id == sel.id)) || cur; drawPage(); toast(t().saved);
    } catch (e) { console.error(e); el.disabled = false; toast(t().saveErr, 4000); }
    return true;
  }
  return false;
}
$('pbody').addEventListener('change', e => { const c = e.target.closest('input[data-ostc]'); if (!c || !ost) return;
  c.checked ? ost.sel.add(+c.dataset.ostc) : ost.sel.delete(+c.dataset.ostc);
  const b = document.querySelector('[data-ostadd]'); if (b) { b.disabled = !ost.sel.size; b.textContent = t().ostAdd(ost.sel.size); } });
$('pbody').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'ost-q') { e.preventDefault(); const b = document.querySelector('[data-ostq]'); if (b) b.click(); } });


/* a 30-second preview for any track: the same song on Deezer, found by artist and title */
const dzMatch = store.get('dzm4', {}); // "artist|title" → Deezer track id, 0 = none
const dzC = {}; // "artist|title" → candidates seen in the last search (this visit only)
const dzKey = x => trNorm(String(x.artist || '').split(',')[0]) + '|' + trNorm(x.title);
const dzOf = x => dzId(x.link) || dzMatch[dzKey(x)] || 0;
const dzBare = t => trNorm(String(t).replace(/\s*[(\[~～][^)\]~～]*[)\]~～]\s*/g, ' ')), dzBad = /instrumental|karaoke|off vocal|cover|remix|tv size|piano|lofi|8-bit/i;
/* "Mai Sakurajima (CV: Asami Seto)" is Asami Seto: a name inside the other counts */
const dzArt = (y, x) => { const d = trNorm(y.artist && y.artist.name); return !!d && String(x.artist || '').split(',').map(trNorm).some(a => a.length >= 3 && (d === a || (a.length >= 5 && (d.includes(a) || a.includes(d))))); };
const dzBest = (x, list) => list.find(y => y.preview && dzArt(y, x) && trNorm(y.title) === trNorm(x.title))
  || list.find(y => y.preview && dzArt(y, x) && !dzBad.test(y.title) && dzBare(y.title) && dzBare(y.title) === dzBare(x.title));
async function dzLook(x){ // search, keep the candidates, return the sure match or null
  const a = String(x.artist || '').split(',')[0].trim(), seen = new Map();
  for (const q of [`${a} ${x.title}`, x.title]) {
    if (!q.trim()) continue;
    const d = await dz('/search', {q, limit:15}); (d.data || []).forEach(y => { if (y.preview && !seen.has(y.id)) seen.set(y.id, y); });
    const m = dzBest(x, [...seen.values()]); if (m) { dzC[dzKey(x)] = [...seen.values()]; return m; }
  }
  const tb = dzBare(x.title);
  dzC[dzKey(x)] = [...seen.values()].sort((p, q) => (dzBare(q.title).includes(tb) - dzBare(p.title).includes(tb)) || (dzArt(q, x) - dzArt(p, x))).slice(0, 8);
  return null;
}
const dzQ = new Set(); let dzBusy = false;
async function dzFind(list){
  list.filter(x => x.title && !dzId(x.link) && !(dzKey(x) in dzMatch)).forEach(x => dzQ.add(x));
  if (dzBusy || !dzQ.size) return; dzBusy = true; let found = false;
  while (dzQ.size) {
    const x = dzQ.values().next().value; dzQ.delete(x); const k = dzKey(x); if (k in dzMatch) continue;
    try { const m = await dzLook(x); dzMatch[k] = m ? m.id : 0; if (m) found = true; store.set('dzm4', dzMatch); }
    catch (e) { console.warn('deezer', e); break; }
    await sleep(250);
  }
  dzBusy = false;
  if (found && cur && !trEd) drawPage();
}
/* picking by hand when there is no sure match: candidates with their own ▶ */
let dzPick = null; // {key, row: track}
function dzCands(x, where){
  const L = t(), list = dzC[dzKey(x)];
  if (!list) return `<div class="dzc"><p class="note">${L.ostBusy}</p></div>`;
  if (!list.length) return `<div class="dzc"><p class="note">${L.dzNone}</p><button class="btn" data-dzno="${x._row}">${L.close}</button></div>`;
  return `<div class="dzc">${list.map(y => `<div class="tr"><button class="trb${dzPlaying === 'c' + y.id ? ' on' : ''}" data-dzc="${y.id}" data-u="${esc(y.preview)}">${dzPlaying === 'c' + y.id ? '❚❚' : '▶'}</button>
    <span class="nm">${esc(y.title)}<small>${esc(y.artist.name)} · ${esc(y.album && y.album.title || '')}</small></span>
    <button class="btn" data-dzset="${y.id}" data-r="${x._row}" data-w="${where}">${L.dzThis}</button></div>`).join('')}
    <button class="btn" data-dzno="${x._row}" data-w="${where}">${L.dzNoMatch}</button></div>`;
}
async function dzSet(row, id){ // the pick is written to «Ссылка», so it is kept in the sheet and on every device
  const x = tracks.find(y => String(y._row) === String(row)); if (!x) return;
  await trUpdate([{row:x, x:{type:x.type, num:x.num, title:x.title, artist:x.artist, link:id ? `https://www.deezer.com/track/${id}` : x.link}}]);
  dzMatch[dzKey(x)] = id; store.set('dzm4', dzMatch);
}
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-dzc],[data-dzset],[data-dzno],[data-dzpick]'); if (!el) return;
  e.stopPropagation(); e.preventDefault(); const d = el.dataset, redraw = () => (cur && document.body.classList.contains('pg') ? drawPage() : drawLink());
  if (d.dzc) { if (dzPlaying === 'c' + d.dzc) { dzStop(); redraw(); } else dzPlay('c' + d.dzc, d.u); return; }
  if (d.dzpick) { const x = tracks.find(y => String(y._row) === d.dzpick); if (!x) return; dzPick = {row:d.dzpick}; redraw();
    if (!dzC[dzKey(x)]) { try { await dzLook(x); } catch (err) { dzC[dzKey(x)] = []; } redraw(); } return; }
  if (d.dzno) { const x = tracks.find(y => String(y._row) === d.dzno); dzStop(); dzPick = null; if (d.w === 'lk' && lk.dz) lk.dz = lk.dz.filter(y => y !== x); redraw(); return; }
  if (d.dzset) { el.disabled = true; dzStop();
    try { await dzSet(d.r, +d.dzset); await loadAll(); dzPick = null;
      if (d.w === 'lk' && lk.dz) { lk.dz = lk.dz.filter(y => String(y._row) !== d.r); lk.got = (lk.got || 0) + 1; }
      else cur = groups.find(g => g.k === (cur && cur.k)) || cur;
      redraw(); toast(t().saved); }
    catch (err) { console.error(err); el.disabled = false; toast(t().saveErr, 4000); } }
}, true);
