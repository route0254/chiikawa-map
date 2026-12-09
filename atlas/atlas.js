(() => {
  const cards=[...document.querySelectorAll('#cards article')];
  if(!cards.length) return;
  const input=document.querySelector('#search');
  const normalize=s=>s.normalize('NFKC').toLocaleLowerCase().trim();
  const jpDate=new Intl.DateTimeFormat('en',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tokyo'});
  const {year,month,day}=Object.fromEntries(jpDate.formatToParts(new Date()).map(p=>[p.type,p.value]));
  const today=[year,month,day].join('-');
  for(const note of document.querySelectorAll('[data-until]')) note.hidden=note.dataset.until<today;
  let map, markers, mapBroken=false;
  const mapNode=document.querySelector('#map'), fallback=document.querySelector('#map-fallback');
  if(window.L) {
    try {
      mapNode.hidden=false;
      map=L.map(mapNode,{scrollWheelZoom:false});
      const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'});
      tiles.on('tileerror',()=>{if(!mapBroken){mapBroken=true;fallback.hidden=false;}});
      tiles.addTo(map);
      markers=L.layerGroup().addTo(map);
      fallback.hidden=true;
    } catch {
      map=undefined;
      mapNode.hidden=true;
      fallback.hidden=false;
    }
  }
  const update=()=>{
    const words=normalize(input.value).split(/\s+/).filter(Boolean);
    const matched=cards.filter(c=>{
      c.hidden=!words.every(w=>normalize(c.dataset.match).includes(w));
      return !c.hidden;
    });
    document.querySelector('#empty').hidden=matched.length>0;
    if(!map||!markers) return;
    markers.clearLayers();
    for(const card of matched){
      const pos=[Number(card.dataset.lat),Number(card.dataset.lng)];
      const name=card.querySelector('h3').textContent;
      const link=document.createElement('a');
      link.href='#'+card.id; link.textContent=name;
      const index=cards.indexOf(card)+1;
      L.marker(pos,{title:name,alt:name,icon:L.divIcon({className:'map-pin',html:String(index),iconSize:[22,22],iconAnchor:[11,11]})}).addTo(markers).bindPopup(link);
    }
    if(matched.length>1){
      map.fitBounds(matched.map(c=>[Number(c.dataset.lat),Number(c.dataset.lng)]),{padding:[30,30],maxZoom:11});
    }else if(matched.length===1){
      map.setView([Number(matched[0].dataset.lat),Number(matched[0].dataset.lng)],13);
    }else map.setView([35.8,137.9],5);
  };
  document.querySelector('#search-shell').hidden=false;
  input.addEventListener('input',update);
  update();
})();
