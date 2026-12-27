export const DAY=86400000000, M=1000000
export function validate(p){
  function int(n,low,high){return Number.isSafeInteger(n)&&n>=low&&n<=high}
  if(!p||Object.keys(p).sort().join()!=='a,b,offset,ppm,query,tol')throw Error('fields')
  if(!int(p.ppm,0,10000)||!int(p.tol,0,M)||!int(p.query,0,DAY))throw Error('limits')
  if(!Array.isArray(p.offset)||p.offset.length!==2||!int(p.offset[0],-DAY,DAY)||
    !int(p.offset[1],p.offset[0],DAY))throw Error('offset')
  for(const key of ['a','b']){
    const s=p[key]
    if(!Array.isArray(s)||!s.length||s.length>2000)throw Error('length')
    for(let i=0;i<s.length;i++){
      if(!int(s[i],0,DAY)||i&&s[i]<=s[i-1])throw Error('order')
      if(i&&BigInt(s[i]-s[i-1])*BigInt(M-(key==='a'?p.ppm:0))<=BigInt(2*p.tol*M))throw Error('spacing')
    }
  }
  return p
}
export function parse(text){
  if(text.length>128000)throw Error('length')
  return validate(JSON.parse(text,(key,v,ctx)=>{
    if(typeof v==='number'&&ctx?.source&&!/^-?\d+$/.test(ctx.source))throw Error('integer')
    return v
  }))
}
export function candidates(p){
  validate(p)
  const list=[]
  let j=0
  p.a.forEach((x,i)=>{
    const reach=Math.floor(x*p.ppm/M)+p.tol
    const left=x+p.offset[0]-reach,right=x+p.offset[1]+reach
    while(j<p.b.length&&p.b[j]<left)j++
    for(let k=j;k<p.b.length&&p.b[k]<=right;k++){
      if(list.length===2000)throw Error('candidates')
      list.push({i,j:k,x,b:p.b[k]-x})
    }
  })
  return list
}
export const decimal=s=>{const [a,b]=s.split('/');return Number(a)/Number(b)}
