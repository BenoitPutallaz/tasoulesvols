'use strict';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const sv=(tag,a={},text)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in a)e.setAttribute(k,a[k]);if(text)e.textContent=text;return e};
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
const COMPASS=['N','NE','E','SE','S','SO','O','NO'],dirName=d=>COMPASS[Math.round(d/45)%8];
const WORD={g:'Idéal',l:'Faisable, orientation limite',y:'Limite de vent',r:'Décollage déconseillé',n:'Non évalué'},RANK={g:0,l:1,y:2,n:3,r:4};
let sites=[],wx=null,day=0,hour=Math.min(20,Math.max(8,new Date().getHours())),times=null,open=null,loaded=0;
const get=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json()};
const meteo=(lat,lon,vars)=>get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=${vars}&timezone=Europe%2FZurich&forecast_days=3`);

const secteurs=s=>!s?[]:Array.isArray(s[0])?s:[s];
function gap(d,[a,b]){const span=(b-a+360)%360,rel=(d-a+360)%360;return rel<=span?0:Math.min(rel-span,360-rel)}
const DEF={vy:20,vr:25,ry:25,rr:35};
let lim={...DEF};
const valid=l=>l&&Object.keys(DEF).every(k=>Number.isFinite(l[k])&&l[k]>=5&&l[k]<=60)&&l.vy<l.vr&&l.ry<l.rr;
try{const l=JSON.parse(store.get('limites'));if(valid(l))lim=l}catch{}
function rate(n,d,h){
 const x=wx?.[n]?.hourly,i=d*24+h,s=x?.wind_speed_10m[i],gu=x?.wind_gusts_10m[i],dir=x?.wind_direction_10m[i],rain=x?.precipitation[i],up=x?.wind_speed_800hPa[i];
 if(![s,gu,dir,rain].every(Number.isFinite))return{c:'n'};
 const site=sites[n],list=secteurs(site.secteur),v=Math.round(s),raf=Math.round(gu),stop=rain>0.1||v>=lim.vr||raf>=lim.rr;
 if(!list.length)return{c:stop?'r':'n',s,gu,dir,rain,up};
 const g=Math.min(...list.map(a=>gap(dir,a))),dansLimite=site.limite?secteurs(site.limite).some(a=>gap(dir,a)===0):g<=45;
 const c=stop||(g>11&&!dansLimite)?'r':v>=lim.vy||raf>=lim.ry||up>30?'y':g>11?'l':'g';
 return{c,s,gu,dir,rain,up};
}
function rose(site,w){
 const s=sv('svg',{viewBox:'0 0 100 100',class:'rose'}),p=(deg,r)=>`${50+r*Math.sin(deg*Math.PI/180)} ${50-r*Math.cos(deg*Math.PI/180)}`;
 s.append(sv('circle',{cx:50,cy:50,r:40}),...[[45,'o'],[11,'v']].flatMap(([m,cls])=>secteurs(m===45&&site.limite?site.limite:site.secteur).map(([x,y])=>{const k=m===45&&site.limite?0:m,a=x-k,b=Math.min(y+k,a+359.9+(y<x?-360:0));return sv('path',{class:cls,d:`M50 50L${p(a,40)}A40 40 0 ${b-a>180?1:0} 1 ${p(b,40)}Z`})})),sv('text',{x:46,y:9},'N'));
 if(w.dir!=null){const g=sv('g',{transform:`rotate(${w.dir} 50 50)`});g.append(sv('line',{x1:50,y1:12,x2:50,y2:42}),sv('polygon',{points:'50,52 43,38 57,38'}));s.append(g)}
 return s;
}
const link=(text,href)=>{const a=el('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a};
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
let AREAS={};
let regionToken=0,region=null;
async function loadRegion(){
 const token=++regionToken,pts=AREAS[$('area').value].points;region=null;$('regional').textContent='Chargement…';
 try{const data=await meteo(pts.map(p=>p[1]),pts.map(p=>p[2]),['temperature_2m','cloud_cover','weather_code','boundary_layer_height','cape','precipitation_probability','wind_speed_10m','wind_direction_10m','wind_gusts_10m',...[850,800,700,600].flatMap(l=>[`wind_speed_${l}hPa`,`wind_direction_${l}hPa`])]);
  if(token!==regionToken)return;region={pts,data};showRegion()}catch{if(token===regionToken)$('regional').textContent='Météo générale indisponible.'}
}
const icon=c=>c==null?'·':c===0?'☀️':c<3?'⛅':c===3?'☁️':c<50?'🌫️':c<70?'🌧️':c<80?'❄️':c<85?'🌦️':c<87?'🌨️':'⛈️';
function strip(x,d,hours){const r=el('div',null,'wx');for(const h of hours){const i=d*24+h,c=el('div',null,h===hour&&d===day?'on':'');c.append(el('small',h+' h'),el('span',icon(x.weather_code[i])),el('b',Math.round(x.temperature_2m[i])+'°'),el('small',dirName(x.wind_direction_10m[i])+' '+Math.round(x.wind_speed_10m[i])),el('small','raf. '+Math.round(x.wind_gusts_10m[i])));r.append(c)}return r}
function meanDir(list){let a=0,b=0;for(const d of list){a+=Math.sin(d*Math.PI/180);b+=Math.cos(d*Math.PI/180)}return(Math.atan2(a,b)*180/Math.PI+360)%360}
function showRegion(){
 if(!region)return;const i=day*24+hour,all=region.data.map(x=>x.hourly);
 const head=el('div',null,'general');for(const[label,key]of[['Au sol','wind_direction_10m'],['Vers 2000 m','wind_direction_800hPa']]){const d=meanDir(all.map(x=>x[key][i])),c=el('div');c.append(el('small',label),el('b',dirName(d)),el('small',`vient du ${dirName(d)} à ${hour} h`));head.append(c)}
 $('regional').replaceChildren(el('h2','Vent général, '+dayName(day)),head,...region.pts.map(([name],n)=>{const x=all[n],d=el('details'),s=el('summary');s.append(el('b',name),` : ${dirName(x.wind_direction_10m[i])} ${Math.round(x.wind_speed_10m[i])} km/h`);d.append(s,strip(x,day,[9,12,15,18]),el('b',`Vent en altitude à ${hour} h`),altitude(x,i));d.open=n===0;return d}));
}
let press=null,sub='Météo';
function drawFoehn(){
 if(!press)return;const v=press.slice(day*24,day*24+24),y=p=>70-Math.max(-12,Math.min(12,p))*5,X=i=>i*300/23,s=sv('svg',{viewBox:'0 0 300 140',class:'foehn'});
 s.append(sv('rect',{x:0,y:y(12),width:300,height:y(4)-y(12),class:'bise'}),sv('rect',{x:0,y:y(-4),width:300,height:y(-12)-y(-4),class:'sud'}),sv('line',{x1:0,y1:70,x2:300,y2:70,class:'axe'}),sv('polyline',{points:v.map((p,i)=>`${X(i)},${y(p)}`).join(' ')}),sv('circle',{cx:X(hour),cy:y(v[hour]),r:4}),sv('text',{x:4,y:14},'Bise / nord (+4 hPa et plus)'),sv('text',{x:4,y:134},'Foehn du sud (−4 hPa et moins)'));
 for(const h of[6,12,18])s.append(sv('text',{x:X(h)-8,y:82},h+' h'));
 $('pressure').replaceChildren(el('b','Diagramme foehn, '+dayName(day)),s,el('span',`À ${hour} h : ${v[hour].toFixed(1)} hPa. Une valeur faible n’exclut ni foehn ni bise.`));
}
const WAPI='https://winds.mobi/api/2.3/stations/';
const direct=b=>'https://winds.mobi/map/'+encodeURIComponent(b.id)+(Number.isFinite(b.lat)?`?latitude=${b.lat}&longitude=${b.lon}&zoom=12`:'');
const age=m=>Math.round((Date.now()/1000-m._id)/60);
const mesure=m=>m&&[m['w-avg'],m['w-max'],m['w-dir'],m._id].every(Number.isFinite)?`${dirName(m['w-dir'])} ${Math.round(m['w-avg'])} km/h, raf. ${Math.round(m['w-max'])}`:null;
const km=(a,b,c,d)=>Math.hypot((c-a)*111,(d-b)*77);
async function panel(b,box){
 box.replaceChildren(el('p','Lecture de la balise…'));const out=[];
 try{const m=(await get(WAPI+encodeURIComponent(b.id)+'/')).last,txt=mesure(m);if(!txt)throw Error('aucune mesure');
  out.push(el('b',txt,'big'),el('small',age(m)>30?`⚠️ Mesure ancienne : ${age(m)} min`:`Il y a ${age(m)} min`));
  try{const h=await get(WAPI+encodeURIComponent(b.id)+'/historic/?duration=3600');const tb=el('table');
   for(const r of[...h].sort((x,y)=>y._id-x._id).slice(0,8)){const v=mesure(r);if(!v)continue;const tr=el('tr');tr.append(el('td',new Date(r._id*1000).toLocaleTimeString('fr-CH',{hour:'2-digit',minute:'2-digit'})),el('td',v));tb.append(tr)}out.push(el('small','Dernière heure'),tb)}catch{}
 }catch(e){out.push(el('p',`Lecture directe impossible (${e.message}).`))}
 const p=el('p',null,'links');p.append(link('Page de cette balise',direct(b)));out.push(p);box.replaceChildren(...out);
}
async function balises(site,box){
 box.replaceChildren(el('p','Recherche des balises proches…'));let list=[];
 try{const d=await get(`${WAPI}?near-lat=${site.lat}&near-lon=${site.lon}&near-distance=12000&limit=4`);
  list=d.map(x=>({id:x._id,name:x.short||x.name||x._id,alt:x.alt,last:x.last,lat:x.loc?.coordinates[1],lon:x.loc?.coordinates[0],dist:x.loc?km(site.lat,site.lon,x.loc.coordinates[1],x.loc.coordinates[0]):null}))}catch{}
 if(!list.length)list=site.balises;
 if(!list.length){box.replaceChildren(el('p','Aucune balise trouvée près de ce déco.'));return}
 box.replaceChildren(...list.map(b=>{const d=el('details',null,'balise'),s=el('summary'),inner=el('div'),v=mesure(b.last);
  s.append(el('b',b.name),el('small',[b.alt&&Math.round(b.alt)+' m',b.dist!=null&&b.dist.toFixed(1)+' km',v&&age(b.last)<=30&&v].filter(Boolean).join(' · ')));
  d.append(s,inner);d.ontoggle=()=>{if(d.open)panel(b,inner)};return d}));
}
function detail(site,n){
 const box=el('div'),bar=el('div',null,'sub'),body=el('div');const x=wx?.[n]?.hourly,i=day*24+hour,w=rate(n,day,hour);
 const lines=rows=>{const tb=el('table');for(const[k,v]of rows){if(!v)continue;const tr=el('tr'),td=el('td');td.append(v);tr.append(el('td',k),td);tb.append(tr)}return tb};
 const links=(...a)=>{const p=el('p',null,'links');p.append(...a.map(([k,u])=>link(k,u)));return p};
 const pages={
  'Météo':()=>x?[strip(x,day,[8,10,12,14,16,18,20]),lines([['Nuages',x.cloud_cover[i]+' %'],['Risque de pluie',x.precipitation_probability[i]+' %'],['Vent à 10 m',w.s!=null&&`${dirName(w.dir)} ${Math.round(w.s)} km/h`],['Rafales',w.gu!=null&&Math.round(w.gu)+' km/h']]),...(site.webcam?[links(['📷 Webcams du secteur',site.webcam])]:[])]:[el('p','Prévision indisponible.')],
  'Vent':()=>{const box=el('div');balises(site,box);return[x?altitude(x,i):el('p','Indisponible.'),el('b','Balises proches'),box]},
  'Thermiques':()=>[lines([['Couche convective (modèle)',Number.isFinite(x?.boundary_layer_height[i])&&Math.round(x.boundary_layer_height[i])+' m au-dessus du sol'],['Énergie orageuse (CAPE)',Number.isFinite(x?.cape[i])&&Math.round(x.cape[i])+' J/kg']]),el('small','Indication du modèle, ce n’est pas un plafond garanti.'),links(['Meteo-Parapente',`https://meteo-parapente.com/v5/#/${site.lat},${site.lon},12`],['Carte thermique kk7',`https://thermal.kk7.ch/#${site.lat},${site.lon},13z`],['SoaringMeteo','https://soaringmeteo.org/'])],
  'Dangers':()=>[lines([['Sur ce site',site.danger||'Aucune remarque relevée : cela ne veut pas dire sans danger.'],['Pluie',w.rain>0.1&&'Prévue à cette heure'],['Vent en altitude',w.up>30&&`${Math.round(w.up)} km/h vers 2000 m`]]),el('small','Câbles, foehn et espace aérien : à contrôler avant chaque vol.'),links(['DABS','https://www.skybriefing.com/'],['BlueLift','https://bluelift.ch/'])],
  'Infos':()=>{const out=[lines([['Altitude',site.alt&&site.alt+' m'],['Orientation',site.orientation],['Coordonnées',`${site.lat}, ${site.lon}`],['Accès',site.access],['Difficulté',site.difficulty],['Saison',site.period],['Source',site.source&&link('Fiche d’origine',site.source)]]),links(['Y aller',`https://www.google.com/maps/dir/?api=1&destination=${site.lat},${site.lon}`])];if(site.infos)out.push(links(['Descriptif Paragliding Map',site.infos]));const rb=el('button','Signaler une erreur');rb.onclick=()=>report(site);out.push(rb);if(site.mine){const b=el('button','Supprimer ce déco');b.onclick=()=>{saveMine(mine().filter(m=>m.name!==site.name));location.reload()};out.push(b)}return out},
  'Clubs':()=>[el('b','Club du secteur'),site.clubs?.length?links(...site.clubs):el('p','Pas de club identifié pour ce décollage.'),el('b','Écoles'),site.ecoles?.length?links(...site.ecoles):el('p','Aucune école identifiée.')],
  'Cross':()=>[el('p',site.cross||'Pas encore de parcours établi à partir de vols réels pour ce décollage.'),links(['Vols XContest autour de ce déco',`https://www.xcontest.org/world/en/flights-search/?list%5Bsort%5D=pts&filter%5Bpoint%5D=${site.lon}+${site.lat}&filter%5Bradius%5D=500`])]
 };
 const open_=k=>{sub=k;body.replaceChildren(...pages[k]());for(const b of bar.children)b.className=b.textContent===k?'on':''};
 for(const k in pages){const b=el('button',k);b.onclick=()=>open_(k);bar.append(b)}
 if(site.photo){const im=el('img',null,'photo');im.alt='Décollage '+site.name;im.onerror=()=>im.remove();im.src=site.photo;box.append(im)}box.append(bar,body);open_(sub);return box;
}
const dayName=d=>{const t=wx?.[0]?.hourly.time[d*24];return t?new Date(t).toLocaleDateString('fr-CH',{weekday:'short',day:'numeric',month:'numeric'}):['J','J+1','J+2'][d]};
const merc=(lat,lon)=>{const k=256*2**11,r=lat*Math.PI/180;return[(lon+180)/360*k,(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*k]};
let view=null,mapRows=[],picked=null,base='ch.swisstopo.swissimage',moved=0;
const tiles=new Map(),pts=new Map();
let lands=[],showLands=true;
function drawMap(rows){
 mapRows=rows;const svg=$('map');
 if(!view){const[x,y]=merc(46.27,6.97);view={x,y,w:520}}
 const h=view.w*1.25,x0=view.x-view.w/2,y0=view.y-h/2,z=Math.max(8,Math.min(17,Math.round(11+Math.log2((svg.clientWidth||360)*1.4/view.w)))),size=256*2**(11-z),nodes=[];
 for(let i=Math.floor(x0/size);i<=(x0+view.w)/size;i++)for(let j=Math.floor(y0/size);j<=(y0+h)/size;j++){
  const k=`${base}/${z}/${i}/${j}`;if(!tiles.has(k))tiles.set(k,sv('image',{href:`https://wmts.geo.admin.ch/1.0.0/${base}/default/current/3857/${z}/${i}/${j}.jpeg`,x:i*size,y:j*size,width:size*1.004,height:size*1.004}));nodes.push(tiles.get(k))}
 const u=view.w/(svg.clientWidth||360),seen={},groups=[];
 if(showLands)for(const a of lands){const[x,y]=merc(a.lat,a.lon),g=sv('g',{class:'land',transform:`translate(${x} ${y}) scale(${u})`});g.append(sv('rect',{x:-10,y:-10,width:20,height:20,rx:5}),sv('text',{y:4},'A'));g.onclick=()=>{if(moved<8){const c=$('pick'),d=el('div');picked=null;d.append(el('b','Atterrissage : '+a.name),el('small',(a.note+' Certains terrains demandent une autorisation.').trim()+' '),link('Panneau FSVL','https://www.shv-fsvl.ch/fileadmin/files/redakteure/Allgemein/Sicherheit/SHVInfotafeln/DentsDuMidi_A4.pdf'));c.className='box pick n';c.hidden=false;c.replaceChildren(d)}};nodes.push(g)}
 for(const r of rows){let[x,y]=merc(r.s.lat,r.s.lon);const key=r.s.lat+','+r.s.lon,k=seen[key]=(seen[key]||0)+1;x+=(k-1)*30*u;const g=groups.find(g=>Math.hypot(g.x-x,g.y-y)<28*u);if(g)g.list.push(r);else groups.push({x,y,list:[r]})}
 for(const{x,y,list}of groups){if(list.length>1){const c=list.reduce((a,r)=>RANK[r.w.c]<RANK[a]?r.w.c:a,'r'),g=sv('g',{class:'pin '+c,transform:`translate(${x} ${y}) scale(${u})`});g.append(sv('circle',{r:17}),sv('text',{y:5},list.length));g.onclick=()=>{if(moved<8){view.x=x;view.y=y;zoom(.5)}};nodes.push(g);continue}
  const{s,n,w}=list[0];
  const pin=sv('g',{class:'pin '+w.c,transform:`translate(${x} ${y}) scale(${u*(picked===n?1.4:1)})`});
  pin.append(sv('circle',{r:13}),w.dir!=null?sv('path',{d:'M0 9L-6 -6L0 -3L6 -6Z',transform:`rotate(${w.dir})`}):sv('circle',{r:3,class:'dot'}));
  if(view.w<260||picked===n)pin.append(sv('text',{y:27},s.name));
  pin.onclick=()=>{if(moved<8){picked=n;drawMap(mapRows)}};nodes.push(pin)}
 svg.setAttribute('viewBox',`${x0} ${y0} ${view.w} ${h}`);svg.replaceChildren(...nodes);
 const r=rows.find(r=>r.n===picked),card=$('pick');card.hidden=!r;
 if(r){card.className='box pick '+r.w.c;const d=el('div'),b=el('button','Ouvrir la fiche');b.onclick=()=>{open=r.n;sub='Météo';show('vols');render();$('s'+r.n).scrollIntoView()};d.append(el('b',r.s.name),el('span',WORD[r.w.c],'verdict'),el('small',r.w.s!=null?` ${dirName(r.w.dir)} ${Math.round(r.w.s)} km/h`:''),b);card.replaceChildren(rose(r.s,r.w),d)}
}
const zoom=f=>{view.w=Math.max(20,Math.min(1600,view.w*f));drawMap(mapRows)};
{const m=$('map');
 m.onpointerdown=e=>{if(!pts.size)moved=0;pts.set(e.pointerId,[e.clientX,e.clientY])};
 m.onpointermove=e=>{const old=pts.get(e.pointerId);if(!old||!view)return;const dx=e.clientX-old[0],dy=e.clientY-old[1],u=view.w/m.clientWidth,other=[...pts].find(p=>p[0]!==e.pointerId);
  moved+=Math.abs(dx)+Math.abs(dy);pts.set(e.pointerId,[e.clientX,e.clientY]);
  if(other){const[ox,oy]=other[1],a=Math.hypot(old[0]-ox,old[1]-oy),b=Math.hypot(e.clientX-ox,e.clientY-oy);if(a&&b)zoom(a/b)}else if(moved>=8){view.x-=dx*u;view.y-=dy*u;drawMap(mapRows)}};
 for(const k of['pointerup','pointercancel','pointerleave'])m.addEventListener(k,e=>pts.delete(e.pointerId));
 m.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?1.2:.83)};
 $('zin').onclick=()=>zoom(.6);$('zout').onclick=()=>zoom(1.67);
 $('atter').onclick=()=>{showLands=!showLands;drawMap(mapRows)};
 $('layer').onclick=()=>{const sat=base.endsWith('swissimage');base=sat?'ch.swisstopo.pixelkarte-grau':'ch.swisstopo.swissimage';$('layer').textContent=sat?'Vue satellite':'Vue carte';drawMap(mapRows)};
}
function extras(rows){
 const first=day===0?Math.max(9,new Date().getHours()):9,best=[];
 for(const r of rows){let run=0,len=0,end=0;for(let h=first;h<=19;h++){run='gl'.includes(rate(r.n,day,h).c)?run+1:0;if(run>len){len=run;end=h}}if(len)best.push({...r,len,from:end-len+1,to:end})}
 best.sort((a,b)=>b.len-a.len||(a.t??0)-(b.t??0));
 $('podium').replaceChildren(el('b','Où voler '+dayName(day)+' ?'),...(best.length?best.slice(0,3).map((r,i)=>{const b=el('button',`${['🥇','🥈','🥉'][i]} ${r.s.name} · ${r.from===r.to?r.from+' h':r.from+' à '+r.to+' h'}${r.t!=null?' · '+Math.round(r.t)+' min':''}`);b.onclick=()=>{hour=r.from;open=r.n;sub='Météo';show('vols');render();$('s'+r.n).scrollIntoView()};return b}):[el('p',wx?'Aucun créneau vert sur ces sites.':'Prévisions indisponibles.')]));
 const chips=[],chip=(text,bad)=>chips.push(el('span',text,bad?'chip bad':'chip'));
 if(press){const v=press.slice(day*24+9,day*24+20);chip(Math.min(...v)<=-4?'⚠️ Foehn possible':'Foehn : pas de signal',Math.min(...v)<=-4);chip(Math.max(...v)>=4?'⚠️ Bise / nord':'Bise : pas de signal',Math.max(...v)>=4)}else chip('Foehn et bise non évalués',true);
 if(wx){const hs=wx.flatMap(x=>[...Array(11).keys()].map(k=>[x.hourly,day*24+9+k])),gust=Math.round(Math.max(...hs.map(([x,i])=>x.wind_gusts_10m[i]||0))),storm=hs.some(([x,i])=>x.weather_code[i]>=95||x.cape[i]>800);chip(`${gust>=lim.rr?'⚠️ ':''}Rafales max ${gust} km/h`,gust>=lim.rr);chip(storm?'⚠️ Risque d’orage':'Orage : pas de signal',storm)}
 $('flags').replaceChildren(...chips);
}
function report(site){navigator.clipboard?.writeText(site.name).catch(()=>{});window.open('https://docs.google.com/forms/d/e/1FAIpQLScduIg-ETAESc3Kwr-l3sdwAioIXwE57GRptwopPKmcl2sm1w/viewform','_blank','noopener')}
let favOpen=true;
function favoris(){try{const a=JSON.parse(store.get('favoris')||'[]');return Array.isArray(a)?a:[]}catch{return[]}}
function showLimits(){
 for(const k in DEF)$(k).value=lim[k];
 $('leg-y').textContent=`Vent dès ${lim.vy} ou rafales dès ${lim.ry}`;$('leg-r').textContent=`Décollage déconseillé : vent dès ${lim.vr}, rafales dès ${lim.rr}`;
}
$('lSave').onclick=()=>{const l=Object.fromEntries(Object.keys(DEF).map(k=>[k,Number($(k).value)]));if(!valid(l)){$('lMsg').textContent='Valeurs entre 5 et 60, et l’orange doit être plus bas que le rouge.';return}lim=l;store.set('limites',JSON.stringify(l));showLimits();render();$('lMsg').textContent='Limites enregistrées sur ce téléphone.'};
$('lReset').onclick=()=>{lim={...DEF};store.set('limites',JSON.stringify(lim));showLimits();render();$('lMsg').textContent='Limites d’origine rétablies.'};
showLimits();
function render(){
 showRegion();
 $('hour').value=hour;$('hourOut').textContent=hour+' h';
 $('days').replaceChildren(...[0,1,2].map(d=>{const b=el('button',dayName(d),d===day?'on':'');b.onclick=()=>{day=d;render()};return b}));
 const max=+$('max').value,c=$('canton').value;
 const rows=sites.map((s,n)=>({s,n,w:rate(n,day,hour),t:times?.[n]})).filter(r=>(!c||r.s.canton===c)&&(!max||!times||r.t<=max)).sort((a,b)=>RANK[a.w.c]-RANK[b.w.c]||(a.t??0)-(b.t??0)||a.s.name.localeCompare(b.s.name,'fr'));
 $('list').replaceChildren(...rows.map(({s,n,w,t})=>{
  const card=el('details',null,'site '+w.c),head=el('summary'),txt=el('div');card.id='s'+n;
  txt.append(el('b',s.name),el('span',WORD[w.c],'verdict'),el('small',(w.s!=null?` ${dirName(w.dir)} ${Math.round(w.s)} km/h`:'')+(t!=null?`, ${Math.round(t)} min de route`:'')));
  const strip=el('div',null,'strip');for(let h=8;h<=20;h++)strip.append(el('i',null,rate(n,day,h).c+(h===hour?' now':'')));txt.append(strip);const fav=favoris().includes(s.name),star=el('button',fav?'★':'☆','star'+(fav?' on':''));card.dataset.nom=s.name;star.setAttribute('aria-label',fav?'Retirer des favoris':'Ajouter aux favoris');star.setAttribute('aria-pressed',fav);star.onclick=e=>{e.preventDefault();e.stopPropagation();store.set('favoris',JSON.stringify(fav?favoris().filter(x=>x!==s.name):[...favoris(),s.name]));render()};head.append(rose(s,w),txt,star);card.append(head);
  const fill=()=>{if(card.children.length<2)card.append(detail(s,n))};
  if(open===n){card.open=true;fill()}
  card.ontoggle=()=>{if(!card.isConnected)return;if(card.open){open=n;fill()}else if(open===n)open=null};
  return card;
 }));
 const good=rows.filter(r=>r.w.c==='g'||r.w.c==='l');$('hero').textContent=!wx?'Prévisions indisponibles':good.length?`${good.length} déco${good.length>1?'s':''} idéal ou faisable à ${hour} h`:`Aucun déco au vert à ${hour} h`;
 const favs=favoris(),cards=[...$('list').children],mineCards=cards.filter(c=>favs.includes(c.dataset.nom));
 if(mineCards.length){const box=el('details',null,'favs'),sum=el('summary',`★ Mes décos favoris (${mineCards.length})`);box.open=favOpen;box.ontoggle=()=>{if(box.isConnected)favOpen=box.open};box.append(sum,...mineCards);$('list').replaceChildren(box,...cards.filter(c=>!mineCards.includes(c)))}
 if(!rows.length)$('list').append(el('p','Aucun décollage avec ces filtres. Augmente le temps de trajet.'));
 drawMap(rows);drawFoehn();extras(rows);
}
async function load(){
 try{const vars=['wind_speed_10m','wind_direction_10m','wind_gusts_10m','precipitation','precipitation_probability','temperature_2m','cloud_cover','weather_code','boundary_layer_height','cape',...[850,800,700,600].flatMap(l=>[`wind_speed_${l}hPa`,`wind_direction_${l}hPa`])];
  const data=await meteo(sites.map(s=>s.lat),sites.map(s=>s.lon),vars);
  if(data.length!==sites.length)throw Error('réponse incomplète');
  wx=data;loaded=Date.now();$('status').textContent='Prévisions Open-Meteo chargées à '+new Date().toLocaleTimeString('fr-CH',{hour:'2-digit',minute:'2-digit'});
 }catch(e){wx=null;$('status').textContent='Prévisions indisponibles. Vérifie la connexion puis rouvre l’application.'}
 render();
 try{const[z,l]=await meteo('47.3769,46.0037','8.5417,8.9511','pressure_msl');press=z.hourly.pressure_msl.map((p,i)=>p-l.hourly.pressure_msl[i]);render()}catch{$('pressure').textContent='Diagramme foehn indisponible.'}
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
function show(tab){for(const s of document.querySelectorAll('[data-tab]'))s.hidden=s.dataset.tab!==tab;for(const b of document.querySelectorAll('[data-go]'))b.className=b.dataset.go===tab?'on':'';if(tab==='carte')drawMap(mapRows)}
for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>{show(b.dataset.go);scrollTo(0,0)};
function mine(){try{const a=JSON.parse(store.get('mine')||'[]');return Array.isArray(a)?a:[]}catch{return[]}}
function saveMine(a){store.set('mine',JSON.stringify(a))}
$('mAdd').onclick=()=>{const num=id=>parseFloat($(id).value.replace(',','.')),name=$('mName').value.trim(),lat=num('mLat'),lon=num('mLon'),d=+$('mDir').value;
 if(!name||!(lat>45&&lat<48)||!(lon>5&&lon<11)){$('mMsg').textContent='Vérifie le nom et les coordonnées.';return}
 saveMine([...mine(),{name,lat,lon,alt:num('mAlt')||null,orientation:COMPASS[d/45],secteur:[d,d],canton:'Mes sites',access:'Non renseigné',difficulty:'Non renseignée',period:'',danger:'Déco ajouté par toi, non vérifié.',balises:[],mine:true}]);location.reload()};
$('go').onclick=()=>route();
$('gps').onclick=()=>navigator.geolocation.getCurrentPosition(p=>route([p.coords.longitude,p.coords.latitude]),()=>$('routeMsg').textContent='Position refusée. Saisis une ville.');
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-loaded>18e5){load();if(AREAS[$('area').value])loadRegion()}});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
get('regions.json').then(a=>{AREAS=a;$('area').replaceChildren(...Object.entries(a).map(([k,r])=>{const o=el('option',r.nom);o.value=k;return o}));loadRegion()}).catch(()=>$('regional').textContent='Météo générale indisponible.');
get('atterros.json').then(a=>{lands=a;if(view)drawMap(mapRows)}).catch(()=>{});
get('data.json').then(d=>{sites=d.filter(s=>s.lat).concat(mine());$('pending').replaceChildren(...d.filter(s=>!s.lat).map(s=>{const p=el('p',s.name+(s.alt?`, ${s.alt} m `:' ')+(s.note?`. ${s.note} `:''));p.append(link('voir la source',s.source));return p}));render();load()}).catch(()=>$('status').textContent='Fichier data.json illisible.');
