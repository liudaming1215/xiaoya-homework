// 小芽作业 · 本机数据库。时间戳和时长全部用整数毫秒。
const SproutStore = (() => {
 const tables=['family','child','subject','homework_template','homework_plan','homework_task','timer_session','meta']
 const uuid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
 const fresh=()=>({familyId:uuid(),childId:uuid(),days:{}})
 const check=(ok,msg='记录格式有误，请检查文件。')=>{if(!ok)throw Error(msg)}
 const integer=x=>Number.isSafeInteger(x)&&x>=0&&x<8640000000000000
 const validDate=k=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&Number.isFinite(Date.parse(k))&&new Date(k).toISOString().slice(0,10)===k
 const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k)
 // 旧版只保留合计与当前运行段。暂停区间不可反推。
 function legacy(raw){
  const data=fresh()
  check(raw&&typeof raw==='object'&&!Array.isArray(raw))
  for(const [key,p] of Object.entries(raw)){
   check(validDate(key)&&p.key===key&&Array.isArray(p.tasks))
   if(p.demo)continue
   data.days[key]={key,id:uuid(),tasks:p.tasks.map(t=>({
    id:uuid(),title:t.title,sub:t.sub,start:t.start,end:t.end,run:t.run,elapsed:t.elapsed,
    legacyMs:t.elapsed,legacy:!!t.start,
    segments:t.run?[{id:uuid(),start:t.run,end:0,reason:'running'}]:[]
   }))}
  }
  return data
 }
 function prepare(p){
  p.id ||= uuid()
  for(const t of p.tasks){
   if(!t.id)Object.assign(t,{id:uuid(),legacy:false,legacyMs:0,segments:[]})
  }
 }
 function advance(t,action,now){
  if(action==='start'&&!t.run)t.segments.push({id:uuid(),start:now,end:0,reason:'running'})
  if(action!=='start'&&t.run)Object.assign(t.segments.at(-1),{end:now,reason:action})
 }
 // v1 只记录内置目录。补齐时保持原任务的编号和文字。
 function upgrade(data,subjects){
  if(!own(data,'profile'))data.profile={nickname:'',grade:4}
  if(!own(data,'catalog'))data.catalog=catalog(subjects)
  return data
 }
 function validate(data,subjects){
  upgrade(data,subjects)
  const {profile,catalog:ref}=data
  check(typeof profile.nickname==='string'&&profile.nickname.length<=20&&Number.isInteger(profile.grade)&&profile.grade>=1&&profile.grade<=6,'孩子档案无效。')
  check(Array.isArray(ref.subject)&&Array.isArray(ref.homework_template))
  const named=new Map(),templates=new Map(),names=new Set()
  const validCode=x=>typeof x==='string'&&/^[a-z0-9-]{1,48}$/.test(x)
  const textOK=(x,n)=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=n
  for(const r of ref.subject){
   check(validCode(r.id)&&!named.has(r.id)&&textOK(r.name,10)&&!names.has(r.name)&&!own(Object.prototype,r.name)
     &&typeof r.hidden==='boolean','学科信息无效或重复。')
   named.set(r.id,r.name);names.add(r.name)
  }
  check(ref.subject.some(r=>!r.hidden)&&catalog(subjects).subject.every(r=>named.get(r.id)===r.name),'缺少基础学科。')
  for(const r of ref.homework_template){
   check(validCode(r.id)&&!templates.has(r.id)&&named.has(r.subjectId)&&textOK(r.title,64)&&typeof r.hidden==='boolean','常用作业格式有误。')
   templates.set(r.id,r)
  }

  const ids=new Set()
  function unique(id){check(typeof id==='string'&&/^[0-9a-f]{32}$/.test(id)&&!ids.has(id),'数据编号无效或重复。');ids.add(id)}
  unique(data.familyId);unique(data.childId)
  check(data.days&&typeof data.days==='object'&&!Array.isArray(data.days))
  const keys=Object.keys(data.days).sort()
  let open=0
  for(const k of keys){
   const p=data.days[k]
   check(validDate(k)&&p.key===k&&!p.demo&&Array.isArray(p.tasks)&&p.tasks.length)
   unique(p.id)
   let prevEnd=0,blocked=false
   for(const t of p.tasks){
    unique(t.id)
    check(typeof t.sub==='string'&&names.has(t.sub)&&typeof t.title==='string'&&t.title.trim()&&t.title.length<=64)
    if(t.templateId!=null)check(templates.has(t.templateId)&&named.get(templates.get(t.templateId).subjectId)===t.sub,'作业和模板的学科不一致。')
    if(t.review!=null)check(t.end&&textOK(t.review.note,160)&&integer(t.review.at)&&
      (t.review.ms===null||(integer(t.review.ms)&&t.review.ms<=86400000)),'复核记录格式不正确。')
    check([t.elapsed,t.legacyMs,t.start,t.end,t.run].every(integer)&&typeof t.legacy==='boolean'&&Array.isArray(t.segments))
    check(!t.legacyMs||t.legacy)
    check(!t.start||(!blocked&&t.start>=prevEnd),'作业顺序或开始时间异常，请检查设备时间。')
    check(!t.end||(t.start&&t.start<=t.end&&!t.run))
    if(!t.end)blocked=true
    if(t.start&&!t.end){open++;check(k===keys.at(-1),'有较早日期的计时尚未结束，请先核实。')}
    if(!t.start)check(!t.legacy&&!t.segments.length&&!t.elapsed&&!t.end&&!t.run)
    if(t.start&&!t.legacy)check(t.segments[0]?.start===t.start)
    let cursor=t.start+t.legacyMs,ms=t.legacyMs,running=0
    for(const seg of t.segments){
     unique(seg.id)
     check(integer(seg.start)&&integer(seg.end)&&seg.start>=cursor&&!!t.start)
     if(seg.end){
      check(seg.end>=seg.start&&['finish','pause'].includes(seg.reason),'计时区间异常，请检查设备时间。')
      if(seg.reason==='finish')check(seg.end===t.end&&seg===t.segments.at(-1))
      ms+=seg.end-seg.start;cursor=seg.end
     }else{
      check(seg.reason==='running'&&seg===t.segments.at(-1)&&!t.end)
      running=seg.start
     }
    }
    check(ms===t.elapsed&&running===t.run&&(!t.end||cursor<=t.end),'累计用时和计时流水不一致。')
    prevEnd=t.end
   }
  }
  check(open<=1,'同一孩子有多项作业尚在进行。')
  return data
 }
 function catalog(subjects){
  const subject=[],homework_template=[]
  Object.entries(subjects).forEach(([name,list],i)=>{
   const id=['math','chinese','english','science','other'][i]
   subject.push({id,name,hidden:false})
   list.slice(3).forEach((title,n)=>homework_template.push({id:id+'-'+n,subjectId:id,title,hidden:false}))
  })
  return {subject,homework_template}
 }
 async function open(subjects){
  const db=await new Promise((resolve,reject)=>{
   const q=indexedDB.open('sprout-homework-local',2)
   q.onerror=()=>reject(q.error)
   q.onblocked=()=>reject(Error('请关闭其他作业页面再打开。'))
   q.onupgradeneeded=e=>{
    if(e.oldVersion===1)return // 沿用原有的仓库和索引
    const stores=Object.fromEntries(tables.map(name=>[name,q.result.createObjectStore(name,{keyPath:'id'})]))
    stores.homework_plan.createIndex('childDay',['familyId','childId','key'],{unique:true})
    stores.homework_task.createIndex('byPlan','planId')
    stores.timer_session.createIndex('byPlan','planId')
    stores.timer_session.createIndex('byTask','taskId')
    stores.timer_session.createIndex('active','activeChild',{unique:true})
   }
   q.onsuccess=()=>resolve(q.result)
  })
  db.onversionchange=()=>db.close()
  async function read(){
   const rows=await new Promise((resolve,reject)=>{
    const tx=db.transaction(tables),data={}
    for(const name of tables){const q=tx.objectStore(name).getAll();q.onsuccess=()=>data[name]=q.result}
    tx.onabort=()=>reject(tx.error);tx.oncomplete=()=>resolve(data)
   })
   if(!rows.meta.length){check(tables.every(k=>!rows[k].length));return {revision:0,data:upgrade(fresh(),subjects)}}
   check(rows.family.length===1&&rows.child.length===1)
   const familyId=rows.family[0].id,childId=rows.child[0].id,days={},plans=new Map(),tasks=new Map()
   check(rows.child[0].familyId===familyId)
   const profile={nickname:rows.child[0].nickname??'',grade:rows.child[0].grade}
   const ref=catalog(subjects)
   if(rows.meta[0].format===2){
    for(const k of ['subject','homework_template']){
     ref[k]=rows[k].sort((a,b)=>a.position-b.position).map(({position,...item})=>item)
    }
   }
   for(const p of rows.homework_plan){
    check(p.familyId===familyId&&p.childId===childId&&validDate(p.key))
    days[p.key]={key:p.key,id:p.id,tasks:[]};plans.set(p.id,days[p.key])
   }
   for(const row of rows.homework_task.sort((a,b)=>a.position-b.position)){
    const {familyId:f,childId:c,planId,position,subjectId,templateId,...t}=row
    check(f===familyId&&c===childId&&plans.has(planId)&&position===plans.get(planId).tasks.length)
    if(templateId)t.templateId=templateId
    t.segments=[];plans.get(planId).tasks.push(t);tasks.set(t.id,{t,planId})
   }
   for(const row of rows.timer_session.sort((a,b)=>a.position-b.position)){
    const {familyId:f,childId:c,planId,taskId,position,activeChild,...s}=row
    const a=tasks.get(taskId)
    check(f===familyId&&c===childId&&a&&a.planId===planId&&position===a.t.segments.length)
    a.t.segments.push(s)
   }
   return {revision:rows.meta[0].revision,data:validate({familyId,childId,days,profile,catalog:ref},subjects)}
  }
  // 写入前比较版本号。平时只替换当天，首次初始化或导入时写入所有日期。
  function commit(data,expected,changedKey){
   validate(data,subjects)
   check(!expected||changedKey===null||own(data.days,changedKey),'仅允许向空库导入。')
   const {familyId,childId,days}=data
   const scope={familyId,childId},ref=data.catalog
   return new Promise((resolve,reject)=>{
    const tx=db.transaction(tables,'readwrite')
    const store=n=>tx.objectStore(n)
    let fail
    tx.onabort=()=>reject(fail||tx.error||Error('本次写入失败。'))
    tx.oncomplete=()=>resolve(expected+1)
    const q=store('meta').get('local')
    q.onsuccess=()=>{
     try{
      check((q.result?.revision??0)===expected,'其他页面已更新记录，请刷新后重试。')
      if(!expected)store('family').add({id:familyId})
      if(!expected||changedKey===null||q.result?.format!==2){
       store('child').put({id:childId,familyId,grade:data.profile.grade,nickname:data.profile.nickname})
       for(const name of ['subject','homework_template']){
        ref[name].forEach((r,position)=>store(name).put({...r,position}))
       }
      }
      const now=Date.now()
      store('meta').put({id:'local',format:2,revision:expected+1,savedAt:now})
      function putPlan(p){
       const planId=p.id
       store('homework_plan').put({...scope,id:planId,key:p.key,updatedAt:now})
       p.tasks.forEach(({segments,...t},position)=>{
        const subjectId=ref.subject.find(r=>r.name===t.sub).id
        const templateId=t.templateId||null
        store('homework_task').add({...scope,planId,position,subjectId,templateId,id:t.id,title:t.title,sub:t.sub,
         start:t.start,end:t.end,run:t.run,elapsed:t.elapsed,legacy:t.legacy,legacyMs:t.legacyMs,...(t.review?{review:t.review}:{})})
        segments.forEach((s,n)=>store('timer_session').add({...scope,planId,taskId:t.id,position:n,id:s.id,
         start:s.start,end:s.end,reason:s.reason,...(!s.end?{activeChild:childId}:{})}))
       })
      }
      if(!expected){for(const p of Object.values(days))putPlan(p);return}
      if(changedKey===null)return
      let pending=2
      for(const name of ['homework_task','timer_session']){
       const keys=store(name).index('byPlan').getAllKeys(days[changedKey].id)
       keys.onsuccess=()=>{
        for(const key of keys.result)store(name).delete(key)
        if(!--pending)putPlan(days[changedKey])
       }
      }
     }catch(err){fail=err;tx.abort()}
    }
   })
  }
  return {read,commit}
 }
 return {open,validate,legacy,prepare,advance,uuid,upgrade}
})()
