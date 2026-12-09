import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { locales, spots, dated } from '../atlas/locale.mjs';

const keys=Object.keys(locales), root=new URL('../',import.meta.url);
const db=JSON.parse(await readFile(new URL('data/official-spots.json',root),'utf8'));
const origin='https://chiikatsu-map.com';
const langTag=k=>({'zh-hant':'zh-Hant','zh-hans':'zh-Hans'}[k]||k);
const path=k=>'/atlas/'+(k==='ja'?'':k+'/');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=s=>esc(s||'');
const link=(u,t)=>u&&new URL(u,origin).protocol==='https:'?`<a href="${attr(u)}">${esc(t)}</a>`:'';
const date=(iso,k)=>new Intl.DateTimeFormat(langTag(k),{dateStyle:'medium',timeZone:'Asia/Tokyo'}).format(new Date(iso+'T03:00:00Z'));
const update=(process.argv.includes('--check')?async(f,s)=>{if(await readFile(f,'utf8')!==s)throw new Error('Outdated Atlas page: '+f.pathname);}:async(f,s)=>{await mkdir(new URL('./',f),{recursive:true});await writeFile(f,s);});
for(const [i,k] of keys.entries()){
 const t=locales[k];
 const cards=Object.entries(spots).map(([id,copy])=>{
  const row=(Array.isArray(db)?db:db.spots).find(s=>s.id===id);if(!row||!Number.isFinite(row.lat)||!Number.isFinite(row.lng))throw new Error('Missing Atlas coordinates: '+id);
  const e=esc, spot='/spot/'+encodeURIComponent(id)+'/';
  const hours=copy.hours;
  const opening=id==='mogumogu-kamakura'&&row.startDate?`<p class="when">${e(t.opening)}: <time datetime="${attr(row.startDate)}">${e(date(row.startDate,k))}</time></p>`:'';
  const datedInfo=dated[id]?`<p class="dated" data-until="${attr(dated[id][0])}">${esc(dated[id][1][i])}</p>`:'';
  const adr=row.address||'';
  const alias=id==='chiikawa-park-tokyo'?' Chiikawa Park 치이카와 먼작귀 吉伊卡哇': ' Chiikawa 치이카와 먼작귀 吉伊卡哇';
  return `<article id="${attr(id)}" data-lat="${row.lat}" data-lng="${row.lng}" data-match="${attr([...copy.names,row.name,...copy.area,...copy.place,adr,alias].join(' '))}">
   <div class="area">${e(copy.area[i])}</div><h3>${e(copy.names[i])}</h3>${k==='ja'?'':`<p class="original" lang="ja">${e(row.name)}</p>`}
   <p class="address">${e(copy.place[i])}</p>${opening}
   <dl><div><dt>${e(t.hours)}</dt><dd>${e(hours)}</dd></div><div><dt>${e(t.admission)}</dt><dd>${e(copy.entry[i])}</dd></div></dl>
   ${datedInfo}<div class="links">${link(row.mapUrl,t.directions)}${link(row.sourceUrl,t.official)}${link(row.reservationUrl,t.booking)}${link(spot,t.detail)}</div>
  </article>`;
 }).join('\n');
 const alternate=keys.map(l=>`<link rel="alternate" hreflang="${langTag(l)}" href="${origin+path(l)}">`).join('\n');
 const languageLinks=keys.map(l=>`<a href="${path(l)}" lang="${langTag(l)}" hreflang="${langTag(l)}"${l===k?' aria-current="page"':''}>${esc(locales[l].label)}</a>`).join('');
 const html=`<!doctype html>
<html lang="${langTag(k)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t.title)}</title><meta name="description" content="${attr(t.tagline+' '+t.scope)}">
<link rel="canonical" href="${origin+path(k)}">
${alternate}
<link rel="alternate" hreflang="x-default" href="${origin+path('ja')}">
<link rel="icon" href="/favicon.svg">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<link rel="stylesheet" href="/atlas/atlas.css">
<script defer src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
<script defer src="/atlas/atlas.js"></script>
</head><body>
<a class="skip" href="#main">${esc(t.main)}</a>
<header><div class="wrap"><div class="top"><a class="brand" href="/">${k==='ja'?'ちい活MAP':'Chiikatsu Atlas'}</a><span>${esc(t.badge)}</span></div>
<h1>${esc(t.heading)}</h1><p class="tagline">${esc(t.tagline)}</p>
<nav aria-label="${attr(t.lang)}">${languageLinks}</nav></div></header>
<main class="wrap" id="main"><p class="scope">${esc(t.scope)} <a href="/">${esc(t.canonical)} ↗</a></p>
<section aria-labelledby="map-title"><h2 id="map-title">${esc(t.map)}</h2><div id="map" hidden aria-label="${attr(t.map)}"></div><p id="map-fallback">${esc(t.noscript)}</p></section>
<section aria-labelledby="spot-title"><h2 id="spot-title">${esc(t.list)}</h2><p class="note">${esc(t.note)}</p>
<div id="search-shell" hidden><label for="search">${esc(t.search)}</label><input type="search" id="search" autocomplete="off"></div>
<p id="empty" role="status" hidden>${esc(t.empty)}</p>
<div id="cards">${cards}</div></section></main>
<footer class="wrap"><a href="/">${esc(t.canonical)}</a> · ${esc(t.badge)}</footer>
</body></html>
`;
 await update(new URL(path(k).slice(1)+'index.html',root),html);
}
