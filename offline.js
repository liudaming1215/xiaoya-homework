const Offline=(()=>{
 const version=document.querySelector('meta[name="sprout-build"]').content
 const standalone=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true
 const backupKey='sprout.backup.at'
 let ready=false,reg=null,updating=false,refreshing=false,status='正在准备离线文件',available=false
 function lastBackup(){try{return Number(localStorage.getItem(backupKey))||0}catch{return 0}}
 function reminder(){
  if(!revision)return ''
  const last=lastBackup()
  return '<div class="backupTip">'+(last?'上次发起导出 · '+day(last):'这台设备还没有导出记录。')+
   ((!last||Date.now()-last>=7*86400000)?' 建议保存一份 JSON 备份。':' 请确认文件已保存在「文件」中。')+'</div>'
 }
 function describe(){
  if(!ready)return status
  if(available)return '离线可用 · 有新版本'
  return navigator.onLine?'离线可用':'离线使用中'
 }
 function info(){
  const guide=standalone?'已从主屏幕打开。':'用 Safari 打开此页，轻点「共享」和「添加到主屏幕」，开启「作为网页 App 打开」后添加。'
  return '<h2>'+describe()+'</h2><p>'+guide+'</p>'+
   '<p>首次从主屏幕图标进入时，请先联网，等待显示「离线可用」。可开启飞行模式，关闭再从图标打开，确认能看到作业清单。</p>'+
   '<p>从旧版迁移时，请先在旧版导出 JSON，再从新图标进入并导入。Safari 标签页和主屏幕可能使用不同的存储空间。</p>'+
   '<small>小芽作业 '+version+' · 无需登录，记录在本机。移除应用或清除网站数据前请先备份。</small>'+
   '<div class="bottom">'+btn('cancel','关闭','outline')+btn(available?'applyUpdate':'checkUpdate',available?'切换新版':'检查更新','add')+'</div>'
 }
 function paint(){
  const state=document.getElementById('offlineState')
  if(!state)return
  state.dataset.ready=String(ready)
  state.textContent=describe()
  state.setAttribute('aria-label',describe()+'，轻点查看安装和更新说明')
  const help=document.querySelector('#installHelp')
  if(help)help.textContent=standalone?'离线状态与更新':'安装说明'
  const indicator=document.getElementById('welcomeState')
  if(indicator)indicator.textContent=standalone?describe()+'。如有旧数据，先导入备份。':'请添加到 iPad 主屏幕，再从图标打开并录入作业。'
 }
 function change(s){status=s;paint()}
 function requestCheck(sw,op='check'){
  return new Promise(resolve=>{
   const ch=new MessageChannel()
   const timer=setTimeout(()=>{ch.port1.close();resolve(null)},4500)
   ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data)}
   sw.postMessage(op,[ch.port2])
  })
 }
 async function verify(op='check'){
  if(!reg?.active)return
  const check=await requestCheck(reg.active,op)
  ready=!!check?.ready
  available=!!reg.waiting||!!(ready&&check.version!==version)
  change(ready?'离线可用':'离线文件不完整，请联网检查')
 }
 function watch(worker){
  if(!worker)return
  worker.addEventListener('statechange',()=>{
   if(worker.state==='installed'&&navigator.serviceWorker.controller){available=true;paint()}
   if(worker.state==='activated')verify().catch(()=>change('请重新检查离线状态'))
   if(worker.state==='redundant'&&!ready)change('离线准备失败，轻点重试')
  })
 }
 async function register(){
  if(!window.isSecureContext||!('serviceWorker' in navigator)){change('当前入口仅在线可用');return}
  try{
   reg=await navigator.serviceWorker.getRegistration('./')
   if(!reg||!reg.active)reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
   reg.onupdatefound=()=>watch(reg.installing)
   watch(reg.installing)
   if(reg.active)await verify()
   else{
    change('正在准备离线文件')
    navigator.serviceWorker.ready.then(()=>verify()).catch(()=>change('离线检查未完成'))
   }
  }catch{change('离线准备失败，轻点重试')}
 }
 async function action(op){
  if(op==='installInfo'){show(info());return true}
  if(op==='checkUpdate'){
   modal.close()
   if(!navigator.onLine){toast('设备离线，联网后可检查更新');return true}
   if(updating)return true
   updating=true
   try{
    if(!reg)await register()
    if(reg){
     const pending=await reg.update()
     if(pending.installing)watch(pending.installing)
     await verify(ready||pending.installing?'check':'repair')
     toast(available?'新版本已就绪，轻点离线状态切换':pending.installing?'正在下载新版本':ready?'当前版本已就绪':'未能确认离线文件，请联网重试')
    }else toast(status)
   }catch{toast('检查未完成，请确认网络和登录状态')}
   finally{updating=false}
   return true
  }
  if(op==='applyUpdate'){
   modal.close()
   if(changedDraft()||session.tasks.some(t=>t.run)){toast('请先确认清单或暂停计时，再切换版本');return true}
   if(!reg?.waiting)location.reload()
   else{refreshing=true;reg.waiting.postMessage('activate')}
   return true
  }
  return false
 }
 function start(){
  window.addEventListener('online',paint);window.addEventListener('offline',paint)
  if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('controllerchange',()=>{
   if(refreshing)location.reload()
   else verify().catch(()=>change('请重新检查离线状态'))
  })
  register()
 }
 function askPersistence(){
  if(standalone&&navigator.storage?.persist)navigator.storage.persist().catch(()=>{})
 }
 function exported(){try{localStorage.setItem(backupKey,String(Date.now()))}catch{}}
 return {paint,start,reminder,action,askPersistence,exported,standalone}
})()
