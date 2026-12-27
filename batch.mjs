import {readFileSync} from 'node:fs'
import {solve} from './core.mjs'
console.log(JSON.stringify(JSON.parse(readFileSync(0,'utf8')).map(solve)))
