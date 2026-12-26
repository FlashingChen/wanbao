import test from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// 源码里的 @system.* 只有手表上有，这里换成可控的假接口
const src = new URL('../src/common/', import.meta.url)
let copy = 0
async function load(name) {
  const dir = mkdtempSync(join(tmpdir(), 'aihot-' + ++copy + '-'))
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  for (const f of ['gzip.js', 'model.js', 'net.js', 'store.js']) {
    writeFileSync(join(dir, f), readFileSync(new URL(f, src), 'utf8')
      .replace("import fetch from '@system.fetch'", 'const fetch = { fetch: o => globalThis.net(o) }')
      .replace("import request from '@system.request'", 'const request = globalThis.dl')
      .replace("import file from '@system.file'", 'const file = globalThis.disk')
      .replace('const TIMEOUT = 20000', 'const TIMEOUT = 60'))
  }
  return import(join(dir, name))
}
let files = {}
globalThis.disk = {
  readText: o => o.uri in files ? o.success({ text: files[o.uri] }) : o.fail('', 301),
  writeText: o => { files[o.uri] = o.text },
  readArrayBuffer: o => o.uri in files ? o.success({ buffer: files[o.uri] }) : o.fail('', 301),
  delete: o => { delete files[o.uri] }
}
globalThis.dl = { download: o => o.fail('', 1000) }
const { decode, salvage } = await load('gzip.js')
const toText = d => decode(d).text
const m = await load('model.js')
const freshStore = async () => (await load('store.js')).default
globalThis.window = {}
new Function('window', readFileSync(new URL('../preview/data.js', import.meta.url), 'utf8'))(globalThis.window)
const { DEMO } = globalThis.window
const now = DEMO.now
const buf = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length)

test('解压结果和原文一致，各种压缩级别与内容', () => {
  const texts = ['', 'a', JSON.stringify(DEMO), '中文😀'.repeat(5000), Array.from({ length: 9000 }, (_, i) => (i * 7919) % 9973).join()]
  for (const t of texts) for (const level of [0, 1, 6, 9]) assert.equal(toText(buf(gzipSync(t, { level }))), t)
  assert.equal(toText(buf(Buffer.from('没有压缩'))), '没有压缩')
  assert.equal(toText('已经是文字'), '已经是文字')
})

test('坏数据和超大数据会报错，不会卡住', () => {
  const z = gzipSync(JSON.stringify(DEMO))
  assert.throws(() => toText(buf(gzipSync('x'.repeat(300 * 1024)))))
  for (let i = 20; i < z.length - 8; i += 37) {
    const bad = Buffer.from(z)
    bad[i] ^= 0x55
    try { toText(buf(bad)) } catch (e) {}
  }
})

test('重置：先选还没到的预告，过期后自动换成别的', () => {
  const d = m.resetData(DEMO.resets.codex)
  assert.equal(m.labelOf(m.pick(d, now), now), '将重置额度')
  assert.equal(m.timeOf(m.pick(d, now), now), '预计明天 04:00–08:00')
  const later = Date.parse('2026-12-27T09:00:00+08:00')
  const e = m.pick(d, later)
  assert.equal(m.isAhead(e, later), false)
  assert.equal(m.pick(m.resetData(DEMO.resets['grok-bot']), now), null)
})

test('缓存过夜后，“明天”会变成“今天”', () => {
  const d = JSON.parse(JSON.stringify(m.resetData(DEMO.resets.codex)))
  const t = Date.parse('2026-12-27T00:30:00+08:00')
  assert.equal(m.timeOf(m.pick(d, t), t), '预计今天 04:00–08:00')
})

test('字段缺失时不崩溃', () => {
  for (const j of [null, {}, { items: [{}] }, { items: [{ title: null, source: null }] }]) m.newsPage(j)
  for (const j of [null, {}, { events: [{}] }, { events: [{ status: 'announced', posts: [] }] }]) {
    const d = m.resetData(j)
    const e = m.pick(d, now)
    if (e) { m.labelOf(e, now); m.timeOf(e, now) }
    m.logOf(d, now)
  }
  assert.ok(m.newsPage({ items: Array(50).fill({ title: 'x' }) }).list.length === 10)
})

test('长概述分段后内容不丢', () => {
  const s = DEMO.items.items[0].summary
  assert.equal(m.paragraphs(s).join(''), s)
})

const run = (store, tab) => new Promise(r => tab === 'news' ? store.loadNews('', r) : store.loadResets(() => true, () => {}, r))

test('五个重置接口逐个请求，同时最多一个', async () => {
  const store = await freshStore()
  let live = 0, peak = 0, calls = 0
  globalThis.net = o => { calls++; peak = Math.max(peak, ++live); setTimeout(() => { live--; o.success({ code: 200, data: buf(gzipSync(JSON.stringify(DEMO.resets.codex))) }) }, 5) }
  assert.equal(await run(store, 'resets'), null)
  assert.deepEqual([calls, peak], [5, 1])
})

test('被限流、断网、超时、坏数据都给出提示', async () => {
  for (const [net, want, max] of [
    [o => o.success({ code: 429 }), '请求太频繁，请稍后再试', 1],
    [o => o.success({ code: 503 }), 'AI HOT 暂时打不开', 1],
    [() => {}, '连接超时', 1],
    [o => o.fail('', 1), '没有网络', 3],
    [o => o.success({ code: 406 }), '数据暂时读不到', 3],
    [o => o.success({ code: 200, data: '{坏' }), '数据暂时读不到', 3]
  ]) {
    const store = await freshStore()
    let calls = 0
    globalThis.net = o => { calls++; net(o) }
    assert.equal(await run(store, 'resets'), want)
    assert.equal(calls, max)
    assert.match(store.trace, /^1\.2\.2 0:/)
    assert.equal(await run(store, 'news'), want)
  }
})

const drain = store => new Promise(r => store.init(r))

test('已读、大字、选择产品重启后还在，坏的设置文件不影响启动', async () => {
  files = {}
  let store = await freshStore()
  await drain(store)
  for (let i = 0; i < 100; i++) store.markRead('标题' + i)
  store.markRead('标题99')
  store.setBig(true)
  store.toggle('claude')
  store = await freshStore()
  await drain(store)
  assert.equal(store.prefs.read.length, 80)
  assert.deepEqual([store.isRead('标题99'), store.isRead('标题0'), store.prefs.big], [true, false, true])
  assert.equal(store.shown().includes('claude'), false)
  for (const bad of ['{', 'null', '{"read":1}']) {
    files['internal://files/prefs.json'] = bad
    store = await freshStore()
    await drain(store)
    assert.equal(store.shown().length, 5)
  }
})

test('只请求选中的产品，至少保留一个，重新打开后会补取', async () => {
  files = {}
  const store = await freshStore()
  const hit = []
  globalThis.net = o => { hit.push(o.url.match(/v1\/(.*)-resets/)[1]); setTimeout(() => o.success({ code: 200, data: buf(gzipSync(JSON.stringify(DEMO.resets.codex))) }), 1) }
  for (const k of ['claude', 'antigravity', 'grok-bot', 'minimax']) assert.equal(store.toggle(k), true)
  assert.equal(store.toggle('codex'), false)
  await run(store, 'resets')
  assert.deepEqual(hit, ['codex'])
  assert.equal(store.stale('resets'), false)
  store.toggle('minimax')
  assert.equal(store.stale('resets'), true)
  // 取到一半改选择：这一轮不算完整
  const half = run(store, 'resets')
  store.toggle('claude')
  await half
  assert.equal(store.stale('resets'), true)
  await run(store, 'resets')
  assert.deepEqual(hit.slice(-3), ['codex', 'claude', 'minimax'])
  assert.equal(store.stale('resets'), false)
})

test('翻过的旧页断网也能看，最多留 3 页，还能回到最新', async () => {
  files = {}
  let store = await freshStore()
  await drain(store)
  let calls = 0
  const page = c => ({ items: DEMO.items.items.map(x => ({ ...x, title: c + x.title })), page: { hasMore: true, nextCursor: 'c' + (Number(c.slice(1) || 0) + 1) } })
  const online = o => { calls++; const c = (o.url.match(/cursor=(\w+)/) || [])[1] || ''; o.success({ code: 200, data: buf(gzipSync(JSON.stringify(page(c)))) }) }
  globalThis.net = online
  const go = c => new Promise(r => store.loadNews(c, r))
  for (const c of ['', 'c1', 'c2', 'c3', 'c4']) assert.equal(await go(c), null)
  assert.equal(calls, 5)
  assert.equal(Object.keys(files).filter(f => /old\d/.test(f)).length, 3)
  store = await freshStore()
  await drain(store)
  globalThis.net = o => { calls++; o.fail('', 0) }
  assert.equal(await go('c4'), null)
  assert.match(store.news.list[0].title, /^c4/)
  assert.equal(store.news.latest, false)
  assert.equal(calls, 5)
  assert.equal(await go('c1'), '没有网络')
  await new Promise(r => store.restore(r))
  assert.equal(store.news.latest, true)
  assert.equal(store.news.list[0].title, DEMO.items.items[0].title)
  // 旧页文件坏了就重新联网取
  globalThis.net = online
  for (const f of Object.keys(files)) if (/old\d/.test(f)) files[f] = '{'
  assert.equal(await go('c4'), null)
})

// 放大到接近真实响应的体积：每条带原标题、链接等字段
const real = { schemaVersion: 1, items: DEMO.items.items.map((x, i) => ({ id: 'id' + i, ...x, originalTitle: x.title + i, links: { aihot: 'https://aihot.news/items/' + i, original: 'https://example.com/a?b=[{"' + i }, reason: x.summary.slice(0, 40) })), page: { hasMore: true, nextCursor: 'c' } }

test('响应在任意位置被截断，都能救回前面完整的条目', () => {
  const text = JSON.stringify(real)
  const z = gzipSync(text)
  let rescued = 0
  for (let cut = 1; cut < z.length; cut += 41) {
    const out = decode(buf(z.subarray(0, cut)))
    assert.ok(text.startsWith(out.text.slice(0, -2)))
    const got = salvage(out.text, 'items')
    if (got) { rescued++; got.items.forEach((x, i) => assert.deepEqual(x, real.items[i])) }
  }
  assert.ok(rescued > 20)
  assert.deepEqual(salvage('{"count":0,"events":[],"activ', 'events'), { events: [] })
  assert.equal(salvage('{"events":[{"a":1', 'events'), null)
})

const zipped = gzipSync(JSON.stringify(real))
const latin = zipped.toString('latin1')
for (const [name, net, dl] of [
  ['正常字节', o => o.success({ code: 200, data: buf(zipped) })],
  ['字节视图而不是 ArrayBuffer', o => o.success({ code: 200, data: new Uint8Array(zipped) })],
  ['压缩内容塞进文字', o => o.success({ code: 200, data: latin })],
  ['固件已自动解压成文字', o => o.success({ code: 200, data: JSON.stringify(real) })],
  ['固件已自动解析成对象', o => o.success({ code: 200, data: real })],
  ['只在 8KB 处截断', o => o.success({ code: 200, data: JSON.stringify(real).slice(0, 4000) })],
  ['不支持字节方式', o => o.responseType === 'text' ? o.success({ code: 200, data: JSON.stringify(real) }) : o.success({ code: 200 })],
  ['状态码是文字', o => o.success({ code: '200', data: buf(zipped) })],
  ['只能存成文件', o => { if (o.responseType !== 'file') return o.fail('', 202); files['internal://tmp/a'] = new Uint8Array(zipped); o.success({ code: 200, data: 'internal://tmp/a' }) }],
  ['只有下载器可用', o => o.success({ code: 406 }), { download: o => o.success({ token: 1 }), onDownloadComplete: o => { files['internal://cache/b'] = new Uint8Array(zipped); o.success({ uri: 'internal://cache/b' }) } }]
]) {
  test('能读：' + name, async () => {
    files = {}
    globalThis.dl = dl || { download: o => o.fail('', 1000) }
    let calls = 0
    globalThis.net = o => { calls++; net(o) }
    const store = await freshStore()
    await new Promise(r => store.init(r))
    assert.equal(await run(store, 'news'), null)
    assert.ok(store.news.list.length >= 3)
    assert.equal(store.news.list[0].title, DEMO.items.items[0].title)
    const before = calls
    assert.equal(await run(store, 'news'), null)
    assert.ok(calls - before <= 1, '第二次应直接用成功过的取法')
    assert.deepEqual(Object.keys(files).filter(f => !f.startsWith('internal://files/')), [], '临时文件要删掉')
  })
}
