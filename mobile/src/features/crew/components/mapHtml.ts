// Leaflet page shared by the phone (WebView) and web (iframe) maps. Tiles are OpenStreetMap, the road line
// comes from the public OSRM demo server. Both are for the demo only, not production use.
export type MapPoint = { lat: number; lon: number; name: string; rank?: number };
export type MapData = { origin: { lat: number; lon: number }; hospitals: MapPoint[]; via: { lat: number; lon: number; name: string } | null };
export type MapColors = { ready: string; muted: string; alert: string; primary: string };

export function mapHtml(data: MapData, colors: MapColors): string {
  const json = JSON.stringify({ data, colors }).replace(/</g, '\\u003c');
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<style>html,body,#m{height:100%;margin:0;font-family:sans-serif}
.pin{width:24px;height:24px;border-radius:50%;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);color:#fff;font:bold 12px/24px sans-serif;text-align:center}
.leaflet-tooltip{font-size:13px}</style></head><body><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
<script>
function send(m){ if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(m); else parent.postMessage(m,'*'); }
window.onerror=function(){ send('map-failed'); };
if(!window.L){ send('map-failed'); } else {
var P=${json}, d=P.data, c=P.colors;
function esc(s){ return String(s).replace(/[&<>"]/g,function(x){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x];}); }
var map=L.map('m',{zoomControl:true}).setView([d.origin.lat,d.origin.lon],11);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
function pin(lat,lon,colour,text,size){ return L.marker([lat,lon],{icon:L.divIcon({className:'',iconSize:[size,size],iconAnchor:[size/2,size/2],
  html:'<div class="pin" style="background:'+colour+';width:'+(size-6)+'px;height:'+(size-6)+'px;line-height:'+(size-6)+'px">'+text+'</div>'})}); }
d.hospitals.forEach(function(h){
  var ok=h.rank!=null;
  pin(h.lat,h.lon,ok?c.ready:c.muted,ok?h.rank:'',ok?30:18).bindTooltip(esc((ok?h.rank+'. ':'Not ranked: ')+h.name)).addTo(map);
});
pin(d.origin.lat,d.origin.lon,c.alert,'!',32).bindTooltip('Incident',{permanent:true,direction:'top',offset:[0,-12]}).addTo(map);
var best=d.hospitals.filter(function(h){return h.rank===1;})[0];
var stops=[d.origin]; if(d.via) stops.push(d.via); if(best) stops.push(best);
var ll=stops.map(function(s){return [s.lat,s.lon];});
map.fitBounds(L.latLngBounds(ll).pad(0.25));
function label(p,text,dir,off){ L.tooltip({permanent:true,direction:dir,offset:off}).setLatLng([p.lat,p.lon]).setContent(text).addTo(map); }
if(d.via) label(d.via,'Stabilise: '+esc(d.via.name),'left',[-14,8]);
if(best){
  label(best,'1. '+esc(best.name),'left',[-16,0]);
  var straight=L.polyline(ll,{color:c.primary,weight:3,dashArray:'6 6'}).addTo(map);
  fetch('https://router.project-osrm.org/route/v1/driving/'+stops.map(function(s){return s.lon+','+s.lat;}).join(';')+'?overview=full&geometries=geojson')
    .then(function(r){return r.json();}).then(function(j){
      if(!j.routes||!j.routes[0]) return;
      map.removeLayer(straight);
      L.geoJSON(j.routes[0].geometry,{style:{color:c.primary,weight:5,opacity:.85}}).addTo(map);
    }).catch(function(){});
}
send('map-ready');
}
</script></body></html>`;
}
