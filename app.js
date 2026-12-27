'use strict';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const sv=(tag,a={},text)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in a)e.setAttribute(k,a[k]);if(text)e.textContent=text;return e};
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
const COMPASS=['N','NE','E','SE','S','SO','O','NO'],dirName=d=>COMPASS[Math.round(d/45)%8];
const WORD={g:'Vent compatible',y:'Vent limite',r:'Défavorable',n:'Non évalué'},RANK={g:0,y:1,n:2,r:3};
let sites=[],wx=null,day=0,hour=Math.min(20,Math.max(8,new Date().getHours())),times=null,open=null,loaded=0;
const get=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json()};
const meteo=(lat,lon,vars)=>get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=${vars}&timezone=Europe%2FZurich&forecast_days=3`);

const secteurs=s=>!s?[]:Array.isArray(s[0])?s:[s];
function gap(d,[a,b]){const span=(b-a+360)%360,rel=(d-a+360)%360;return rel<=span?0:Math.min(rel-span,360-rel)}
function rate(n,d,h){
 const x=wx?.[n]?.hourly,i=d*24+h,s=x?.wind_speed_10m[i],gu=x?.wind_gusts_10m[i],dir=x?.wind_direction_10m[i],rain=x?.precipitation[i],up=x?.wind_speed_800hPa[i];
 if(![s,gu,dir,rain].every(Number.isFinite))return{c:'n'};
 const list=secteurs(sites[n].secteur);
 if(!list.length)return{c:'n',s,gu,dir,rain,up};
 const g=Math.min(...list.map(a=>gap(dir,a)));
 let c=g<=35&&s>=3&&s<=12&&gu<=20?'g':g<=65&&s<=18&&gu<=28?'y':'r';
 if(c==='g'&&up>30)c='y';
 if(rain>0.1)c='r';
 return{c,s,gu,dir,rain,up};
}
function rose(site,w){
 const s=sv('svg',{viewBox:'0 0 100 100',class:'rose'}),p=(deg,r)=>`${50+r*Math.sin(deg*Math.PI/180)} ${50-r*Math.cos(deg*Math.PI/180)}`;
 s.append(sv('circle',{cx:50,cy:50,r:40}),...secteurs(site.secteur).map(([x,y])=>{const a=x-22,b=y+22;return sv('path',{d:`M50 50L${p(a,40)}A40 40 0 ${(b-a+360)%360>180?1:0} 1 ${p(b,40)}Z`})}),sv('text',{x:46,y:9},'N'));
 if(w.dir!=null){const g=sv('g',{transform:`rotate(${w.dir} 50 50)`});g.append(sv('line',{x1:50,y1:12,x2:50,y2:42}),sv('polygon',{points:'50,52 43,38 57,38'}));s.append(g)}
 return s;
}
const link=(text,href)=>{const a=el('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a};
async function beacon(b,cell){
 try{const m=(await get('https://winds.mobi/api/2.3/stations/'+encodeURIComponent(b.id)+'/')).last;
  const age=Math.round((Date.now()/1000-m._id)/60);
  if(![m['w-avg'],m['w-max'],m['w-dir'],age].every(Number.isFinite))throw 0;
  cell.textContent=age>30?`Mesure trop ancienne (${age} min)`:`${dirName(m['w-dir'])} ${Math.round(m['w-avg'])} km/h, max ${Math.round(m['w-max'])}, il y a ${age} min`;
 }catch{cell.textContent='Voir sur Winds.mobi'}
}
function altitude(x,i){
 const t=el('table',null,'alt');
 for(const[l,m]of[[600,4200],[700,3000],[800,2000],[850,1500]]){
  const v=x[`wind_speed_${l}hPa`][i],d=x[`wind_direction_${l}hPa`][i];if(!Number.isFinite(v)||!Number.isFinite(d))continue;
  const tr=el('tr'),bar=el('progress'),c=el('td'),arrow=sv('svg',{viewBox:'0 0 20 20',class:'arrow'});bar.max=60;bar.value=Math.min(v,60);c.append(bar);
  arrow.append(sv('path',{d:'M10 18L4 4L10 7L16 4Z',transform:`rotate(${d} 10 10)`}));
  const a=el('td');a.append(arrow,` ${dirName(d)}`);tr.append(el('td',`${m} m`),a,c,el('td',`${Math.round(v)} km/h`));t.append(tr);
 }
 return t;
}
const AREAS={valais:[['Monthey',46.254,6.954],['Martigny',46.102,7.073],['Sion',46.232,7.36]],romandie:[['Lausanne',46.52,6.633],['Fribourg',46.807,7.162],['Genève',46.205,6.144]]};
let regionToken=0,region=null;
async function loadRegion(){
 const token=++regionToken,pts=AREAS[$('area').value];region=null;$('regional').textContent='Chargement…';
 try{const data=await meteo(pts.map(p=>p[1]),pts.map(p=>p[2]),['temperature_2m','cloud_cover','weather_code','boundary_layer_height','cape','precipitation_probability','wind_speed_10m','wind_direction_10m','wind_gusts_10m',...[850,800,700,600].flatMap(l=>[`wind_speed_${l}hPa`,`wind_direction_${l}hPa`])]);
  if(token!==regionToken)return;region={pts,data};showRegion()}catch{if(token===regionToken)$('regional').textContent='Météo générale indisponible.'}
}
const icon=c=>c==null?'·':c===0?'☀️':c<3?'⛅':c===3?'☁️':c<50?'🌫️':c<70?'🌧️':c<80?'❄️':c<85?'🌦️':c<87?'🌨️':'⛈️';
function strip(x,d,hours){const r=el('div',null,'wx');for(const h of hours){const i=d*24+h,c=el('div',null,h===hour&&d===day?'on':'');c.append(el('small',h+' h'),el('span',icon(x.weather_code[i])),el('b',Math.round(x.temperature_2m[i])+'°'),el('small',Math.round(x.wind_speed_10m[i])+' km/h'));r.append(c)}return r}
function showRegion(){
 if(!region)return;
 $('regional').replaceChildren(...region.pts.map(([name],n)=>{const x=region.data[n].hourly,d=el('details'),s=el('summary');s.append(el('b',name));d.append(s);for(let k=0;k<3;k++)d.append(el('small',dayName(k)),strip(x,k,[9,12,15,18]));d.append(el('b',`Vent en altitude à ${hour} h`),altitude(x,day*24+hour));d.open=n===0;return d}));
}
let press=null,sub='Météo';
function drawFoehn(){
 if(!press)return;const v=press,y=p=>70-Math.max(-12,Math.min(12,p))*5,s=sv('svg',{viewBox:'0 0 300 140',class:'foehn'});
 s.append(sv('rect',{x:0,y:y(12),width:300,height:y(4)-y(12),class:'bise'}),sv('rect',{x:0,y:y(-4),width:300,height:y(-12)-y(-4),class:'sud'}),sv('line',{x1:0,y1:70,x2:300,y2:70,class:'axe'}),sv('polyline',{points:v.map((p,i)=>`${i*300/71},${y(p)}`).join(' ')}));
 const i=day*24+hour;s.append(sv('circle',{cx:i*300/71,cy:y(v[i]),r:4}),sv('text',{x:4,y:14},'Bise / nord (+4 hPa et plus)'),sv('text',{x:4,y:134},'Foehn du sud (−4 hPa et moins)'));
 for(const d of[0,1,2])s.append(sv('text',{x:d*100+40,y:82},dayName(d)));
 $('pressure').replaceChildren(el('b','Diagramme foehn : pression Zurich moins Lugano'),s,el('span',`À ${hour} h : ${v[i].toFixed(1)} hPa. Une valeur faible n’exclut ni foehn ni bise.`));
}
function detail(site,n){
 const box=el('div'),bar=el('div',null,'sub'),body=el('div');const x=wx?.[n]?.hourly,i=day*24+hour,w=rate(n,day,hour);
 const lines=rows=>{const tb=el('table');for(const[k,v]of rows){if(!v)continue;const tr=el('tr'),td=el('td');td.append(v);tr.append(el('td',k),td);tb.append(tr)}return tb};
 const links=(...a)=>{const p=el('p',null,'links');p.append(...a.map(([k,u])=>link(k,u)));return p};
 const pages={
  'Météo':()=>x?[strip(x,day,[8,10,12,14,16,18,20]),lines([['Nuages',x.cloud_cover[i]+' %'],['Risque de pluie',x.precipitation_probability[i]+' %'],['Vent à 10 m',w.s!=null&&`${dirName(w.dir)} ${Math.round(w.s)} km/h`],['Rafales',w.gu!=null&&Math.round(w.gu)+' km/h']])]:[el('p','Prévision indisponible.')],
  'Vent':()=>{const bt=el('table');for(const b of site.balises){const tr=el('tr'),a=el('td'),c=el('td','Lecture…');a.append(link(b.name,'https://winds.mobi/stations/'+encodeURIComponent(b.id)));tr.append(a,c);bt.append(tr);beacon(b,c)}return[x?altitude(x,i):el('p','Indisponible.'),el('b',site.balises.length?'Balises en direct':'Aucune balise associée'),bt]},
  'Thermiques':()=>[lines([['Couche convective (modèle)',Number.isFinite(x?.boundary_layer_height[i])&&Math.round(x.boundary_layer_height[i])+' m au-dessus du sol'],['Énergie orageuse (CAPE)',Number.isFinite(x?.cape[i])&&Math.round(x.cape[i])+' J/kg']]),el('small','Indication du modèle, ce n’est pas un plafond garanti.'),links(['Meteo-Parapente',`https://meteo-parapente.com/v5/#/${site.lat},${site.lon},12`],['Carte thermique kk7','https://thermal.kk7.ch/'],['SoaringMeteo','https://soaringmeteo.org/'])],
  'Dangers':()=>[lines([['Sur ce site',site.danger||'Aucune remarque relevée : cela ne veut pas dire sans danger.'],['Pluie',w.rain>0.1&&'Prévue à cette heure'],['Vent en altitude',w.up>30&&`${Math.round(w.up)} km/h vers 2000 m`]]),el('small','Câbles, foehn et espace aérien : à contrôler avant chaque vol.'),links(['DABS','https://www.skybriefing.com/'],['BlueLift','https://bluelift.ch/'])],
  'Infos':()=>{const out=[lines([['Altitude',site.alt&&site.alt+' m'],['Orientation',site.orientation],['Vérification',site.verif],['Coordonnées',`${site.lat}, ${site.lon}`],['Accès',site.access],['Difficulté',site.difficulty],['Saison',site.period],['Source',site.source&&link('Fiche d’origine',site.source)]]),links(['Y aller',`https://www.google.com/maps/dir/?api=1&destination=${site.lat},${site.lon}`])];if(site.mine){const b=el('button','Supprimer ce déco');b.onclick=()=>{saveMine(mine().filter(m=>m.name!==site.name));location.reload()};out.push(b)}return out},
  'Cross':()=>[el('p',site.cross||'Pas encore de parcours établi à partir de vols réels pour ce décollage.'),links(['Vols XContest autour de ce déco',`https://www.xcontest.org/world/en/flights-search/?list%5Bsort%5D=pts&filter%5Bpoint%5D=${site.lon}+${site.lat}&filter%5Bradius%5D=500`])]
 };
 const open_=k=>{sub=k;body.replaceChildren(...pages[k]());for(const b of bar.children)b.className=b.textContent===k?'on':''};
 for(const k in pages){const b=el('button',k);b.onclick=()=>open_(k);bar.append(b)}
 box.append(bar,body);open_(sub);return box;
}
const dayName=d=>{const t=wx?.[0]?.hourly.time[d*24];return t?new Date(t).toLocaleDateString('fr-CH',{weekday:'short',day:'numeric',month:'numeric'}):['J','J+1','J+2'][d]};
const merc=(lat,lon)=>{const k=256*2**11,r=lat*Math.PI/180;return[(lon+180)/360*k,(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*k]};
function drawMap(rows){
 const[x0,y0]=merc(46.45,6.79),[x1,y1]=merc(46.15,7.13),nodes=[];
 for(let x=Math.floor(x0/256);x<=Math.floor(x1/256);x++)for(let y=Math.floor(y0/256);y<=Math.floor(y1/256);y++)nodes.push(sv('image',{href:`https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/11/${x}/${y}.jpeg`,x:x*256-x0,y:y*256-y0,width:256,height:256}));
 for(const{s,n,w}of rows){const[x,y]=merc(s.lat,s.lon),dot=sv('circle',{cx:x-x0,cy:y-y0,r:10,class:w.c});dot.append(sv('title',{},s.name));dot.onclick=()=>{show('vols');open=n;render();$('s'+n).scrollIntoView()};nodes.push(dot)}
 $('map').setAttribute('viewBox',`0 0 ${x1-x0} ${y1-y0}`);$('map').replaceChildren(...nodes);
}
function render(){
 showRegion();
 $('hour').value=hour;$('hourOut').textContent=hour+' h';
 $('days').replaceChildren(...[0,1,2].map(d=>{const b=el('button',dayName(d),d===day?'on':'');b.onclick=()=>{day=d;render()};return b}));
 const max=+$('max').value,c=$('canton').value;
 const rows=sites.map((s,n)=>({s,n,w:rate(n,day,hour),t:times?.[n]})).filter(r=>(!c||r.s.canton===c)&&(!max||!times||r.t<=max)).sort((a,b)=>RANK[a.w.c]-RANK[b.w.c]||(a.t??0)-(b.t??0)||a.s.name.localeCompare(b.s.name,'fr'));
 $('list').replaceChildren(...rows.map(({s,n,w,t})=>{
  const card=el('details',null,'site '+w.c),head=el('summary'),txt=el('div');card.id='s'+n;
  txt.append(el('b',s.name),el('span',WORD[w.c],'verdict'),el('small',(w.s!=null?` ${dirName(w.dir)} ${Math.round(w.s)} km/h`:'')+(t!=null?`, ${Math.round(t)} min de route`:'')));
  const strip=el('div',null,'strip');for(let h=8;h<=20;h++)strip.append(el('i',null,rate(n,day,h).c+(h===hour?' now':'')));txt.append(strip);head.append(rose(s,w),txt);card.append(head);
  const fill=()=>{if(card.children.length<2)card.append(detail(s,n))};
  if(open===n){card.open=true;fill()}
  card.ontoggle=()=>{if(!card.isConnected)return;if(card.open){open=n;fill()}else if(open===n)open=null};
  return card;
 }));
 const good=rows.filter(r=>r.w.c==='g');$('hero').textContent=!wx?'Prévisions indisponibles':good.length?`${good.length} déco${good.length>1?'s':''} au vent compatible à ${hour} h`:`Aucun déco au vert à ${hour} h`;
 if(!rows.length)$('list').append(el('p','Aucun décollage avec ces filtres. Augmente le temps de trajet.'));
 drawMap(rows);drawFoehn();
}
async function load(){
 try{const vars=['wind_speed_10m','wind_direction_10m','wind_gusts_10m','precipitation','precipitation_probability','temperature_2m','cloud_cover','weather_code','boundary_layer_height','cape',...[850,800,700,600].flatMap(l=>[`wind_speed_${l}hPa`,`wind_direction_${l}hPa`])];
  const data=await meteo(sites.map(s=>s.lat),sites.map(s=>s.lon),vars);
  if(data.length!==sites.length)throw Error('réponse incomplète');
  wx=data;loaded=Date.now();$('status').textContent='Prévisions Open-Meteo chargées à '+new Date().toLocaleTimeString('fr-CH',{hour:'2-digit',minute:'2-digit'});
 }catch(e){wx=null;$('status').textContent='Prévisions indisponibles. Vérifie la connexion puis rouvre l’application.'}
 render();
 try{const[z,l]=await meteo('47.3769,46.0037','8.5417,8.9511','pressure_msl');press=z.hourly.pressure_msl.map((p,i)=>p-l.hourly.pressure_msl[i]);drawFoehn()}catch{$('pressure').textContent='Diagramme foehn indisponible.'}
}
async function route(origin){
 $('routeMsg').textContent='Calcul des trajets…';
 try{
  if(!origin){const p=await get('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ch&q='+encodeURIComponent($('from').value.trim()));if(!p.length)throw Error();origin=[+p[0].lon,+p[0].lat]}
  const pts=[origin,...sites.map(s=>[s.lon,s.lat])].join(';');
  const d=await get(`https://router.project-osrm.org/table/v1/driving/${pts}?sources=0&annotations=duration`);
  times=d.durations[0].slice(1).map(v=>v==null?null:v/60);$('routeMsg').textContent='Durées estimées, sans trafic.';
 }catch{times=null;$('routeMsg').textContent='Trajets non calculés. Vérifie la ville ou réessaie.'}
 render();
}
const dark=matchMedia('(prefers-color-scheme: dark)');
function theme(){const m=store.get('theme')||'auto';document.documentElement.dataset.theme=m==='auto'?(dark.matches?'dark':'light'):m;$('theme').textContent={auto:'Auto',light:'Clair',dark:'Sombre'}[m]}
$('theme').onclick=()=>{const m=store.get('theme')||'auto';store.set('theme',{auto:'light',light:'dark',dark:'auto'}[m]);theme()};
dark.addEventListener('change',theme);theme();
$('hour').oninput=e=>{hour=+e.target.value;render()};
$('max').onchange=$('canton').onchange=render;
$('area').onchange=loadRegion;
function show(tab){for(const s of document.querySelectorAll('[data-tab]'))s.hidden=s.dataset.tab!==tab;for(const b of document.querySelectorAll('[data-go]'))b.className=b.dataset.go===tab?'on':''}
for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>{show(b.dataset.go);scrollTo(0,0)};
function mine(){try{const a=JSON.parse(store.get('mine')||'[]');return Array.isArray(a)?a:[]}catch{return[]}}
function saveMine(a){store.set('mine',JSON.stringify(a))}
$('mAdd').onclick=()=>{const num=id=>parseFloat($(id).value.replace(',','.')),name=$('mName').value.trim(),lat=num('mLat'),lon=num('mLon'),d=+$('mDir').value;
 if(!name||!(lat>45&&lat<48)||!(lon>5&&lon<11)){$('mMsg').textContent='Vérifie le nom et les coordonnées.';return}
 saveMine([...mine(),{name,lat,lon,alt:num('mAlt')||null,orientation:COMPASS[d/45],secteur:[d,d],canton:'Mes sites',access:'Non renseigné',difficulty:'Non renseignée',period:'',danger:'Déco ajouté par toi, non vérifié.',balises:[],mine:true}]);location.reload()};
$('go').onclick=()=>route();
$('gps').onclick=()=>navigator.geolocation.getCurrentPosition(p=>route([p.coords.longitude,p.coords.latitude]),()=>$('routeMsg').textContent='Position refusée. Saisis une ville.');
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-loaded>18e5){load();loadRegion()}});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
loadRegion();
get('data.json').then(d=>{sites=d.filter(s=>s.lat).concat(mine());$('pending').replaceChildren(...d.filter(s=>!s.lat).map(s=>{const p=el('p',s.name+(s.alt?`, ${s.alt} m `:' '));p.append(link('voir la source',s.source));return p}));render();load()}).catch(()=>$('status').textContent='Fichier data.json illisible.');
