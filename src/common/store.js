import file from '@system.file'
import net from './net.js'
import * as model from './model.js'

const API = 'https://aihot.news/api/v1/'
const FRESH = 10 * 60000
const COOLDOWN = 60000
const VERSION = '1.2.2'

// 普通变量，不进页面的响应式数据：界面只拿它需要显示的那几行
const READ_MAX = 80
const OLD_MAX = 3

const store = {
  model,
  version: VERSION,
  detail: null,
  trace: '',
  news: { list: [], next: '', at: 0, latest: true },
  resets: { rows: {}, at: 0 },
  prefs: { read: [], hide: [], big: false, old: [] }
}

let loaded = false
let way = 0

function gc() {
  if (typeof global !== 'undefined' && global.runGC) global.runGC()
}

// 成功过的取法记下来，下次启动直接用
function request(urlOf, key, parse, done) {
  return net.get(way, urlOf, key, (err, json, trace, used) => {
    store.trace = err ? VERSION + ' ' + trace : ''
    if (err) return done(err)
    let value
    try {
      value = parse(json)
    } catch (e) {
      store.trace = VERSION + ' parse'
      return done('数据暂时读不到')
    }
    if (used !== way) {
      way = used
      save('way', { way })
    }
    done(null, value)
  })
}

function save(name, value) {
  try {
    file.writeText({ uri: 'internal://files/' + name + '.json', text: JSON.stringify(value), fail() {} })
  } catch (e) {}
}

function read(name, done) {
  const finish = text => {
    let value = null
    try {
      value = text ? JSON.parse(text) : null
    } catch (e) {}
    done(value)
  }
  try {
    file.readText({ uri: 'internal://files/' + name + '.json', success: r => finish(r.text), fail: () => finish('') })
  } catch (e) {
    finish('')
  }
}

store.init = function (done) {
  if (loaded) return done()
  read('news', n => {
    if (n && Array.isArray(n.list)) store.news = n
    read('resets', r => {
      if (r && r.rows) store.resets = r
      read('way', w => {
        if (w && w.way > 0 && w.way < 4) way = w.way
        read('prefs', p => {
          if (p && Array.isArray(p.read) && Array.isArray(p.hide)) store.prefs = p
          if (!Array.isArray(store.prefs.old)) store.prefs.old = []
          loaded = true
          done()
        })
      })
    })
  })
}

store.isRead = function (title) {
  return store.prefs.read.indexOf(model.print(title)) >= 0
}

store.markRead = function (title) {
  const id = model.print(title)
  const list = store.prefs.read
  if (list.indexOf(id) >= 0) return
  list.push(id)
  if (list.length > READ_MAX) list.splice(0, list.length - READ_MAX)
  save('prefs', store.prefs)
}

store.setBig = function (big) {
  store.prefs.big = big
  save('prefs', store.prefs)
}

store.shown = function () {
  const keys = model.PRODUCTS.map(p => p.key)
  const on = keys.filter(k => store.prefs.hide.indexOf(k) < 0)
  return on.length ? on : keys
}

// 至少留一个产品。新打开的产品没有数据，所以让缓存过期
store.toggle = function (key) {
  const on = store.shown()
  const at = on.indexOf(key)
  if (at >= 0 && on.length === 1) return false
  if (at >= 0) store.prefs.hide.push(key)
  else {
    store.prefs.hide.splice(store.prefs.hide.indexOf(key), 1)
    store.resets.at = 0
  }
  save('prefs', store.prefs)
  return true
}

store.stale = function (name) {
  return Date.now() - store[name].at > FRESH
}

store.coolingDown = function (name) {
  return Date.now() - store[name].at < COOLDOWN
}

// cursor 为空时取最新 10 条。翻页是替换而不是追加，所以内存占用不随翻页增长。
// 翻过的旧页最多留 3 页在本地，再翻到时不联网，断网也能看
store.loadNews = function (cursor, done) {
  const slot = cursor ? store.prefs.old.indexOf(cursor) : -1
  if (slot < 0) return fetchNews(cursor, done)
  read('old' + slot, page => {
    if (!page || page.cursor !== cursor || !Array.isArray(page.list)) {
      if (!fetchNews(cursor, done)) done('请稍后再试')
      return
    }
    store.news = { list: page.list, next: page.next, at: Date.now(), latest: false }
    gc()
    done(null)
  })
  return true
}

function keepOld(cursor, page) {
  const old = store.prefs.old
  let slot = old.indexOf(cursor)
  if (slot < 0) {
    slot = old.length < OLD_MAX ? old.length : (store.prefs.turn || 0) % OLD_MAX
    store.prefs.turn = slot + 1
    old[slot] = cursor
    save('prefs', store.prefs)
  }
  save('old' + slot, { cursor, list: page.list, next: page.next })
}

// 回到最新一页：先用本地存的，过期了界面再去联网
store.restore = function (done) {
  read('news', n => {
    if (n && Array.isArray(n.list)) store.news = n
    done()
  })
}

function fetchNews(cursor, done) {
  // 每换一种取法就少要两条，响应更短，也避免被当成重复请求
  const urlOf = n => API + 'items?mode=selected&limit=' + (10 - n * 2) + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '')
  return request(urlOf, 'items', model.newsPage, (err, page) => {
    if (!err) {
      store.news = { list: page.list, next: page.next, at: Date.now(), latest: !cursor }
      if (cursor) keepOld(cursor, page)
      else save('news', store.news)
      gc()
    }
    done(err)
  })
}

// 只取用户选中的产品，一个接一个，，取到一个显示一个。alive() 返回 false 就停。
store.loadResets = function (alive, each, done) {
  const keys = store.shown()
  let i = 0
  let failed = null
  const step = () => {
    if (!alive()) return done(null, true)
    if (i >= keys.length) {
      // 取的过程中改了选择，就不算完整，留给下一轮补
      if (!failed && store.shown().join() === keys.join()) store.resets.at = Date.now()
      save('resets', store.resets)
      gc()
      return done(failed)
    }
    const key = keys[i]
    const started = request(() => API + key + '-resets/recent', 'events', model.resetData, (err, row) => {
      if (err) failed = err
      else store.resets.rows[key] = row
      if (alive()) each(i)
      i++
      // 断网或被限流时不再继续敲门
      if (err) i = keys.length
      setTimeout(step, 50)
    })
    if (!started) setTimeout(step, 300)
  }
  step()
}

export default store
