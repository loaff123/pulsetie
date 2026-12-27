import {solve} from './core.mjs'
import {suggest} from './inspect.mjs'
self.onmessage=({data})=>{
  try{
    const z=solve(data)
    self.postMessage({...z,ask:suggest(data,z)})
  }catch(e){self.postMessage({error:e.message})}
}
