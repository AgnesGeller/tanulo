const CACHE='tanulo-v1.3.1';
const SCOPE=new URL('./',self.location.href).href;
const FILES=['./','index.html','favicon.ico','css/style.css?v=1.3.1','js/app.js?v=1.3.1','js/api.js?v=1.3.1','js/tasks.js?v=1.3.1','js/matching.js?v=1.3.1','js/learning.js?v=1.3.1','js/lessons.js?v=1.3.1','js/domain.js','js/plants.js?v=1.3.1','manifest.webmanifest','assets/vendor/bootstrap.min.css','assets/diszkertek-logo.png','assets/favicon.svg','assets/icon-32.png','assets/icon-180.png','assets/icon-192.png','assets/icon-512.png','assets/icon-maskable-512.png','assets/share.png',...['pyracantha','taxus','hedera','ligustrum','hosta','hemerocallis','spiraea','forsythia','lavandula','buddleja'].map(id=>`assets/plants/${id}.jpg`)];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(path=>new Request(new URL(path,SCOPE).href,{cache:'reload'}))))));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('tanulo-')&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(SCOPE))return;
  if(request.mode!=='navigate'&&!FILES.some(path=>new URL(path,SCOPE).pathname===url.pathname))return;
  event.respondWith((async()=>{
    if(request.mode==='navigate'){try{const response=await fetch(request);if(response.ok)return response;}catch{}return (await caches.match(new URL('index.html',SCOPE).href))||Response.error();}
    return (await caches.match(request))||fetch(request);
  })());
});
