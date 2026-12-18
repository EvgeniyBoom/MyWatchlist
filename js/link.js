// MyWatchlist: one-time wizard that gives every season / OVA / film its own Shikimori ID
'use strict';
const SK = {'TV Сериал':'tv','Фильм':'movie','OVA':'ova','ONA':'ona','Спецвыпуск':'special','TV Спецвыпуск':'special'};
const FK = {'Сериал':'tv','Фильм':'movie','OVA':'ova','ONA':'ona','Спешл':'special'};
let lk = {state:'intro', items:[], done:0, total:0};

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

async function linkRun(){
  const list = linkTargets();
  lk = {state:'run', items:[], done:0, total:list.length};
  drawLink();
  for (const g of list) {
    if (lk.state !== 'run') return;
    try {
      const d = await jget(`${SHIKI}/api/animes/${frId(g)}/franchise`);
      lk.items.push(guessLinks(g, d));
    } catch (e) { lk.items.push({k:g.k, nodes:[], map:{}, sure:{}, ok:false, err:true}); }
    lk.done++; drawLink();
    await new Promise(r => setTimeout(r, 750)); // Shikimori allows ~90 requests a minute
  }
  lk.state = 'review'; drawLink();
}

function drawLink(){
  const L = t(), b = $('lbody');
  $('lback').innerHTML = BK + esc(L.back);
  if (lk.state === 'intro') {
    const n = linkTargets().length;
    b.innerHTML = `<div class="set"><h2>${L.lkTitle}</h2><p class="lead">${L.lkIntro}</p>
      ${n ? `<p><b>${L.lkFound(n)}</b></p><button class="btn p" id="lgo">${L.lkStart}</button>` : `<p>${L.lkNone}</p>`}</div>`;
    return;
  }
  if (lk.state === 'run') {
    b.innerHTML = `<div class="set"><h2>${L.lkTitle}</h2><p>${L.lkRun} ${lk.done} / ${lk.total}</p>
      <div class="prog"><i style="width:${lk.total ? lk.done / lk.total * 100 : 0}%"></i></div></div>`;
    return;
  }
  if (lk.state === 'saving' || lk.state === 'done') {
    b.innerHTML = `<div class="set"><h2>${L.lkTitle}</h2><p>${lk.state === 'saving' ? L.lkSaving : L.lkDone}</p>${lk.state === 'done' ? `<a class="btn p" href="#list">${L.back}</a>` : ''}</div>`;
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
  const unsure = lk.items.map((it, i) => [it, i]).filter(([it]) => !it.ok), sure = lk.items.map((it, i) => [it, i]).filter(([it]) => it.ok);
  b.innerHTML = `<div class="set"><h2>${L.lkTitle}</h2><p class="lead">${L.lkSum(sure.length, unsure.length)}</p>
    ${unsure.length ? `<h3 class="lkh">${L.lkCheck}</h3>${unsure.map(([it, i]) => item(it, i)).join('')}` : ''}
    ${sure.length ? `<details class="lkd"><summary>${L.lkAuto(sure.length)}</summary>${sure.map(([it, i]) => item(it, i)).join('')}</details>` : ''}
    <div class="cfm"><span>${L.lkSaveHint}</span><button class="btn p" id="lsave">${L.save}</button><a class="btn" href="#list">${L.cancel}</a></div></div>`;
}

async function linkSave(){
  lk.state = 'saving'; drawLink();
  try {
    await loadAll();
    if (!('fr' in cols)) await addColumn('fr');
    const meta = store.get('meta', {}), data = [];
    for (const it of lk.items) {
      const g = groups.find(x => x.k === it.k); if (!g) continue;
      for (const r of g.rows) {
        const nid = +(it.map[r.id] || 0), n = it.nodes.find(x => x.id === nid);
        const ext = n ? 'shiki:' + n.id : r.ext;
        if (n) meta[n.id] = {n:n.name, d:n.date, k:n.kind, y:n.year};
        data.push({range:`'Список'!${colL(cols.ext)}${r._row}`, values:[[ext]]}, {range:`'Список'!${colL(cols.fr)}${r._row}`, values:[[it.k]]});
      }
    }
    store.set('meta', meta);
    for (let i = 0; i < data.length; i += 400)
      await api(`${SH}/${sid}/values:batchUpdate`, {method:'POST', body:JSON.stringify({valueInputOption:'RAW', data:data.slice(i, i + 400)})});
    await loadAll(); renderTabs();
    lk.state = 'done'; drawLink(); toast(t().saved);
  } catch (e) { console.error(e); lk.state = 'review'; drawLink(); toast(t().saveErr, 4000); }
}

$('lback').onclick = () => { if (lk.state === 'run') lk.state = 'intro'; goList(); };
$('lbody').addEventListener('click', e => {
  if (e.target.id === 'lgo') linkRun();
  if (e.target.id === 'lsave') linkSave();
});
$('lbody').addEventListener('change', e => {
  const s = e.target.closest('select[data-li]'); if (!s) return;
  const it = lk.items[+s.dataset.li]; it.map[+s.dataset.rid] = +s.value; it.sure[+s.dataset.rid] = true;
});
