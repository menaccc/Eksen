'use strict'
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {spawnSync} = require('node:child_process')
const root = path.resolve(__dirname, '..')
const ui = path.join(root, 'ui')
const page = fs.readFileSync(path.join(ui,'index.html'),'utf8')
const assets = Array.from(page.matchAll(/<script src="([A-Za-z0-9_-]+\.js)"><\/script>/g), m=>m[1])
if (!assets.length) throw Error('No UI scripts in index.html')
new vm.Script(assets.map(name=>fs.readFileSync(path.join(ui,name),'utf8')).join('\n;\n'), {filename:'eksen-ui.js'})
console.log('UI scripts parsed:',assets.length)
const files = fs.readdirSync(path.join(root,'tests'))
  .filter(name=>name.endsWith('.test.cjs')||name==='packlinks9.cjs')
  .sort().map(name=>path.join('tests',name))
if (!files.length) throw Error('No tests found')
const result = spawnSync(process.execPath,['--test','--test-concurrency=3',...files], {cwd:root,stdio:'inherit'})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
