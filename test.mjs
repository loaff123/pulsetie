import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync,spawnSync} from 'node:child_process'
import {parse,validate,candidates,decimal,DAY} from './data.mjs'
import {solve} from './core.mjs'
import {csv,suggest} from './inspect.mjs'
import {loop,fork,irregular,pipe} from './samples.mjs'

const load=f=>JSON.parse(readFileSync(f,'utf8'))
const basic={a:[100],b:[100],offset:[-100,100],tol:0,ppm:0,query:100}
test('all CLI and browser examples agree with retained reports',()=>{
  for(const [name,p] of Object.entries({loop,fork,irregular,pipe})){
    assert.deepEqual(load('examples/'+name+'.json'),p)
    const z=solve(p),report={...z,ask:suggest(p,z)}
    assert.deepEqual(report,load('evidence/'+name+'-result.json'))
    assert.deepEqual(report,JSON.parse(execFileSync('node',['cli.mjs',name==='loop'?'demo':name])))
    assert.equal(csv(z).trim().split('\n').length,1+z.patterns.length*z.score)
  }
})
test('two disjoint solutions, no forced links and one useful pulse',()=>{
  const z=solve(loop)
  assert.equal(z.score,8)
  assert.equal(z.ranges.length,2)
  assert.equal(z.forced.length,0)
  assert.deepEqual(suggest(loop,z),{index:3,worst:1,answers:[[0,1],[4,1]]})
  assert(decimal(z.ranges[1][0])-decimal(z.ranges[0][1])>1199000)
})
test('a false edge changes a single match',()=>{
  const z=solve(fork)
  assert.equal(z.score,5)
  assert.equal(z.forced.length,4)
  assert.deepEqual(z.ranges,[['39990/1','39999/1'],['40001/1','40010/1']])
  assert.equal(suggest(fork,z).index,3)
})
test('pipe labels are withheld from fitting',()=>{
  const r=load('evidence/pipe.json')
  const z=solve(pipe)
  assert.deepEqual(r.input,pipe)
  assert.deepEqual(r.left.map(i=>r.elapsed[i][0]),pipe.a)
  assert.deepEqual(r.right.map(i=>r.elapsed[i][1]),pipe.b)
  const matches=r.left.flatMap((v,i)=>r.right.includes(v)?[[i,r.right.indexOf(v)]]:[])
  assert.equal(matches.length,83)
  assert.deepEqual(z.forced,matches)
  assert(!r.left.includes(r.holdout)&&!r.right.includes(r.holdout))
  const [x,y]=r.elapsed[r.holdout]
  assert.equal(x,pipe.query)
  assert(z.ranges.some(([l,h])=>decimal(l)<=y&&y<=decimal(h)))
})
test('zero overlap reports prior bounds only',()=>{
  const z=solve({...basic,b:[500],ppm:10000})
  assert.equal(z.score,0)
  assert.deepEqual(z.ranges,[['-1/1','201/1']])
  assert.deepEqual(z.patterns[0].pairs,[])
})
test('touching tolerance and parameter box edges count',()=>{
  const z=solve({...basic,b:[201],tol:1})
  assert.deepEqual(z.ranges,[['200/1','200/1']])
  assert.equal(z.score,1)
})
test('distinct patterns may overlap when projected',()=>{
  const z=solve({...basic,a:[10000],b:[9999,10001],offset:[0,0],ppm:100,query:0})
  assert.equal(z.patterns.length,2)
  assert.deepEqual(z.ranges,[['0/1','0/1']])
})
test('maximum timestamps and negative offsets',()=>{
  const z=solve({...basic,a:[DAY],b:[0],query:DAY,offset:[-DAY,-DAY]})
  assert.equal(z.score,1)
  assert.deepEqual(z.ranges,[['0/1','0/1']])
})
test('reject resets, duplicates and ambiguous spacing',()=>{
  for(const patch of [{a:[5,4]},{b:[0,0]},{tol:1,a:[0,2]},{tol:50,ppm:10000,a:[0,101]},{tol:2,b:[1,5]}])
    assert.throws(()=>solve({...basic,...patch}),/order|spacing/)
})
test('strict schema and resource guard',()=>{
  for(const patch of [{ppm:10001},{tol:-1},{query:DAY+1},{a:[]},{b:[.5]},{offset:[1,0]},{offset:[0]},{q:0}])
    assert.throws(()=>validate({...basic,...patch}))
  assert.throws(()=>parse(JSON.stringify(basic).replace('100','100.00000000000000001')))
  const many=Array.from({length:45},(_,i)=>i)
  assert.throws(()=>candidates({...basic,a:many,b:many}),/candidates/)
})
test('a valid best solution by itself cannot stand in for the whole answer',()=>{
  const x=spawnSync('node',['cli.mjs','verify','examples/loop.json','evidence/rejected.json'])
  assert.equal(x.status,1)
  assert.match(x.stderr.toString(),/mismatch/)
})
test('near-full shortcut agrees with the unrestricted sweep',()=>{
  const canonical=z=>({...z,patterns:z.patterns.map(({pairs,range})=>({pairs,range}))})
  let s=1931
  function next(n){s=(Math.imul(1664525,s)+1013904223)>>>0;return (s>>>8)%n}
  for(let k=0;k<600;k++){
    const a=Array.from({length:1+next(9)},(_,i)=>DAY-100000+i*11000)
    const b=a.map((x,i)=>x-200+next(21)+(i===1?k%4*20:0))
    const p={a,b,query:k%2?a[0]:0,tol:next(15),ppm:next(5000),offset:[-260,-140]}
    assert.deepEqual(canonical(solve(p)),canonical(solve(p,{fast:false})))
  }
})
test('dropping opposite ends of a train can give a unique wrong map',()=>{
  const p={...basic,a:[0,10000,20000],b:[10000,20000,30000],offset:[0,10000]}
  const z=solve(p)
  assert.equal(z.patterns.length,1)
  assert.equal(z.forced.length,3)
  assert.deepEqual(z.ranges,[['10100/1','10100/1']])
})
test('a sub-millippm shift matters for long sessions',()=>{
  const z=solve({...basic,a:[0,DAY],b:[0,DAY-42],offset:[0,0],ppm:1})
  assert.equal(z.patterns[0].witnesses[0].ppm,'-7/14400')
})
test('refuse excessive output rather than silently truncate',()=>{
  const first=Array.from({length:65},(_,i)=>i*100)
  const p={...basic,a:[0,10000000],b:first.concat(first.map(x=>x+10000000)),offset:[0,6400],ppm:1000}
  assert.throws(()=>solve(p),/output/)
})
