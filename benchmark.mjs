import {solve} from './core.mjs'
import {M,candidates,decimal} from './data.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const seed=193103
let state=seed
const random=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n)}
function simulate(k){
  const periodic=k%3===0
  const count=20+random(13),step=200000
  let now=0
  const a=Array.from({length:count},()=>now+=periodic?step:100000+random(step))
  const drift=random(201)-100,start=40000+random(50001)
  const b=[],truth=[]
  for(let i=0;i<count;i++){
    if(periodic&&(i<2||i>=count-2)||random(100)<19)continue
    const v=Math.round(a[i]*(1+drift/M))+start+random(101)-50
    truth.push([i,b.length])
    b.push(v)
    if(random(100)<16)b.push(v+15000+random(30000))
  }
  return {periodic,truth,p:{a,b,offset:[-370000,500000],ppm:150,tol:52,query:a[10]}}
}
function compare(p,truth){
  const key=pair=>pair.join()
  const correct=new Set(truth.map(key))
  const metric=pairs=>({count:pairs.length,right:pairs.filter(a=>correct.has(key(a))).length})
  const results={}
  function timed(name,f){
    const t=performance.now(),result=f(),ms=performance.now()-t
    assert(ms<2000)
    results[name]={...metric(result),ms}
  }
  // Index assumes the first hits correspond, then fits a single bounded offset.
  function at(c){
    if(c<p.offset[0]||c>p.offset[1])return []
    return candidates(p).filter(x=>Math.abs(x.b-c)<=p.tol).map(x=>[x.i,x.j])
  }
  timed('index',()=>{
    const c=p.b[0]-p.a[0]
    return at(c).filter(([i,j])=>i===j)
  })
  timed('nearest',()=>at((p.offset[0]+p.offset[1])/2))
  // Exhaust every candidate centre pair and every one-point unit-slope fit.
  let centred=[],distance=Infinity
  timed('twoPoint',()=>{
    const cells=candidates(p)
    let best=[]
    function test(n,d,c){
      if(Math.abs(n)*M>p.ppm*d||c<p.offset[0]*d||c>p.offset[1]*d)return
      const pairs=[]
      for(const a of cells)if(Math.abs(c+n*a.x-d*a.b)<=p.tol*d)pairs.push([a.i,a.j])
      const dist=Math.abs(c/d-(p.offset[0]+p.offset[1])/2)
      if(pairs.length>best.length||pairs.length===best.length&&dist<distance){
        distance=dist
        centred=pairs
      }
      if(pairs.length>best.length)best=pairs
    }
    for(const a of cells){
      test(0,1,a.b)
      for(const b of cells)if(b.x>a.x){
        const d=b.x-a.x,n=b.b-a.b
        test(n,d,a.b*d-n*a.x)
      }
    }
    return best
  })
  results.centred={...metric(centred),ms:results.twoPoint.ms}
  const t=performance.now()
  const z=solve(p)
  results.exact={...metric(z.forced),ms:performance.now()-t,score:z.score,patterns:z.patterns.length}
  assert(results.exact.ms<2000&&z.score>=results.twoPoint.count&&z.score>=truth.length)
  return results
}
const rows=[],examples=[]
for(let i=0;i<180;i++){
  const {p,periodic,truth}=simulate(i)
  const r=compare(p,truth)
  rows.push({periodic,truth:truth.length,...r})
  if(i<3||r.exact.count!==r.exact.right||r.exact.score>truth.length||
    examples.length<10&&r.twoPoint.count<r.exact.score)examples.push({i,p,truth})
}
function statistics(rows){
  const sum=f=>rows.reduce((s,r)=>s+f(r),0)
  const summary={cases:rows.length,truePairs:sum(r=>r.truth),ambiguous:sum(r=>r.exact.patterns>1),
    maxCount:sum(r=>r.exact.score),betterThanTwo:sum(r=>r.exact.score>r.twoPoint.count),
    overfit:sum(r=>r.exact.score>r.truth)}
  for(const name of ['index','nearest','twoPoint','centred','exact']){
    const t=rows.map(r=>r[name].ms).sort((a,b)=>a-b)
    const returned=sum(r=>r[name].count),right=sum(r=>r[name].right)
    summary[name]={returned,right,medianMs:(t[t.length/2]+t[t.length/2-1])/2,maxMs:t.at(-1)}
  }
  return summary
}
const raw=JSON.parse(readFileSync('evidence/pipe.json','utf8'))
const truth=raw.left.flatMap((k,i)=>raw.right.includes(k)?[[i,raw.right.indexOf(k)]]:[])
const pipe=compare(raw.input,truth),observed=raw.elapsed[raw.holdout][1]
const observedInRange=solve(raw.input).ranges.some(([l,h])=>decimal(l)<=observed&&observed<=decimal(h))
const stress=[]
for(const size of [1000,2000]){
  const a=Array.from({length:size},(_,i)=>i*500000)
  for(const shifted of [false,true]){
    const b=a.slice()
    if(shifted)b[3]+=800
    const p={a,b,offset:[-20000,20000],ppm:100,tol:100,query:100000}
    const t=performance.now(),z=solve(p),ms=performance.now()-t
    assert.equal(z.score,size-Number(shifted))
    assert(ms<10000)
    let generalMs=null
    if(size===1000&&shifted){
      const start=performance.now(),general=solve(p,{fast:false})
      generalMs=performance.now()-start
      assert.deepEqual(general,z)
    }
    stress.push({size,shifted,ms,generalMs,score:z.score,candidates:z.candidates})
  }
}
const summary={seed,all:statistics(rows),periodic:statistics(rows.filter(x=>x.periodic)),
  irregular:statistics(rows.filter(x=>!x.periodic)),pipe,observedInRange,stress,peakKiB:process.resourceUsage().maxRSS}
console.log(JSON.stringify({summary,rows,examples},null,2))
