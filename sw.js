const CACHE_NAME='puente-mitos-app-v2';
const APP_FILES=[
  './','./index.html','./manifest.webmanifest',
  './style.css?v=rooms6','./pwa.js?v=1','./game.js?v=rooms6','./multiplayer.js?v=rooms6',
  './vendor/three.module.js','./vendor/three.core.js','./vendor/GLTFLoader.js','./vendor/BufferGeometryUtils.js',
  './assets/platform-logo.png','./assets/app-icon-192.png','./assets/app-icon-512.png','./assets/Itzel.glb'
];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_FILES)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(names=>Promise.all(names.filter(name=>name.startsWith('puente-mitos-app-')&&name!==CACHE_NAME).map(name=>caches.delete(name)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin)return;
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).then(response=>{
      if(response.ok)caches.open(CACHE_NAME).then(cache=>cache.put('./index.html',response.clone()));
      return response;
    }).catch(async()=>await caches.match('./index.html')||Response.error()));
    return;
  }
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
    if(response.ok)caches.open(CACHE_NAME).then(cache=>cache.put(request,response.clone()));
    return response;
  })));
});
