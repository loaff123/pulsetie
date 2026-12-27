// Minimise the largest number of patterns left after identifying one A pulse.
export function suggest(p,z){
  if(z.patterns.length<=1)return null
  const counts=p.a.map(()=>new Map())
  for(const pattern of z.patterns){
    for(const [i,j] of pattern.pairs)counts[i].set(j,1+(counts[i].get(j)||0))
  }
  let best=null
  counts.forEach((m,i)=>{
    const unseen=z.patterns.length-[...m.values()].reduce((s,x)=>s+x,0)
    if(unseen)m.set(-1,unseen)
    const worst=Math.max(...m.values())
    if(m.size>1&&(!best||worst<best.worst||worst===best.worst&&!unseen&&best.answers[0][0]===-1))best={index:i,worst,answers:[...m].sort((a,b)=>a[0]-b[0])}
  })
  return best
}
export function csv(z){
  const common=new Set(z.forced.map(x=>x.join()))
  const rows=['pattern,a_index,b_index,forced,b_min_us,b_max_us,ppm_at_b_min,offset_us_at_b_min,ppm_at_b_max,offset_us_at_b_max']
  z.patterns.forEach(({pairs,range,witnesses},k)=>{
    const rest=[...range,...witnesses.flatMap(w=>[w.ppm,w.offset])]
    if(!pairs.length)rows.push([k+1,'','','',...rest].join(','))
    for(const pair of pairs)rows.push([k+1,pair[0]+1,pair[1]+1,common.has(pair.join()),...rest].join(','))
  })
  return rows.join('\n')+'\n'
}
