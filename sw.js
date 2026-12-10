importScripts('js/plant-photo-cache.js');
const CACHE='tanulo-v1.4.41';
const SCOPE=new URL('./',self.location.href).href;
const FILES=['./','index.html','favicon.ico','css/style.css?v=1.4.41','js/app.js?v=1.4.41','js/api.js?v=1.4.41','js/tasks.js?v=1.4.41','js/matching.js?v=1.4.41','js/learning.js?v=1.4.41','js/garden-practice.js?v=1.4.41','js/lessons.js?v=1.4.41','js/garden-lessons.js?v=1.4.41','js/plant-catalog.js?v=1.4.41','js/plant-photo-cache.js','js/plant-illustrations.js?v=1.4.41','js/domain.js','js/plants.js?v=1.4.41','manifest.webmanifest','assets/vendor/bootstrap.min.css','assets/diszkertek-logo.png','assets/favicon.svg','assets/icon-32.png','assets/icon-180.png','assets/icon-192.png','assets/icon-512.png','assets/icon-maskable-512.png','assets/share.png',...['pyracantha','taxus','hedera','ligustrum','hosta','hemerocallis','spiraea','forsythia','lavandula','buddleja'].map(id=>`assets/plants/${id}.jpg`)];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(path=>new Request(new URL(path,SCOPE).href,{cache:'reload'}))))));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('tanulo-')&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(SCOPE))return;
  if(request.mode!=='navigate'&&![...FILES,...CATALOG_PHOTOS].some(path=>new URL(path,SCOPE).pathname===url.pathname))return;
  event.respondWith((async()=>{
    if(request.mode==='navigate'){try{const response=await fetch(request);if(response.ok)return response;}catch{}return (await caches.match(new URL('index.html',SCOPE).href))||Response.error();}
    if(url.pathname===new URL('js/plant-catalog.js',SCOPE).pathname){
      try{
        const response=await fetch(request,{cache:'no-cache'});
        if(response.ok){
          try{await (await caches.open(CACHE)).put(request,response.clone());}catch{}
          return response;
        }
      }catch{}
    }
    const saved=await caches.match(request);if(saved)return saved;
    const response=await fetch(request);
    if(response.ok&&CATALOG_PHOTOS.some(path=>new URL(path,SCOPE).pathname===url.pathname)){try{const cache=await caches.open(CACHE);await cache.put(request,response.clone());const photos=(await cache.keys()).filter(key=>new URL(key.url).pathname.includes('/assets/catalog/'));for(const old of photos.slice(0,Math.max(0,photos.length-80)))await cache.delete(old);}catch{}}
    return response;
  })());
});
