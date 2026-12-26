import fetch from '@system.fetch'
import file from '@system.file'
import request from '@system.request'
import { decode, salvage } from './gzip.js'

const TIMEOUT = 20000
const HEADER = { 'Accept-Encoding': 'gzip', Accept: 'application/json' }

// 同一份数据有四种取法，不同固件支持的不一样。哪种成功过，下次就先用哪种。
const WAYS = ['arraybuffer', 'text', 'file', 'download']

let busy = false

function readFile(uri, ok, fail) {
  file.readArrayBuffer({
    uri,
    success(r) {
      ok(r && r.buffer)
      file.delete({ uri, fail() {} })
    },
    fail: (d, code) => fail('r' + code)
  })
}

// ok(状态码, 内容)，fail(说明)
function send(way, url, ok, fail) {
  if (way === 'download') {
    request.download({
      url,
      header: HEADER,
      success: d => request.onDownloadComplete({
        token: d.token,
        success: r => readFile(r.uri, data => ok(200, data), fail),
        fail: (e, code) => fail('d' + code)
      }),
      fail: (e, code) => fail('d' + code)
    })
    return
  }
  fetch.fetch({
    url,
    header: HEADER,
    responseType: way,
    success(res) {
      const code = Number(res.code)
      if (code === 200 && typeof res.data === 'string' && res.data.indexOf('internal://') === 0) {
        readFile(res.data, data => ok(200, data), fail)
      } else {
        ok(code, res.data)
      }
    },
    fail: (e, code) => fail('f' + code)
  })
}

function attempt(way, url, key, done) {
  let over = false
  const finish = result => {
    if (over) return
    over = true
    clearTimeout(timer)
    done(result)
  }
  const timer = setTimeout(() => finish({ error: '连接超时', stop: true, trace: 't' }), TIMEOUT)
  try {
    send(way, url, (code, data) => {
      if (over) return
      if (code !== 200) {
        const limited = code === 429 || code === 566 || code === 567
        const down = code >= 500 && !limited
        return finish({
          error: limited ? '请求太频繁，请稍后再试' : down ? 'AI HOT 暂时打不开' : '数据暂时读不到',
          stop: limited || down,
          trace: '' + code
        })
      }
      let trace = '200'
      try {
        const out = decode(data)
        data = null
        trace += out.kind + out.size
        let json = out.json
        if (!json) {
          try {
            json = JSON.parse(out.text)
          } catch (e) {
            json = salvage(out.text, key)
            trace += '~' + out.text.length
          }
        }
        if (json && Array.isArray(json[key])) return finish({ json })
        finish({ error: '数据暂时读不到', trace: trace + '!' })
      } catch (e) {
        finish({ error: '数据暂时读不到', trace: trace + 'e' })
      }
    }, trace => finish({ error: '没有网络', offline: true, trace }))
  } catch (e) {
    finish({ error: '没有网络', offline: true, trace: 'x' })
  }
}

// 任何时候最多一个请求在跑。key 是要读的数组名。
// urls 给出每次尝试的地址；done(error, json, trace)
function get(first, urlOf, key, done) {
  if (busy) return false
  busy = true
  const order = [first].concat([0, 1, 2, 3].filter(i => i !== first))
  const traces = []
  let best = ''
  let n = 0
  const next = () => {
    const way = order[n]
    attempt(WAYS[way], urlOf(n), key, r => {
      n++
      if (r.json) {
        busy = false
        return done(null, r.json, '', way)
      }
      traces.push(way + ':' + r.trace)
      // “读不到”比“没有网络”更接近真相：说明服务器回应过
      if (!best || !r.offline) best = r.error
      if (r.stop || n === order.length) {
        busy = false
        return done(best, null, traces.join(' '), first)
      }
      setTimeout(next, 200)
    })
  }
  next()
  return true
}

export default { get }
