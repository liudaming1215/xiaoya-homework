// 仅缓存应用自己的静态文件。作业、登录、备份和其他请求不进入缓存。
const VERSION='3.0.2'
const PREFIX='sprout-static-'+self.registration.scope+'-'
const CACHE=PREFIX+VERSION
const SHELL=new URL('./',self.location).href
const resources=['./','parent.css','storage.js','parent.js','offline.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png']
const urls=resources.map(file=>new URL(file,SHELL).href)

async function install(repair=false){
 const cache=await caches.open(CACHE)
 try{
  const files=await Promise.all(urls.map(async url=>{
   const response=await fetch(url,{cache:'no-store',credentials:'same-origin',redirect:'error'})
   if(!response.ok || response.type!=='basic')throw Error('文件未就绪')
   if(url===SHELL){
    const page=await response.clone().text()
    if(!page.includes('name="sprout-build" content="'+VERSION+'"'))throw Error('版本不一致')
   }else if((response.headers.get('content-type')||'').includes('text/html'))throw Error('文件类型不匹配')
   return [url,response]
  }))
  await Promise.all(files.map(([url,response])=>cache.put(url,response)))
 }catch(e){if(!repair)await caches.delete(CACHE);throw e}
}
self.addEventListener('install',event=>event.waitUntil(install()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const old=(await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE)
 await Promise.all(old.map(k=>caches.delete(k)))
 await self.clients.claim()
})()))
self.addEventListener('message',event=>{
 if(event.data==='activate')event.waitUntil(self.skipWaiting())
 if(event.data==='check'||event.data==='repair')event.waitUntil((async()=>{
  if(event.data==='repair'){
   try{await install(true)}catch{event.ports[0]?.postMessage({ready:false,version:VERSION});return}
  }
  const cache=await caches.open(CACHE)
  const all=await Promise.all(urls.map(u=>cache.match(u,{ignoreVary:true})))
  event.ports[0]?.postMessage({ready:all.every(Boolean),version:VERSION})
 })())
})
self.addEventListener('fetch',event=>{
 const request=event.request
 if(request.method!=='GET')return
 const target=new URL(request.url)
 if(target.origin!==self.location.origin)return
 const path=target.origin+target.pathname
 const key=request.mode==='navigate'&&[SHELL,SHELL+'index.html'].includes(path)&&!target.search?SHELL:request.url
 if(!urls.includes(key))return
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE)
  const saved=await cache.match(key,{ignoreVary:true})
  if(saved)return saved
  return fetch(request)
 })())
})
