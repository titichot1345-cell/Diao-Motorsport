import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
const run = execFileSync('godot',['--headless','--script','tests/board_drive.gd'],{encoding:'utf8'})
const inputs = run.match(/RUN=([A-L]+)/)[1]
const ms = Number(run.match(/TIME=(\d+)/)[1])
const server = spawn(process.execPath,['server/board.mjs'],{env:{...process.env,PORT:'18787',BOARD_DB:':memory:'}})
const url = 'http://127.0.0.1:18787/api/oval-gt3-v1'
const read = async () => (await fetch(url)).json()
async function post(trace, status, key='a') {
  const response = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({key:key.repeat(64),inputs:trace,ms:1})})
  assert.equal(response.status,status)
}
try {
  await once(server.stdout,'data')
  assert.deepEqual(await read(),[])
  await post('?',400)
  await post('A'.repeat(36001),400)
  await post('B'.repeat(36000),422)
  await post(inputs,200)
  await post(inputs,200)
  const first = await read()
  assert.equal(first.length,1)
  assert.equal(first[0].ms,ms)
  await post(inputs,200,'b')
  assert.deepEqual((await read()).map(x=>x.place),[1,1])
  console.log('PASS verified replay, forged time ignored, malformed/long/incomplete runs, duplicates, ties',ms)
} finally {
  server.kill()
}
