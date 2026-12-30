import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const db = new DatabaseSync(process.env.BOARD_DB || ':memory:')
db.exec(`CREATE TABLE IF NOT EXISTS oval_gt3_v1 (
  driver TEXT PRIMARY KEY, ms INTEGER NOT NULL
)`)
const save = db.prepare(`INSERT INTO oval_gt3_v1 VALUES (?,?)
  ON CONFLICT(driver) DO UPDATE SET ms=min(ms,excluded.ms)`)
const top = db.prepare(`SELECT rank() OVER (ORDER BY ms) AS place,
  substr(driver,1,8) AS tag, ms FROM oval_gt3_v1 ORDER BY ms,driver LIMIT 5`)
const cwd = fileURLToPath(new URL('../', import.meta.url))
let active = 0

function verify(inputs) {
  return new Promise((resolve, reject) => {
    const child = spawn('godot', ['--headless','--script','res://server/verify.gd'],
      {cwd, timeout: 6000, killSignal:'SIGKILL'})
    let output = ''
    child.stdout.on('data', data => output += data)
    child.stderr.resume()
    child.on('error', reject)
    child.stdin.on('error', reject)
    child.on('close', code => {
      if (code !== 0) return reject(new Error('Verifier unavailable'))
      resolve(Number(output.match(/^BEST_MS=(\d+)$/m)?.[1]))
    })
    child.stdin.end(inputs + '\n')
  })
}

const server = createServer(async (req, res) => {
  const send = (status, data = {}) => {
    res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'})
    res.end(JSON.stringify(data))
  }
  if (req.url !== '/api/oval-gt3-v1') return send(404)
  if (req.method === 'GET') return send(200, top.all())
  if (req.method !== 'POST') return send(405)
  if (req.headers['content-type'] !== 'application/json') return send(415)
  if (active >= 2) return send(503)
  active++
  try {
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > 37000) return send(413)
    }
    let data
    try { data = JSON.parse(body) } catch { return send(400) }
    if (typeof data?.key !== 'string' || !/^[a-f0-9]{64}$/.test(data.key) ||
        typeof data.inputs !== 'string' || !/^[A-L]{900,36000}$/.test(data.inputs)) return send(400)
    const ms = await verify(data.inputs)
    if (!ms) return send(422)
    const id = createHash('sha256').update(data.key).digest('hex')
    save.run(id, ms)
    send(200, top.all())
  } catch {
    send(503)
  } finally {
    active--
  }
})
server.requestTimeout = 10000
server.listen(Number(process.env.PORT || 8787), '127.0.0.1', () => console.log('Board ready'))
