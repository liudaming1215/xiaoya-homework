// 家长区使用确认前的本次清单草稿，档案、目录和已完成作业的复核单独保存。
const familyUI = {
 tab:'plan', filter:'', limit:14, period:'week', anchor:'', detail:'', baseline:'',
}
const gradeNames=['','一','二','三','四','五','六']
const strip=s=>esc(s).replaceAll("'","&#39;")
const styleFor=name=>Object.hasOwn(subjects,name)?subjects[name]:subjects.其他
const bySubject=id=>data.catalog.subject.find(s=>s.id===id)
const template=id=>data.catalog.homework_template.find(t=>t.id===id)
const usableSubjects=()=>data.catalog.subject.filter(s=>!s.hidden)
const shortcuts=s=>data.catalog.homework_template.filter(t=>t.subjectId===s.id&&!t.hidden)
const prevPlan=()=>Object.keys(db).sort().reverse().find(k=>k<draft.key)
const changedDraft=()=>view==='parent'&&familyUI.baseline!==JSON.stringify(draft)
const copy=x=>JSON.parse(JSON.stringify(x))
function fromTemplate(t){
 return {...task(bySubject(t.subjectId).name,t.title),templateId:t.id}
}
function titleForProfile(){
 const {nickname,grade}=data.profile
 return (nickname?esc(nickname)+' · ':'')+gradeNames[grade]+'年级'
}
function subjectLabel(name){
 const [ic,bg,c]=styleFor(name)
 return '<span class="subjectName" style="color:'+c+'"><span style="background:'+bg+'">'+icon(ic,18)+'</span>'+esc(name)+'</span>'
}
function panelTop(title,action=''){
 return '<div class="row topLine"><h2>'+title+'</h2>'+action+'</div>'
}
function fieldError(msg){
 const out=$('#problem')
 if(out)out.textContent=msg
}
function popForm(title,content,ok,handler){
 show('<form id="parentForm">'+panelTop(title,btn('cancel',icon('close'),'','aria-label="关闭"'))+content+
  '<div id="problem" role="alert"></div><div class="bottom">'+btn('cancel','取消','outline')+
  '<button type="submit" class="primary">'+ok+'</button></div></form>')
 const form=$('#parentForm')
 form.onsubmit=async e=>{
  e.preventDefault()
  if(form.dataset.pending)return
  form.dataset.pending='yes'
  try{await handler()}catch(err){fail(err)}
  finally{delete form.dataset.pending}
 }
}
function editTask(j){
 const existing=draft.tasks[j]
 const choices=data.catalog.subject.filter(s=>!s.hidden||s.name===existing?.sub)
 const chosen=existing?.sub||choices[0].name
 let linked=existing?.templateId
 popForm(j<0?'添加作业':'编辑作业',
  '<label for="subject">学科</label><select id="subject">'+choices.map(s=>'<option value="'+strip(s.name)+'" '+(s.name===chosen?'selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select>'+
  '<label for="title">作业内容</label><input id="title" maxlength="64" required placeholder="例如，口算本第 12 页" value="'+strip(existing?.title||'')+'"><div class="chips"></div><small id="association"></small>',
  j<0?'添加到清单':'保存修改',()=>{
   const title=$('#title').value.trim(),sub=$('#subject').value
   if(!title)return fieldError('请填写作业内容。')
   const row=task(sub,title)
   if(existing?.id)Object.assign(row,{id:existing.id,segments:[],legacy:false,legacyMs:0})
   if(linked)row.templateId=linked
   draft.tasks[j<0?draft.tasks.length:j]=row
   modal.close();redrawPlan()
  })
 function chips(){
  const subject=data.catalog.subject.find(s=>s.name===$('#subject').value)
  $('.chips').innerHTML=shortcuts(subject).map(t=>btn('use:'+t.id,esc(t.title),linked===t.id?'picked':'')).join('')
  $('#association').innerHTML=linked?'归入「'+esc(template(linked).title)+'」统计　'+btn('unlink','取消关联','link'):'轻点常用作业可填入内容。'
 }
 $('#subject').onchange=()=>{linked=null;chips()}
 $('#parentForm').onclick=e=>{
  const op=e.target.closest('button')?.dataset.op||''
  if(op.startsWith('use:')){linked=op.slice(4);$('#title').value=template(linked).title;chips()}
  if(op==='unlink'){linked=null;chips()}
 }
 chips()
}
function estimate(t){
 const samples=[]
 for(const key of Object.keys(db).sort().reverse()){
  if(key>=draft.key)continue
  for(const row of [...db[key].tasks].reverse()){
   if(!row.end||row.sub!==t.sub)continue
   if(t.templateId?row.templateId!==t.templateId:row.title!==t.title)continue
   samples.push(row.review?.ms??row.elapsed)
   if(samples.length===7)break
  }
  if(samples.length===7)break
 }
 if(samples.length<3)return null
 samples.sort((a,b)=>a-b)
 const mid=Math.floor(samples.length/2)
 const median=samples.length%2?samples[mid]:(samples[mid-1]+samples[mid])/2
 return {median,label:' · 参考 '+time(median)+'（近 '+samples.length+' 次）'}
}
function planTab(){
 const move=(n,op,title,disabled)=>btn(op+':'+n,icon(op,20),op==='trash'?'danger':'','aria-label="'+title+'" '+(disabled?'disabled':''))
 const prior=prevPlan()
 const groups=usableSubjects().map(s=>{
  const items=shortcuts(s)
  if(!items.length)return ''
  return '<div class="quickRow">'+subjectLabel(s.name)+'<div class="quickList">'+items.map(t=>btn('quick:'+t.id,esc(t.title))).join('')+'</div></div>'
 }).join('')
 const refs=draft.tasks.map(t=>t.start?null:estimate(t))
 const known=refs.filter(Boolean)
 const pending=draft.tasks.filter(t=>!t.start).length
 const duration=known.reduce((a,r)=>a+r.median,0)
 const minutes=Math.ceil(duration/60000)
 const hasActive=draft.tasks.some(t=>t.start&&!t.end)
 const completeEstimate=known.length===pending&&!hasActive
 const estimateNote=known.length?'<div class="estimateNote"><b>'+(completeEstimate?'剩余作业参考用时':known.length+' 项可估算')+' '+time(duration)+'</b><small>'+
  (completeEstimate?'现在开始，约 '+hm(Date.now()+minutes*60000).slice(0,5)+' 完成，不含休息。':'仅合计有足够记录的未开始项目。')+'按同类作业近 3 至 7 次用时的中位数估算。</small></div>':''
 const rows=draft.tasks.map((t,j)=>'<div class="edit" data-row="'+j+'"><span class="num">'+pad(j+1)+'</span>'+badge(t)+
  '<div class="desc"><b>'+esc(t.title)+'</b><small>'+esc(t.sub)+(t.start?' · '+(t.end?'已完成':'已暂停')+' '+time(t.elapsed):(refs[j]?.label||''))+'</small></div>'+
  (t.start?icon('lock',17):'<div class="tools">'+move(j,'up','上移',!j||draft.tasks[j-1]?.start)+move(j,'down','下移',j===draft.tasks.length-1)+move(j,'edit','编辑')+move(j,'trash','删除')+'</div>')+'</div>').join('')
 const empty='<div class="placeholder"><div class="paper">'+icon('list',36)+'</div><h3>今天有哪些作业？</h3><p>轻点常用作业加入清单，也可以自己填写。</p>'+(prior?btn('copy','沿用 '+prior.slice(5).replace('-',' 月 ')+' 日的清单','outline'):'')+'</div>'
 return '<div class="split"><section class="card panel quickPanel">'+panelTop('快速添加',btn('tab:library','管理 '+icon('next',16),'link'))+
  (groups||'<p class="muted">在常用作业里添加模板，即可一键安排。</p>')+'</section>'+
  '<section class="card panel planPanel">'+panelTop((draft.key===day()?'今日':draft.key.slice(5)+' ')+'清单 <small>共 '+draft.tasks.length+' 项</small>',btn('add',icon('plus')+'添加作业','add'))+
  '<div class="rows">'+(rows||empty)+'</div>'+estimateNote+'<div class="savebar"><small>'+(changedDraft()?'清单待确认':rows?'按清单顺序完成':'等待添加作业')+'</small>'+
  btn('save','确认安排，交给孩子 '+icon('next',18),'primary',draft.tasks.length?'':'disabled')+'</div></section></div>'
}
function redrawPlan(){
 const y=window.scrollY
 render()
 window.scrollTo(0,y)
}
function libraryTab(){
 const groups=data.catalog.subject.map(s=>{
  const all=data.catalog.homework_template.filter(t=>t.subjectId===s.id)
  return '<section class="card panel libraryCard">'+panelTop(subjectLabel(s.name),btn('subjectToggle:'+s.id,s.hidden?'启用学科':'停用学科','link'))+
   all.map(t=>'<div class="line libraryEntry"><span class="desc '+(t.hidden?'muted':'')+'">'+esc(t.title)+(t.hidden?'（停用）':'')+'</span>'+
   btn('rename:'+t.id,icon('edit',18),'','aria-label="编辑常用作业"')+btn('toggle:'+t.id,t.hidden?'启用':'停用','link')+'</div>').join('')+
   (s.hidden?'<small>已停用，旧记录仍可查看。</small>':btn('create:'+s.id,icon('plus',17)+'添加常用作业','link'))+'</section>'
 }).join('')
 return '<div class="row sectionIntro"><p>停用后不再显示在快捷选项中，已有清单和记录会保留。</p>'+btn('addSubject',icon('plus',18)+'新增学科','outline')+'</div><div class="libraryGrid">'+groups+'</div>'
}
async function saveSettings(message){
 Offline.askPersistence()
 revision=await store.commit(data,revision,null)
 modal.close()
 redrawPlan()
 toast(message)
}
function subjectEditor(){
 popForm('新增学科','<label for="subjectName">学科名称</label><input id="subjectName" required maxlength="10" placeholder="例如，体育">','保存学科',async()=>{
  const name=$('#subjectName').value.trim()
  if(!name||Object.hasOwn(Object.prototype,name)||data.catalog.subject.some(s=>s.name===name))return fieldError('请填写一个不重复的学科名称。')
  data.catalog.subject.push({id:SproutStore.uuid(),name,hidden:false})
  await saveSettings('已添加学科')
 })
}
function templateEditor(subjectId,item){
 const subject=bySubject(subjectId)
 popForm(esc(subject.name)+' · '+(item?'编辑':'添加')+'常用作业','<label for="commonTitle">作业名称</label><input id="commonTitle" required maxlength="64" value="'+strip(item?.title||'')+'" placeholder="例如，每日口算 50 题"><p class="muted">修改名称只影响以后添加的内容。</p>','保存',async()=>{
  const title=$('#commonTitle').value.trim()
  const list=data.catalog.homework_template
  if(!title||list.some(t=>t!==item&&t.subjectId===subjectId&&t.title===title))return fieldError('请填写名称，同一学科下不能重复。')
  if(item)item.title=title
  else list.push({id:SproutStore.uuid(),subjectId,title,hidden:false})
  await saveSettings('已保存常用作业')
 })
}
function editProfile(){
 popForm('孩子档案','<label for="nickname">昵称（选填）</label><input id="nickname" maxlength="20" value="'+strip(data.profile.nickname)+'" placeholder="不用填写真实姓名">'+
  '<label for="grade">年级</label><select id="grade">'+gradeNames.slice(1).map((g,i)=>'<option value="'+(i+1)+'" '+(i+1===data.profile.grade?'selected':'')+'>'+g+'年级</option>').join('')+'</select>','保存档案',async()=>{
   data.profile={nickname:$('#nickname').value.trim(),grade:Number($('#grade').value)}
   await saveSettings('档案已保存')
  })
}
function profileTab(){
 const keys=Object.keys(db).sort(),n=keys.reduce((v,k)=>v+db[k].tasks.length,0)
 return '<div class="split"><section class="card panel">'+panelTop('孩子档案',btn('profileEdit',icon('edit',18)+'编辑','link'))+
  '<div class="identity">'+logo+'<div class="desc"><b>'+esc(data.profile.nickname||'未设置昵称')+'</b><small>小学'+gradeNames[data.profile.grade]+'年级</small></div></div>'+
  '<p class="muted">作业和档案只保存在当前设备的应用中。请在同一个图标中使用。</p>'+btn('installInfo','安装、离线与更新','link')+'</section>'+
  '<section class="card panel">'+panelTop('数据与备份')+'<div class="dataCounts"><strong>'+keys.length+'</strong> 天记录　<strong>'+n+'</strong> 项作业</div>'+
  (keys.length?'<p class="muted">'+keys[0]+' 至 '+keys.at(-1)+'</p>':'')+management()+
  (keys.length?btn('export','导出 CSV 明细','link'):'')+
  '<p class="muted safety">换设备或清除浏览器数据前，请将 JSON 备份保存到其他位置。CSV 只用于查看，无法恢复。</p></section></div>'
}
function rowsOfHistory(keys,inParent){
 const prefix=inParent?'openDay:':'detail:'
 return keys.map(k=>{
  let a=db[k].tasks
  return btn(prefix+k,'<span>'+k+'　<small>'+a.filter(t=>t.end).length+' / '+a.length+' 项</small></span><span class="line">'+time(total(a))+icon('next')+'</span>','history')
 }).join('')||'<div class="empty">暂无符合条件的正式记录。</div>'
}
function historyTab(){
 if(familyUI.detail)return report(db[familyUI.detail],true)
 const keys=Object.keys(db).sort().reverse().filter(k=>!familyUI.filter||k===familyUI.filter)
 return '<section class="card panel">'+panelTop('历史明细','<div class="line"><input type="date" aria-label="查询作业日期" id="findDate" value="'+familyUI.filter+'">'+btn('allDates','全部','link')+'</div>')+
  rowsOfHistory(keys.slice(0,familyUI.limit),true)+(keys.length>familyUI.limit?btn('more','加载更多','link'):'')+'</section>'
}
function intervals(t){
 return '<div class="log">'+(t.legacy?'<p>原型累计 '+time(t.legacyMs)+'，旧版没有逐段明细。</p>':'')+
 t.segments.map((s,j)=>'<div class="row"><span>第 '+(j+1)+' 段　'+hm(s.start)+' – '+(s.end?hm(s.end):'计时中')+'</span><b>'+time((s.end||Date.now())-s.start)+'</b></div>').join('')+'</div>'
}
function reviewTask(t){
 const r=t.review
 const ms=r?.ms
 popForm('复核作业用时','<p>'+esc(t.title)+' · 计时器 '+time(t.elapsed)+'</p>'+intervals(t)+
  '<label for="verified">复核用时（选填，分和秒）</label><div class="line"><input id="verified" type="number" min="0" max="1440" inputmode="numeric" placeholder="分钟" value="'+(ms==null?'':Math.floor(ms/60000))+'">分<input id="seconds" aria-label="秒" type="number" min="0" max="59" inputmode="numeric" placeholder="秒" value="'+(ms==null?'':Math.floor(ms/1000)%60)+'">秒</div>'+
  '<label for="note">备注或原因</label><input id="note" maxlength="160" required placeholder="例如，做完后忘记点完成" value="'+strip(r?.note||'')+'">'+
  '<p class="muted">保留原计时。复核用时计入家长统计。清空分、秒可恢复按原计时统计。</p>','保存复核',async()=>{
   const m=$('#verified').value,s=$('#seconds').value,note=$('#note').value.trim()
   const ms=m||s?Number(m)*60000+Number(s)*1000:null
   if(!note||ms>86400000)return fieldError('请填写原因，复核用时不能超过 24 小时。')
   t.review={note,ms,at:Date.now()}
   revision=await store.commit(data,revision,familyUI.detail)
   if(draft.key===familyUI.detail){
    const same=draft.tasks.find(row=>row.id===t.id)
    if(same)same.review=copy(t.review)
    const base=JSON.parse(familyUI.baseline),before=base.tasks.find(row=>row.id===t.id)
    if(before)before.review=copy(t.review)
    familyUI.baseline=JSON.stringify(base)
   }
   modal.close();render();toast('复核已保存，原始计时保留')
  })
}
function shiftDate(k,n){
 const d=new Date(k+'T12:00')
 d.setDate(d.getDate()+n)
 return day(d)
}
function rangeOf(anchor,period){
 const d=new Date(anchor+'T12:00')
 if(period==='day')return [anchor]
 const start=period==='week'?shiftDate(anchor,-((d.getDay()+6)%7)):anchor.slice(0,8)+'01'
 const count=period==='week'?7:new Date(d.getFullYear(),d.getMonth()+1,0).getDate()
 return Array.from({length:count},(_,i)=>shiftDate(start,i))
}
function aggregate(keys){
 const sums=new Map(),byKind=new Map(),series=[]
 let used=0,raw=0,done=0,days=0,count=0,reviewed=0
 for(const key of keys){
  const tasks=db[key]?.tasks||[]
  const started=tasks.some(t=>t.start)
  if(started)days++
  let duration=0
  for(const t of tasks){
   count++
   if(!t.start)continue
   const value=t.review?.ms??elapsed(t)
   if(t.review?.ms!=null)reviewed++
   if(t.end){
    done++
    const kind=t.templateId?template(t.templateId).title:t.title
    const id=JSON.stringify([t.sub,kind])
    const row=byKind.get(id)||{name:kind,sub:t.sub,sum:0,count:0}
    row.count++;row.sum+=value;byKind.set(id,row)
   }
   used+=value;raw+=elapsed(t);duration+=value
   sums.set(t.sub,(sums.get(t.sub)||0)+value)
  }
  series.push({key,duration,started})
 }
 return {sums,series,used,raw,done,days,count,reviewed,byKind}
}
function shortDuration(ms){
 const sec=Math.floor(ms/1000)
 return sec<60?sec+'秒':sec<3600?Math.floor(sec/60)+'分'+(sec%60?sec%60+'秒':''):time(ms)
}
function statsTab(){
 const {period,anchor}=familyUI
 const keys=rangeOf(anchor,period)
 const {sums,series,used,raw,done,days,count,reviewed,byKind}=aggregate(keys)
 const peak=Math.max(1,...series.map(r=>r.duration))
 const periods=['day','week','month']
 const controls='<div class="period">'+periods.map((p,i)=>btn('period:'+p,['日报','周报','月报'][i],p===period?'on':'')).join('')+'</div>'
 const span=keys.length===1?keys[0]:keys[0]+' 至 '+keys.at(-1)
 const dates='<div class="dateSelect">'+btn('earlier','‹','','aria-label="上一期"')+'<strong>'+span+'</strong>'+btn('later','›','', 'aria-label="下一期" '+(keys.at(-1)>=day()?'disabled':''))+btn('current','今天','link')+'</div>'
 const summary='<div class="stats">'+[['累计用时',time(used)],['有计时的天数',days+' 天'],['日均用时',days?time(used/days):'—'],['完成作业',done+' / '+count+' 项']].map(([k,v])=>'<div class="metric"><span>'+k+'</span><b>'+v+'</b></div>').join('')+'</div>'
 const bars=series.map(({key,started,duration},i)=>{
  const label=period==='week'?'一二三四五六日'[i]:String(Number(key.slice(-2)))
  const info=key+' '+(started?shortDuration(duration):'暂无计时')
  return btn('openDay:'+key,'<span class="column"><i style="height:'+(started?Math.max(2,100*duration/peak):0)+'%"></i></span><small>'+label+'</small>','bar','title="'+info+'" aria-label="'+info+'" '+(!db[key]?'disabled':''))
 }).join('')
 const chart=period!=='day'?'<section class="trend"><h3>每日用时 <small>点柱形查看当天记录</small></h3><small>最长 '+shortDuration(peak)+'</small><div class="bars">'+bars+'</div></section>':''
 const subjectsList=[...sums].sort((a,b)=>b[1]-a[1]).map(([k,v])=>'<div class="subjectTotal"><div class="row">'+subjectLabel(k)+'<b>'+shortDuration(v)+'　'+(used?Math.round(v/used*100):0)+'%</b></div><div><i style="width:'+(used?v/used*100:0)+'%;background:'+styleFor(k)[2]+'"></i></div></div>').join('')
 const kinds=[...byKind.values()].sort((a,b)=>b.sum-a.sum).map(t=>'<div class="kindRow"><span>'+esc(t.sub)+' · '+esc(t.name)+'</span><span>'+t.count+' 次</span><b>'+time(t.sum/t.count)+'</b></div>').join('')
 return '<section class="card panel"><div class="row statControls">'+controls+dates+'</div>'+summary+
  (days?'<div class="statsBody '+(chart?'':'solo')+'">'+chart+'<section><h3>学科分布</h3>'+subjectsList+'</section></div>'+
   '<p class="muted method">日均按有计时的日期计算，包含进行中的作业。'+(reviewed?'已采用 '+reviewed+' 项家长复核值。原始计时合计 '+time(raw)+'。':'')+'</p>'+
   (period==='day'?btn('openDay:'+anchor,'查看当天明细 '+icon('next',17),'link'):'')+
   (kinds?'<div class="kindRow keyRow"><h3>已完成作业</h3><span>次数</span><span>平均用时</span></div>'+kinds:'')
   :'<div class="empty">这段时间还没有计时记录。示例不会计入统计。</div>')+'</section>'
}
function familyPanel(){
 const tabs=[['plan','作业安排','list',planTab],['library','常用作业','book',libraryTab],['history','历史明细','history',historyTab],['stats','用时统计','clock',statsTab],['profile','档案与备份','parent',profileTab]]
 const current=tabs.find(t=>t[0]===familyUI.tab)
 return '<div class="family"><div role="navigation" aria-label="家长管理" class="tabBar">'+
 tabs.map(([id,name,ic])=>btn('tab:'+id,icon(ic,19)+name,current[0]===id?'active':'',current[0]===id?'aria-current="page"':'')).join('')+'</div>'+current[3]()+'</div>'
}
function showDay(key){
 familyUI.tab='history';familyUI.detail=key;render()
}
async function familyAction(op,arg,j){
 switch(op){
  case 'tab': familyUI.tab=arg;familyUI.detail='';break
  case 'quick':{
   const item=fromTemplate(template(arg))
   draft.tasks.push(item);redrawPlan()
   toast('已添加「'+item.title+'」 · 共 '+draft.tasks.length+' 项')
   return true
  }
  case 'copy':
   if(!draft.tasks.length&&prevPlan())draft.tasks=db[prevPlan()].tasks.map(t=>({...task(t.sub,t.title),...(t.templateId?{templateId:t.templateId}:{})}))
   break
  case 'addSubject':subjectEditor();return true
  case 'create':templateEditor(arg);return true
  case 'rename':templateEditor(template(arg).subjectId,template(arg));return true
  case 'toggle':{
   const item=template(arg);item.hidden=!item.hidden
   await saveSettings(item.hidden?'常用作业已停用':'常用作业已启用');return true
  }
  case 'subjectToggle':{
   const subject=bySubject(arg)
   if(!subject.hidden&&usableSubjects().length===1){toast('请至少保留一个可用学科');return true}
   subject.hidden=!subject.hidden
   await saveSettings(subject.hidden?'学科已停用':'学科已启用');return true
  }
  case 'profileEdit':editProfile();return true
  case 'allDates':familyUI.filter='';break
  case 'more':familyUI.limit+=30;redrawPlan();return true
  case 'openDay':showDay(arg);return true
  case 'review':reviewTask(db[familyUI.detail].tasks[j]);return true
  case 'period':
   if(rangeOf(familyUI.anchor,familyUI.period).includes(day()))familyUI.anchor=day()
   familyUI.period=arg;break
  case 'current':familyUI.anchor=day();break
  case 'earlier':case 'later':{
   const range=rangeOf(familyUI.anchor,familyUI.period)
   familyUI.anchor=op==='earlier'?shiftDate(range[0],-1):shiftDate(range.at(-1),1)
   break
  }
  case 'back':
   if(changedDraft()){
    ask('放弃清单修改？','尚未确认的清单会被放弃。档案和常用作业的修改已经保存。','放弃修改','discard')
    return true
   }
   return false
  case 'discard':modal.close();view='child';break
  case 'add':case 'edit':editTask(op==='add'?-1:j);return true
  default:return false
 }
 render();return true
}
document.addEventListener('change',e=>{
 if(e.target.id==='findDate'){familyUI.filter=e.target.value;render()}
})
