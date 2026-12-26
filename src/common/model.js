// 把接口返回的大对象压成界面需要的几个短字符串。这里没有任何系统依赖，可以在电脑上单测。
const DAY = 86400000
const BJ = 8 * 3600000

const CATEGORY = {
  'ai-models': '模型',
  'ai-products': '产品',
  industry: '行业',
  paper: '论文',
  tip: '教程',
  opinion: '观点'
}

export const PRODUCTS = [
  { key: 'codex', name: 'Codex' },
  { key: 'claude', name: 'Claude' },
  { key: 'antigravity', name: 'Antigravity' },
  { key: 'grok-bot', name: 'Grok Bot' },
  { key: 'minimax', name: 'MiniMax' }
]

function cut(s, n) {
  s = String(s || '').replace(/\s+/g, ' ').trim()
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}

function two(n) {
  return n < 10 ? '0' + n : '' + n
}

function clock(ms) {
  const d = new Date(ms + BJ)
  return two(d.getUTCHours()) + ':' + two(d.getUTCMinutes())
}

function day(ms, now) {
  const diff = Math.floor((ms + BJ) / DAY) - Math.floor((now + BJ) / DAY)
  if (diff === 0) return '今天'
  if (diff === 1) return '明天'
  if (diff === -1) return '昨天'
  const d = new Date(ms + BJ)
  return d.getUTCMonth() + 1 + '月' + d.getUTCDate() + '日'
}

// 所有时间都按北京时间显示，和网站一致
export function stamp(ms, now) {
  return ms ? day(ms, now) + ' ' + clock(ms) : ''
}

export function range(a, b, now) {
  if (a === b) return day(b, now) + ' ' + clock(b) + ' 前'
  const end = day(a, now) === day(b, now) ? clock(b) : day(b, now) + ' ' + clock(b)
  return day(a, now) + ' ' + clock(a) + '–' + end
}

function sourceName(s) {
  return cut(String(s || '').replace(/^X：/, '').replace(/\s*[（(].*$/, ''), 18)
}

// 长概述按句子切成小段，每段一个文本节点，滚动时不用整块重绘
export function paragraphs(text) {
  const out = []
  let rest = cut(text, 900)
  while (rest.length > 110) {
    let at = -1
    for (let i = 60; i < 110; i++) {
      if ('。！？；'.indexOf(rest[i]) >= 0) {
        at = i + 1
        break
      }
    }
    if (at < 0) at = rest.indexOf('。', 110) + 1
    if (at <= 0 || at >= rest.length) break
    out.push(rest.slice(0, at))
    rest = rest.slice(at).trim()
  }
  if (rest) out.push(rest)
  return out
}

// 已读记录只存标题的短指纹，80 条不到 1 KB
export function print(title) {
  let h = 5381
  for (let i = 0; i < title.length; i++) h = (h * 33 + title.charCodeAt(i)) >>> 0
  return h.toString(36)
}

export function newsPage(json) {
  const list = []
  const src = (json && json.items) || []
  for (let i = 0; i < src.length && i < 10; i++) {
    const it = src[i]
    list.push({
      title: cut(it.title, 80),
      score: Math.round(it.score) || 0,
      source: sourceName(it.source && it.source.name),
      category: CATEGORY[it.category] || '',
      at: firstTime(it.publishedAt, it.discoveredAt),
      summary: cut(it.summary || it.reason, 900)
    })
  }
  const page = (json && json.page) || {}
  return { list, next: page.hasMore ? page.nextCursor || '' : '' }
}

function firstTime(a, b) {
  return Date.parse(a) || Date.parse(b) || 0
}

// 只存原始时间，不存“明天”这类说法，否则缓存过夜就错了
export function resetData(json) {
  const events = (json && json.events) || []
  const status = json && json.monitor && json.monitor.status
  const ev = []
  for (let i = 0; i < events.length && i < 6; i++) {
    const e = events[i]
    const est = e.estimate
    const w = est && (est.from || est.through) ? est : e.schedule || {}
    const post = e.posts && e.posts[0]
    ev.push({
      card: e.type === 'reset_credit',
      state: (e.presentation && e.presentation.status) || e.status || '',
      from: firstTime(w.from, w.through),
      to: firstTime(w.through, w.from),
      at: firstTime(e.confirmedAt, e.updatedAt),
      text: cut(post && post.text, 220)
    })
  }
  return { ok: !status || status === 'healthy', ev }
}

export function isAhead(e, now) {
  return e.state === 'in_progress' || (e.state === 'announced' && (!e.to || e.to >= now))
}

// 还没到点的重置最重要，其次是最近发生的一次
export function pick(data, now) {
  let next = null
  let last = null
  const ev = (data && data.ev) || []
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i]
    if (isAhead(e, now)) {
      if (!next || (e.to || Infinity) < (next.to || Infinity)) next = e
    } else if (!last || e.at > last.at) {
      last = e
    }
  }
  return next || last
}

export function labelOf(e, now) {
  const ahead = isAhead(e, now)
  if (e.state === 'in_progress') return e.card ? '正在发重置卡' : '正在重置'
  if (ahead) return e.card ? '将发重置卡' : '将重置额度'
  if (e.state === 'confirmed') return e.card ? '已发重置卡' : '已重置'
  if (e.state === 'likely_completed') return e.card ? '可能已发卡' : '可能已重置'
  return '未确认'
}

export function timeOf(e, now) {
  if (isAhead(e, now)) return e.to ? '预计' + range(e.from, e.to, now) : '时间未公布'
  if (e.state === 'confirmed') return stamp(e.at, now)
  return e.to ? '原定' + range(e.from, e.to, now) : stamp(e.at, now)
}

// 列表里的短时间：今天、昨天带钟点，更早只写日期
export function shortStamp(ms, now) {
  const d = day(ms, now)
  return !ms ? '' : d === '今天' || d === '昨天' ? d + ' ' + clock(ms) : d
}

// 离现在多远：{ n: '7', unit: '小时后' }
export function distance(ms, now) {
  const later = ms >= now
  const gap = Math.abs(ms - now)
  const tail = later ? '后' : '前'
  if (gap < 3600000) return { n: '1', unit: '小时内' }
  if (gap < DAY) return { n: '' + Math.floor(gap / 3600000), unit: '小时' + tail }
  return { n: '' + Math.floor(gap / DAY), unit: '天' + tail }
}

// 预告画在“现在到 24 小时后”的刻度上，超过一天就换成 7 天
export function ruler(e, now, width) {
  const span = e.to - now > DAY ? 7 * DAY : DAY
  const at = ms => Math.round((Math.max(0, Math.min(span, ms - now)) / span) * width)
  const left = Math.min(at(e.from), width - 12)
  return { left, width: Math.max(12, at(e.to) - left), end: span === DAY ? '24 小时后' : '7 天后' }
}

// 过去的重置画在“7 天前到现在”的刻度上，越靠右越近
export function pastMark(ms, now, width) {
  const ago = Math.max(0, Math.min(7 * DAY, now - ms))
  return Math.round((1 - ago / (7 * DAY)) * width)
}

export function logOf(data, now) {
  const top = pick(data, now)
  const ev = (data && data.ev) || []
  const list = top ? [top].concat(ev.filter(e => e !== top)) : []
  return list.slice(0, 3).map(e => ({ head: labelOf(e, now), time: timeOf(e, now), text: e.text }))
}
