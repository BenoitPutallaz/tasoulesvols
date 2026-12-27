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
 try{const data=await meteo(pts.map(p=>p[1]),pts.map(p=>p[2]),['temperature_2m','cloud_cover','precipitation_probability','wind_speed_10m','wind_direction_10m','wind_gusts_10m',...[850,800,700,600].flatMap(l=>[`wind_speed_${l}hPa`,`wind_direction_${l}hPa`])]);
  if(token!==regionToken)return;region={pts,data};showRegion()}catch{if(token===regionToken)$('regional').textContent='Météo générale indisponible.'}
}
function showRegion(){
 if(!region)return;const i=day*24+hour;
 $('regional').replaceChildren(...region.pts.map(([name],n)=>{
  const x=region.data[n].hourly,d=el('details'),s=el('summary');
  s.append(el('b',name),` ${Math.round(x.temperature_2m[i])} °C, vent ${dirName(x.wind_direction_10m[i])} ${Math.round(x.wind_speed_10m[i])} km/h (rafales ${Math.round(x.wind_gusts_10m[i])}), nuages ${x.cloud_cover[i]} %, pluie ${x.precipitation_probability[i]} %`);
  d.append(s,altitude(x,i));d.open=n===0;return d;
 }));
}
function detail(site,n){
 const box=el('div');
 for(let d=0;d<3;d++){const row=el('div',null,'slots');for(let h=9;h<=19;h+=2){const b=el('button',h+' h',rate(n,d,h).c);b.title=['Aujourd’hui','Demain','Après-demain'][d];b.onclick=()=>{day=d;hour=h;render()};row.append(b)}box.append(el('small',dayName(d)),row)}
 const w=rate(n,day,hour),t=el('table');
 const add=(k,v)=>{const tr=el('tr'),td=el('td');td.append(v);tr.append(el('td',k),td);t.append(tr)};
 if(w.s!=null){add('Vent à 10 m',`${Math.round(w.s)} km/h, rafales ${Math.round(w.gu)}`);add('Pluie',w.rain+' mm')}
 const x=wx?.[n]?.hourly,i=day*24+hour;
 if(x){add('Température',`${Math.round(x.temperature_2m[i])} °C`);add('Nuages',`${x.cloud_cover[i]} %`);add('Risque de pluie',`${x.precipitation_probability[i]} %`);box.append(el('b',`Vent en altitude à ${hour} h`),altitude(x,i))}
 if(site.alt)add('Altitude',site.alt+' m');if(site.danger)add('Attention',site.danger);if(site.source)add('Source',link('Fiche d’origine',site.source));add('Orientation',site.orientation);add('Difficulté',site.difficulty);add('Accès',`${site.access}. ${site.period}`);
 box.append(t,el('b',site.balises.length?'Balises en direct':'Aucune balise associée'));
 const bt=el('table');for(const b of site.balises){const tr=el('tr'),a=el('td'),c=el('td','Lecture…');a.append(link(`${b.name} (${b.alt} m)`,'https://winds.mobi/stations/'+encodeURIComponent(b.id)));tr.append(a,c);bt.append(tr);beacon(b,c)}
 const l=el('p',null,'links');l.append(link('Thermiques',`https://meteo-parapente.com/v5/#/${site.lat},${site.lon},12`),link('Carte du site',`https://www.openstreetmap.org/?mlat=${site.lat}&mlon=${site.lon}#map=14/${site.lat}/${site.lon}`),link('Y aller',`https://www.google.com/maps/dir/?api=1&destination=${site.lat},${site.lon}`),link('Thermiques kk7','https://thermal.kk7.ch/'),link('XContest','https://www.xcontest.org/'));
 box.append(bt,l);if(site.mine){const x=el('button','Supprimer ce déco');x.onclick=()=>{saveMine(mine().filter(m=>m.name!==site.name));location.reload()};box.append(x)}return box;
}
const dayName=d=>{const t=wx?.[0]?.hourly.time[d*24];return t?new Date(t).toLocaleDateString('fr-CH',{weekday:'short',day:'numeric',month:'numeric'}):['J','J+1','J+2'][d]};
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
 $('map').replaceChildren(...rows.flatMap(({s,n,w})=>{const x=20+(s.lon-6.81)/0.31*280,y=188-(s.lat-46.17)/0.27*176;const dot=sv('circle',{cx:x,cy:y,r:7,class:w.c});dot.onclick=()=>{show('vols');open=n;render();$('s'+n).scrollIntoView()};dot.append(sv('title',{},s.name));return[dot]}));
}
async function load(){
 try{const vars=['wind_speed_10m','wind_direction_10m','wind_gusts_10m','precipitation','precipitation_probability','temperature_2m','cloud_cover',...[850,800,700,600].flatMap(l=>[`wind_speed_${l}hPa`,`wind_direction_${l}hPa`])];
  const data=await meteo(sites.map(s=>s.lat),sites.map(s=>s.lon),vars);
  if(data.length!==sites.length)throw Error('réponse incomplète');
  wx=data;loaded=Date.now();$('status').textContent='Prévisions Open-Meteo chargées à '+new Date().toLocaleTimeString('fr-CH',{hour:'2-digit',minute:'2-digit'});
 }catch(e){wx=null;$('status').textContent='Prévisions indisponibles. Vérifie la connexion puis rouvre l’application.'}
 render();
 try{const[z,l]=await meteo('47.3769,46.0037','8.5417,8.9511','pressure_msl');
  const show=()=>{const v=z.hourly.pressure_msl[day*24+hour]-l.hourly.pressure_msl[day*24+hour];$('pressure').textContent=`Pression Zurich moins Lugano : ${v.toFixed(1)} hPa. `+(v<=-4?'Risque de foehn à vérifier.':v>=4?'Bise ou flux du nord à vérifier.':'Cela n’exclut ni foehn ni bise.')};
  show();document.addEventListener('click',show);$('hour').addEventListener('input',show);
 }catch{$('pressure').textContent='Gradient de pression indisponible.'}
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
