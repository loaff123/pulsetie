import {parse,decimal,candidates,validate} from './data.mjs'
import {csv} from './inspect.mjs'
import {loop,irregular,fork,pipe} from './samples.mjs'
const $=id=>document.getElementById(id)
const sets={loop,irregular,fork,pipe}
let key='loop',p=loop,z,zh=false,chosen=0,worker=null,answer=null
const t=(en,cn)=>zh?cn:en
const label=(id,en,cn)=>$(id).textContent=t(en,cn)
const range=pat=>pat.range.map(x=>decimal(x))
const sec=x=>(x/1e6).toFixed(6)
const rounded=x=>Number(decimal(x).toFixed(3))
const dlg=document.querySelector('dialog')
const tags={
  fields:['Use exactly a, b, offset, ppm, tol and query.','请仅使用 a、b、offset、ppm、tol 和 query。'],
  limits:['Use integer ppm 0–10000, tol 0–1000000 and query 0–86400000000.','ppm 取整数 0–10000，tol 为 0–1000000，query 为 0–86400000000。'],
  offset:['Use [min,max] offsets within ±86400000000 µs.','offset 为 [最小值,最大值]，不超过正负 86400000000 微秒。'],
  order:['Use strictly increasing whole microseconds from 0 to 86400000000. Split logs at resets.','时间须为 0 到 86400000000 的严格递增整数微秒。请在时钟重置处分段。'],
  spacing:['Pulses are too close to guarantee one-to-one matches. Check units and uncertainty.','脉冲过近，无法保证一一配对。请检查单位和误差范围。'],
  length:['Use 1–2000 events on each side and at most 128000 characters.','每端需 1–2000 个事件，输入最多 128000 字符。'],
  candidates:['Over 2000 candidate pairs. Use a shorter window or a justified offset bound.','候选超过 2000 对。请取较短时间段或使用有依据的偏移范围。'],
  output:['Too many solutions to export. Inspect a shorter segment.','解集过大，无法导出。请检查较短片段。'],
  worker:['Worker unavailable. Serve over HTTP or use the CLI.','计算线程不可用。请用 HTTP 静态服务或命令行。']
}
function message(k){return t(...(tags[k]||['Check the JSON and whole-number fields.','请检查 JSON 格式和整数输入。']))}
function labels(){
  document.documentElement.lang=zh?'zh-Hans':'en'
  document.title=t('PulseTie · Trigger alignment','PulseTie · 脉冲同步')
  label('lang','简体中文','English')
  label('by','Trigger alignment','脉冲同步')
  label('source','Pulse logs','事件记录')
  label('edit','Edit inputs','编辑输入')
  label('save','↓ Input JSON','↓ 输入 JSON')
  const names={loop:t('Repeating burst · synthetic','重复脉冲组 · 模拟'),
    irregular:t('Irregular trigger · synthetic','不规则触发 · 模拟'),
    fork:t('Double edge · synthetic','双边沿 · 模拟'),
    pipe:t('Linux pipe · measured','Linux 管道 · 实测'),
    custom:t('Your logs','自定义记录')}
  $('dataset').replaceChildren(...Object.keys(sets).map(k=>new Option(names[k],k)))
  $('dataset').value=key
  for(const [id,en,cn] of [['prev','Previous pattern','上一方案'],['next','Next pattern','下一方案'],['bands','Pattern time ranges','各方案时间范围'],['pairs','Pair table','配对表']])$(id).setAttribute('aria-label',t(en,cn))
  label('which','Pattern','方案')
  label('export','Take the evidence','导出依据')
  label('info','All best patterns, their time bounds and endpoint clock settings. JSON uses zero-based indices. CSV and this view start at 1.','包含全部最优方案、时间范围与端点时钟参数。JSON 从 0 编号，CSV 和界面从 1 编号。')
  label('report','↓ Result JSON','↓ 结果 JSON')
  label('csv','↓ Pairs CSV','↓ 配对 CSV')
  label('tableTitle','Inspect selected pairs','查看所选配对')
  label('help','Model, limits and examples','模型、限制与案例')
  label('local','Computed in this tab. Save your inputs before refreshing.','仅在此标签页内计算。刷新前请保存输入。')
  label('modal','Edit pulse logs','编辑脉冲记录')
  label('close','Cancel','取消')
  label('run','Run alignment','求解')
  label('instructions','Paste integer microseconds. Arrays a and b contain pulse times. offset bounds B minus A at A = 0. ppm limits absolute rate error and tol limits per-pair residual. If filled, the query field overrides the pasted query.','粘贴整数微秒。a 和 b 为各端脉冲时间。offset 限定 A 为 0 时 B 的偏移，ppm 限定绝对速率偏差，tol 限定每对残差。若填写下方查询值，将优先于 JSON 中的 query。')
  label('paste','Paste two timestamp columns','粘贴两列时间戳')
  label('replace','Replace both arrays in JSON','替换 JSON 中的两组记录')
  label('dataLabel','Input JSON','输入 JSON')
  label('queryLabel','Event on clock A (µs)','A 端查询事件（微秒）')
  $('manual').replaceChildren(...[
    t('Each clock runs at a constant rate. A pulse at x on A maps to x × (1 + drift / 1000000) + offset on B. Every hit inside tolerance counts equally. The plot spaces pulses by index. The suggested check minimises the worst remaining pattern count for one pulse from A.','两台时钟均假设为恒速。A 的 x 映射到 B 的 x × (1 + 漂移 / 1000000) + 偏移。容差内每次匹配计一分。图中按序号等距排列。建议核对的 A 端脉冲使最坏情况下剩余方案数最少。'),
    t('A shared pair occurs in every highest-scoring pattern. Spurious pulses can still fool the model. A solitary pattern may admit many clocks. Time bands describe possible clock readings, excluding any extra noise on a new observation.','共有配对出现于全部最高分方案。伪脉冲仍可能误导模型。单一配对方案可能对应多组时钟参数。区间表示可能的时钟读数，未加新测量的额外噪声。'),
    t('Separate any clock resets first. Adjacent B pulses and the shortest allowed mapped A gaps must exceed twice the tolerance. Up to 2000 candidates. Only aggregate elapsed times are needed.','请在时钟重置处分段。B 的相邻间距以及 A 映射后的最小间距须大于两倍容差。最多 2000 个候选配对。仅需经过时间。'),
    t('Three invented examples explore repeated bursts, irregular timing and a double edge. The Linux example uses 100 real pipe events on a single host, with some readings deliberately hidden. It does not test external hardware.','三个模拟案例涵盖重复、不规则和双边沿脉冲。Linux 案例使用同机 100 次管道事件实测数据，人为隐藏部分记录。未测试外部硬件。')
  ].map(s=>{const el=document.createElement('p');el.textContent=s;return el}))
}
function draw(){
  if(!z)return
  const active=z.patterns[chosen],common=new Set(z.forced.map(pair=>pair.join()))
  const w=Math.max(240,$('plot').clientWidth),h=w<410?196:226,top=56,bottom=h-56
  const x=(i,n)=>n===1?w/2:23+(w-46)*i/(n-1)
  const text=(a,b,s,c,size=12)=>'<text x="'+a+'" y="'+b+'" font-family="monospace" font-size="'+size+'" fill="'+c+'">'+s+'</text>'
  const path=(d,c,width=1,o=1,dash='')=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+width+'" fill="none" opacity="'+o+'" stroke-dasharray="'+(dash||'none')+'"/>'
  let s=''
  for(let i=12;i<w;i+=24)s+=path('M'+i+' 0V'+h,'#212948')
  for(let j=12;j<h;j+=24)s+=path('M0 '+j+'H'+w,'#212948')
  function connect(i,j,color,wide,opacity,dash){
    const a=x(i,p.a.length),b=x(j,p.b.length)
    return path('M'+a+' '+top+' C'+a+' '+(h*.48)+' '+b+' '+(h*.52)+' '+b+' '+bottom,color,wide,opacity,dash)
  }
  if(z.patterns.length>1){
    const other=z.patterns[(chosen+1)%z.patterns.length]
    const used=new Set(active.pairs.map(e=>e.join()))
    for(const pair of other.pairs)if(!used.has(pair.join()))s+=connect(...pair,'#99a0c9',1.4,.58,'4 5')
  }
  for(const pair of active.pairs){
    const fixed=common.has(pair.join())
    s+=connect(...pair,fixed?'#6df3c9':'#ffc391',active.pairs.length>80?1:2.4,.95)
  }
  for(const [k,seq,name,y,d] of [[0,p.a,'A',top,-1],[1,p.b,'B',bottom,1]]){
    const hits=new Set(active.pairs.map(e=>e[k]))
    const c=k?'#fbd098':'#9fe6ff'
    s+=text(13,k?h-12:20,name+'  /  '+seq.length+t(' pulses',' 个脉冲'),c)
    s+=path('M12 '+y+'H'+(w-12),'#686d8c')
    const step=Math.max(1,Math.ceil(seq.length*34/(w-44)))
    seq.forEach((_,i)=>{
      const a=x(i,seq.length),v=hits.has(i)?c:'#939bb8'
      s+=path('M'+a+' '+y+'v'+(d*(hits.has(i)?14:6)),v,seq.length>80?1:3)
      if(i%step===0)s+=text(a-4*String(i+1).length,y+(d<0?-20:30),i+1,v,11)
    })
  }
  $('plot').innerHTML='<svg role="img" aria-label="'+t('Alignment by pulse index. Pairs listed below.','按序号排列的同步图。下方有详细配对表。')+'" viewBox="0 0 '+w+' '+h+'">'+s+'</svg>'
}
function details(){
  const pat=z.patterns[chosen]
  $('choice').value=chosen
  for(const [i,b] of Array.from($('bands').children).entries())b.setAttribute('aria-pressed',chosen===i)
  const w=pat.witnesses[0]
  label('exactTitle','Exact endpoint settings','精确端点参数')
  $('exact').textContent=pat.witnesses.map((v,i)=>'B = '+pat.range[i]+' µs\n'+t('Offset ','偏移 ')+v.offset+' µs\n'+t('Drift ','漂移 ')+v.ppm+' ppm').join('\n\n')
  $('model').replaceChildren(...[
    [t('At lower endpoint','在区间下端点'),'#'+(chosen+1)],
    [t('Offset','偏移'),'≈ '+rounded(w.offset)+' µs'],
    [t('Drift','漂移'),'≈ '+rounded(w.ppm)+' ppm'],
    [t('Residual limit','残差上限'),'±'+p.tol+' µs']
  ].map(([k,v])=>{const el=document.createElement('div'),b=document.createElement('b');b.textContent=v;el.append(k,b);return el}))
  const table=document.createElement('table'),fixed=new Set(z.forced.map(e=>e.join()))
  const row=table.insertRow()
  for(const name of ['A #','A (µs)','B #','B (µs)',t('Shared','共有')]){
    const th=document.createElement('th')
    th.textContent=name
    row.append(th)
  }
  for(const [i,j] of pat.pairs){
    const tr=table.insertRow()
    for(const v of [i+1,p.a[i],j+1,p.b[j],fixed.has([i,j].join())?t('Yes','是'):t('No','否')])tr.insertCell().textContent=v
  }
  $('pairs').replaceChildren(table)
  draw()
}
function choose(i,reveal=true){
  chosen=i
  details()
  if(reveal){
    const b=$('bands'),ch=b.children[i]
    b.scrollTop+=ch.getBoundingClientRect().top-b.getBoundingClientRect().top-6
  }
}
function showAsk(){
  const a=z.ask
  $('answers').replaceChildren()
  $('answer').textContent=''
  if(!a){
    label('check','Check the assumptions','检查假设')
    label('question','There is no tie to break. Verify a known pulse, inspect gaps and repeat with a justified tolerance. Even one best pattern can be a whole period off if opposite ends are missing.','当前没有并列方案。请确认已知脉冲，检查缺口，按有依据的容差再次计算。两端分别缺失首尾脉冲时，唯一最高分也可能错开一个周期。')
    return
  }
  const name='A'+(a.index+1)
  label('check','Which B pulse goes with '+name+'?',name+' 对应 B 端哪个脉冲？')
  label('question','Check an external record for this pulse. It leaves at most '+a.worst+' of '+z.patterns.length+' patterns. Try an answer to preview a compatible pattern.','查外部记录核对这个脉冲，可把 '+z.patterns.length+' 个方案缩减至最多 '+a.worst+' 个。点击答案预览一个相容方案。')
  const respond=j=>{
    answer=j
    const match=pat=>(pat.pairs.find(e=>e[0]===a.index)?.[1]??-1)===j
    const choices=z.patterns.flatMap((pat,i)=>match(pat)?[i+1]:[])
    choose(choices[0]-1)
    for(const b of $('answers').children)b.setAttribute('aria-pressed',Number(b.dataset.index)===j)
    const tail=choices.length>20?' …':''
    $('answer').textContent=t('Compatible patterns   ','相容方案  ')+choices.slice(0,20).map(k=>'#'+k).join(', ')+tail+t(' · Exports retain all patterns.',' · 导出仍保留全部方案。')
  }
  for(const [j,count] of a.answers){
    const b=document.createElement('button')
    b.dataset.index=j
    b.textContent=(j<0?t('No match','未匹配'):'B'+(j+1))+' · '+count
    b.onclick=()=>respond(j)
    $('answers').append(b)
  }
  if(answer!==null)respond(answer)
}
function render(){
  const k=z.patterns.length
  $('work').hidden=false
  label('kind',key==='pipe'?'Measured · Linux IPC':key==='custom'?'Your timestamps':'Synthetic triggers',
    key==='pipe'?'实测 · Linux 管道':key==='custom'?'自定义时间戳':'模拟触发信号')
  label('status',z.score===0?'No overlap':k>1?'Ambiguous':'One pattern',z.score===0?'没有匹配':k>1?'存在歧义':'单一配对方案')
  $('status').classList.toggle('ok',z.score>0&&k===1)
  label('title',z.score+' matches · '+z.forced.length+' shared',z.score+' 对匹配 · '+z.forced.length+' 对共有')
  label('lead',k>1?k+' ways to match the same number of pulses. Only links shared by every best pattern are determined by this model.':
    z.score?'One best pairing within these limits. The clock settings can still vary.':'No pulse pair fits the limits. The time range comes entirely from the prior bounds.',
    k>1?'有 '+k+' 种方案匹配数相同。只有所有最优方案共有的连线在此模型下能确定。':
    z.score?'约束下仅一种最优配对，时钟参数仍可变化。':'约束内无匹配。时间范围完全由输入边界决定。')
  label('legend','By index · Mint = shared · Peach = optional · Dashed = next pattern','按序号排列 · 绿色共有 · 橙色可选 · 虚线为下一方案')
  label('event','A event   '+sec(p.query)+' s','A 端事件   '+sec(p.query)+' 秒')
  label('ranges','B time · '+z.ranges.length+(z.ranges.length===1?' band':' separate bands'),'B 端时间 · '+z.ranges.length+' 段区间')
  const options=[],buttons=[]
  z.patterns.forEach((pat,i)=>{
    options.push(new Option((i+1)+' / '+k,i))
    const [l,h]=range(pat),b=document.createElement('button')
    b.className='band'
    const name=document.createElement('small'),span=document.createElement('b')
    name.textContent='#'+(i+1)+'   ·   '+t('width ','宽度 ')+Number((h-l).toFixed(3))+' µs'
    span.textContent=sec(l)+' – '+sec(h)+' s'
    b.append(name,span)
    b.onclick=()=>{answer=null;showAsk();choose(i,false)}
    buttons.push(b)
  })
  $('choice').replaceChildren(...options)
  $('bands').replaceChildren(...buttons)
  for(const id of ['choice','prev','next'])$(id).disabled=k===1
  const outside=p.query<p.a[0]||p.query>p.a.at(-1)
  label('caveat',(outside?'Outside A span. ':'')+'One interval per pattern. Display rounded to µs. Exact fractions in exports. No timing noise added to this event.',
  (outside?'超出 A 端记录范围。':'')+'每种方案对应一个区间。时间显示至微秒，精确分数见导出。未计入新事件的测量噪声。')
  details()
  showAsk()
}
function start(id,input){
  worker?.terminate()
  worker=null
  key=id
  p=input
  sets[id]=input
  labels()
  z=null
  answer=null
  chosen=0
  $('work').hidden=true
  $('save').disabled=false
  label('busy','Checking clock limits…','正在核查时钟约束…')
  function fail(code){
    $('busy').textContent=message(code)
    $('dataset').value=key
    $('save').disabled=false
    if(key==='custom'&&!dlg.open){
      $('edit').click()
      $('error').textContent=message(code)
    }
  }
  try{
    const w=new Worker('./worker.mjs',{type:'module'})
    worker=w
    w.onerror=e=>{e.preventDefault();if(worker===w)fail('worker');w.terminate()}
    w.onmessage=e=>{
      w.terminate()
      if(worker!==w)return
      if(e.data.error)return fail(e.data.error)
      z=e.data
      $('busy').textContent=''
      $('save').disabled=false
      labels()
      render()
    }
    w.postMessage(input)
  }catch{fail('worker')}
}
$('dataset').onchange=e=>start(e.target.value,sets[e.target.value])
$('lang').onclick=()=>{zh=!zh;labels();if(z)render()}
function select(i){answer=null;showAsk();choose((i+z.patterns.length)%z.patterns.length)}
$('prev').onclick=()=>select(chosen-1)
$('next').onclick=()=>select(chosen+1)
$('choice').onchange=e=>select(+e.target.value)
$('edit').onclick=()=>{
  $('importer').open=false
  $('left').value=''
  $('right').value=''
  $('data').value=JSON.stringify(p,null,2).replace(/\[\s+([-0-9,\s]+)\]/g,(_,a)=>'['+a.replace(/\s/g,'')+']')
  $('query').value=''
  $('query').placeholder=p.query+''
  $('error').textContent=''
  dlg.showModal()
  $('data').focus()
}
$('replace').onclick=()=>{
  try{
    const draft=parse($('data').value)
    for(const [field,id] of [['a','left'],['b','right']]){
      const tokens=$(id).value.trim().split(/\s+/)
      if(tokens.length>2000||tokens.some(x=>!/^\d+$/.test(x)))throw Error('order')
      draft[field]=tokens.map(Number)
    }
    validate(draft)
    $('data').value=JSON.stringify(draft)
    $('left').value=$('right').value=''
    $('importer').open=false
    $('error').textContent=''
    $('data').focus()
  }catch(e){$('error').textContent=message(e.message)}
}
$('close').onclick=()=>dlg.close()
$('run').onclick=()=>{
  if($('left').value||$('right').value){$('importer').open=true;label('error','Replace the arrays or clear the pasted columns before running.','求解前请替换数组，或清空粘贴的两列。');return}
  try{
    const input=parse($('data').value)
    if(!$('query').validity.valid)throw Error('limits')
    if($('query').value!=='')input.query=Number($('query').value)
    candidates(input)
    dlg.close()
    start('custom',input)
  }catch(e){$('error').textContent=message(e.message)}
}
function save(name,data){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type:name.endsWith('csv')?'text/csv':'application/json'}))
  a.download='pulsetie-'+name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
$('save').onclick=()=>save('input.json',JSON.stringify(p,null,2)+'\n')
$('report').onclick=()=>save('result.json',JSON.stringify(z,null,2)+'\n')
$('csv').onclick=()=>save('pairs.csv',csv(z))
new ResizeObserver(draw).observe($('plot'))
labels()
start(key,p)
