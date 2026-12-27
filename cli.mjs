import {readFileSync} from 'node:fs'
import {parse} from './data.mjs'
import {solve} from './core.mjs'
import {suggest,csv} from './inspect.mjs'
import {isDeepStrictEqual} from 'node:util'

try{
  const [cmd,name,file]=process.argv.slice(2)
  const demo=['demo','pipe','fork','irregular'].includes(cmd)
  if(!demo&&!['solve','verify','csv'].includes(cmd))throw Error('usage')
  const p=parse(readFileSync(demo?'examples/'+(cmd==='demo'?'loop':cmd)+'.json':name,'utf8'))
  const z=solve(p)
  const report={...z,ask:suggest(p,z)}
  if(cmd==='verify'){
    if(!isDeepStrictEqual(report,JSON.parse(readFileSync(file,'utf8'))))throw Error('report mismatch')
    console.log('Verified by replay')
  }else if(cmd==='csv')process.stdout.write(csv(z))
  else console.log(JSON.stringify(report,null,2))
}catch(e){
  console.error(e.message)
  console.error('Use demo, pipe, fork, irregular, solve input.json, csv input.json or verify input.json report.json')
  process.exitCode=1
}
