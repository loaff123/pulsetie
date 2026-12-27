import {candidates,M} from './data.mjs'

const B=BigInt
function quotient(n,d){
  if(d<0){n=-n;d=-d}
  return {n,d,f:n/d}
}
function sign(v){return v<0n?-1:v>0n?1:0}
// All event numerators and denominators are exact safe integers. Rounded
// division is monotone. Break floating point ties by exact cross products.
function compare(a,b){
  return a.f===b.f?sign(B(a.n)*B(b.d)-B(b.n)*B(a.d)):a.f-b.f
}
function exact(a,b){return sign(a.n*b.d-b.n*a.d)}
function fraction(n,d){
  let a=n<0n?-n:n,b=d
  while(b)[a,b]=[b,a%b]
  return n/a+'/'+d/a
}
function text(r){return fraction(r.n,r.d)}
function between(lo,hi,k,l,h){
  // Intersect lo <= d <= hi with l <= k*d <= h.
  if(k===0)return l<=0&&h>=0?[lo,hi]:null
  const a=quotient(k>0?l:h,k),b=quotient(k>0?h:l,k)
  if(compare(a,lo)>0)lo=a
  if(compare(b,hi)<0)hi=b
  return compare(lo,hi)<=0?[lo,hi]:null
}
// On each boundary, a common intersection after omitting one strip
// must omit the latest start or the earliest end, or an empty interval.
// Keep their runners-up so we can do this in linear time per boundary.
function nearFull(p,cells,lines){
  const mask=(1n<<B(cells.length))-1n, full=[], partial=[]
  for(const line of lines){
    const {x,y}=line
    const box=between(quotient(-p.ppm,M),quotient(p.ppm,M),x,y-p.offset[1],y-p.offset[0])
    if(!box)continue
    let [lo,hi]=box,lo2=lo,hi2=hi,iLo=-1,iHi=-1,miss=-1
    for(let i=0;i<cells.length;i++){
      const c=cells[i]
      const r=between(box[0],box[1],c.x-x,c.b-y-p.tol,c.b-y+p.tol)
      if(!r){
        if(miss!==-1||full.length){miss=-2;break}
        miss=i
        continue
      }
      if(compare(r[0],lo)>0){lo2=lo;lo=r[0];iLo=i}
      else if(compare(r[0],lo2)>0)lo2=r[0]
      if(compare(r[1],hi)<0){hi2=hi;hi=r[1];iHi=i}
      else if(compare(r[1],hi2)<0)hi2=r[1]
    }
    if(miss===-2)continue
    const omit=i=>mask^(1n<<B(i))
    if(compare(lo,hi)<=0){
      if(miss===-1)full.push([mask,lo,hi,line])
      else partial.push([omit(miss),lo,hi,line])
    }else if(miss===-1&&!full.length){
      if(iLo>=0&&compare(lo2,hi)<=0)partial.push([omit(iLo),lo2,hi,line])
      if(iHi>=0&&compare(lo,hi2)<=0)partial.push([omit(iHi),lo,hi2,line])
    }
  }
  return full.length?{hits:full,score:cells.length}:{hits:partial,score:cells.length-1}
}
function sweep(p,cells,line,visit){
  const {x,y}=line
  const window=between(quotient(-p.ppm,M),quotient(p.ppm,M),x,y-p.offset[1],y-p.offset[0])
  if(!window)return -1
  const [l,h]=window
  const events=[{at:l,delta:0},{at:h,delta:0}]
  for(let id=0;id<cells.length;id++){
    const c=cells[id]
    const r=between(l,h,c.x-x,c.b-y-p.tol,c.b-y+p.tol)
    if(!r)continue
    events.push({at:r[0],delta:1,id},{at:r[1],delta:-1,id})
  }
  events.sort((a,b)=>compare(a.at,b.at)||b.delta-a.delta)
  let count=0,peak=0,mask=0n
  for(let i=0;i<events.length;i++){
    const e=events[i]
    if(e.delta>=0){
      count+=e.delta
      if(visit&&e.delta)mask|=1n<<B(e.id)
      if(count>peak)peak=count
    }
    // All starts precede all ends. A single point can be the only optimum.
    if(e.delta<0||i===events.length-1||compare(e.at,events[i+1].at)!==0){
      if(visit)visit(mask,count,e.at,line)
    }
    if(e.delta<0){
      count--
      if(visit)mask^=1n<<B(e.id)
    }
  }
  return peak
}
function point(p,d,{x,y}){
  const n=B(d.n),den=B(d.d),c=B(y)*den-B(x)*n
  return {n:B(p.query)*(den+n)+c,d:den,ppm:fraction(n*B(M),den),offset:fraction(c,den)}
}
function witness({ppm,offset}){return {ppm,offset}}
function pairs(cells,mask){
  const result=[]
  for(let i=0;mask;i++,mask>>=1n)if(mask&1n)result.push([cells[i].i,cells[i].j])
  return result
}
export function solve(p,{fast=true}={}){
  const cells=candidates(p)
  const lines=[]
  for(const {x,b} of cells){
    lines.push({x,y:b-p.tol})
    if(p.tol)lines.push({x,y:b+p.tol})
  }
  for(const y of new Set(p.offset))lines.push({x:0,y})
  let {hits,score}=fast?nearFull(p,cells,lines):{hits:[],score:0}
  const found=new Map()
  function collect(mask,count,d,line){
    if(count!==score)return
    const a=point(p,d,line)
    const r=found.get(mask)
    if(!r){
      if(found.size>=4096||(found.size+1)*score>200000)throw Error('output')
      found.set(mask,{mask,lo:a,hi:a})
    }else{
      if(exact(a,r.lo)<0)r.lo=a
      if(exact(a,r.hi)>0)r.hi=a
    }
  }
  if(hits.length){
    for(const [mask,lo,hi,line] of hits){
      collect(mask,score,lo,line)
      collect(mask,score,hi,line)
    }
  }else{
    score=0
    for(const line of lines){
      line.peak=sweep(p,cells,line)
      score=Math.max(score,line.peak)
    }
    for(const line of lines)if(line.peak===score)sweep(p,cells,line,collect)
  }
  if(!found.size)throw Error('internal')
  const sorted=[...found.values()].sort((a,b)=>exact(a.lo,b.lo)||exact(a.hi,b.hi)||sign(a.mask-b.mask))
  let common=sorted[0].mask
  const union=[]
  const patterns=sorted.map(({mask,lo,hi})=>{
    common&=mask
    const last=union.at(-1)
    if(!last||exact(lo,last.hi)>0)union.push({lo,hi})
    else if(exact(hi,last.hi)>0)last.hi=hi
    return {pairs:pairs(cells,mask),range:[text(lo),text(hi)],witnesses:[witness(lo),witness(hi)]}
  })
  return {score,candidates:cells.length,forced:pairs(cells,common),patterns,
    ranges:union.map(({lo,hi})=>[text(lo),text(hi)])}
}
