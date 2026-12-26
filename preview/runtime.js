// 在浏览器里运行 build/ 下的编译产物：同一份代码，只替换系统接口和绘制层。
(function () {
  const DEF = { div: {}, text: {}, list: {}, 'list-item': {} }
  let owner = null
  function kebab(k) { return k.replace(/[A-Z]/g, m => '-' + m.toLowerCase()) }
  function val(v) { return typeof v === 'function' ? v() : v }
  const aiot = {
    __ce__: (tag, o, kids) => ({ tag, o: o.__opts__, kids }),
    __ci__: (o, fn) => ({ when: o.__opts__.shown, fn }),
    __cf__: (o, fn) => ({ each: o.__opts__.exp, fn })
  }
  function flat(nodes, out) {
    for (const n of nodes) {
      if (n.when) { if (n.when()) flat(n.fn(), out) }
      else if (n.each) { const l = n.each(); const a = Array.isArray(l) ? l : l.__list__; a.forEach((it, i) => flat(n.fn(i, it), out)) }
      else out.push(n)
    }
    return out
  }
  function dom(n, rules, stat) {
    if (!DEF[n.tag]) throw new Error('未支持的组件 ' + n.tag)
    stat.nodes++
    const el = document.createElement(n.o.events && n.o.events.click && n.tag !== 'list' ? 'button' : 'div')
    el.className = 'v v-' + n.tag
    const css = {}
    for (const c of val(n.o.classList) || []) { if (!rules[c]) throw new Error('缺少样式 .' + c); Object.assign(css, rules[c]) }
    const st = val(n.o.style)
    if (st) for (const k in st) css[k] = val(st[k])
    for (const k in css) {
      if (k === 'lines') { el.style.cssText += ';display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;-webkit-line-clamp:' + css[k] }
      else el.style.setProperty(kebab(k), css[k])
    }
    if (n.tag === 'text') el.textContent = val(n.o.value)
    else for (const k of flat(n.kids, [])) el.appendChild(dom(k, rules, stat))
    if (n.o.events && n.o.events.click) el.addEventListener('click', e => { e.stopPropagation(); n.o.events.click(e) })
    return el
  }
  window.VelaHost = function (screen, build, sys) {
    const host = { stat: { nodes: 0, renders: 0 }, stack: [] }
    const req = name => { const m = sys[name.replace('@app-module/', '')]; if (!m) throw new Error('没有接口 ' + name); return m }
    const g = { setTimeout: (...a) => setTimeout(...a), clearTimeout: x => clearTimeout(x), setInterval, clearInterval, $app_require$: req, runGC() {} }
    function run(src) {
      const ex = {}
      src(req, aiot, g, sys.Date || Date)(g, g, g, ex, null)
      if (typeof ex.entry === 'function') ex.entry(ex)
      return ex.default
    }
    const app = run(build['app.js'])
    function draw(p) {
      p.queued = false
      if (!p.live) return
      host.stat.renders++
      host.stat.nodes = 0
      const old = p.el.querySelector('.v-list'); const keep = old ? [old.scrollTop, p.kind] : null
      const el = dom(p.def.template(p.vm), p.rules, host.stat)
      p.el.replaceChildren(el)
      p.kind = p.vm.tab
      const now = p.el.querySelector('.v-list'); if (keep && now && keep[1] === p.kind) now.scrollTop = keep[0]
    }
    function watch(p, o) {
      if (!o || typeof o !== 'object') return o
      return new Proxy(o, { get: (t, k) => { const v = t[k]; return typeof v === 'function' ? v : watch(p, v) }, set: (t, k, v) => { t[k] = v; mark(p); return true } })
    }
    function mark(p) { if (!p.queued) { p.queued = true; Promise.resolve().then(() => { try { draw(p) } catch (e) { console.error(e) } }) } }
    host.push = uri => {
      const path = uri.replace(/^\//, ''); const name = path.split('/').pop()
      const def = run(build[path + '/' + name + '.js'])
      const p = { def, live: true, rules: {}, el: document.createElement('div') }
      for (const [sel, css] of def.style) p.rules[sel[0][1]] = Object.assign(p.rules[sel[0][1]] || {}, css)
      p.el.className = 'v-page'
      const data = JSON.parse(JSON.stringify(def.private)); const vm = { $app: { $def: app } }
      for (const k in def) if (typeof def[k] === 'function' && k !== 'template') vm[k] = def[k].bind(vm)
      for (const k in data) Object.defineProperty(vm, k, { get: () => watch(p, data[k]), set: v => { data[k] = v; mark(p) } })
      p.vm = vm
      const top = host.stack[host.stack.length - 1]
      if (top && top.vm.onHide) top.vm.onHide()
      if (top) top.el.hidden = true
      host.stack.push(p); screen.appendChild(p.el)
      if (vm.onInit) vm.onInit()
      draw(p)
      if (vm.onShow) vm.onShow()
    }
    host.back = () => {
      if (host.stack.length < 2) return false
      const p = host.stack.pop(); p.live = false; if (p.vm.onDestroy) p.vm.onDestroy(); p.el.remove()
      const top = host.stack[host.stack.length - 1]; top.el.hidden = false; if (top.vm.onShow) top.vm.onShow()
      return true
    }
    sys['system.router'].push = o => host.push(o.uri)
    host.push('/pages/index')
    return host
  }
})()
