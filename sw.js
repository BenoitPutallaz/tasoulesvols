// Réseau d'abord : chaque mise à jour GitHub arrive sur le téléphone. Cache seulement hors connexion.
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{if(res.ok){const c=res.clone();caches.open('app').then(k=>k.put(r,c))}return res}).catch(()=>caches.match(r)))});
