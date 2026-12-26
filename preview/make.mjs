// npm run build 之后运行：把编译产物和演示数据装进一个网页
import { readFileSync as r, writeFileSync as w } from 'node:fs'
const at = p => new URL(p, import.meta.url)
const js = s => s.replace(/<\/script/g, '<\\/script')
const build = {}
for (const f of ['app.js', 'pages/index/index.js', 'pages/detail/detail.js', 'pages/pick/pick.js', 'pages/about/about.js']) build[f] = 'function ($app_require$, aiot, global, Date) {\n' + r(at('../build/' + f), 'utf8').replace('export default function', 'return function') + '\n}'
let h = r(at('page.html'), 'utf8')
const put = (k, v) => { h = h.split(k).join(js(v)) }
put('/*DATA*/', r(at('data.js'), 'utf8'))
put('/*RUNTIME*/', r(at('runtime.js'), 'utf8'))
put('/*BUILD*/', '{' + Object.keys(build).map(k => JSON.stringify(k) + ': ' + build[k]).join(',\n') + '}')
w(at('index.html'), h)
