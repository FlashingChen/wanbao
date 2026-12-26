![腕报](docs/cover.png)

# 腕报

![Version 1.2.0](https://img.shields.io/badge/version-1.2.0-orange) ![License MIT](https://img.shields.io/badge/license-MIT-blue) ![Platform Xiaomi Vela](https://img.shields.io/badge/platform-Xiaomi%20Vela-lightgrey)

REDMI Watch 5 eSIM 上的 AI 资讯快应用（Xiaomi Vela）。只做两件事：看精选内容的概述，看 AI 产品的额度什么时候重置。

开发者：Flashing 陈

## 界面

| 阅读与大字 | 轻量设计 |
| :---: | :---: |
| ![阅读与大字](docs/read.png) | ![轻量设计](docs/light.png) |
| 额度重置 | 本地缓存 |
| ![额度重置](docs/reset.png) | ![本地缓存](docs/cache.png) |

<details>
<summary>操作演示</summary>

![操作演示](docs/demo.gif)

</details>

## 功能

- **AI 精选**：最新一条占满首屏，点开看概述，可切换大字。看过的会变暗。
- **重置监控**：Codex、Claude、Antigravity、Grok Bot、MiniMax。可以只显示在用的，隐藏的不会联网。
- **本地缓存**：最新一页、最近翻过的 3 页旧内容和重置记录都存在手表里，断网也能看。

## 特别致谢

感谢 [AI HOT](https://aihot.news) 提供精选内容和重置监控的数据。

腕报是个人制作的非官方客户端，和 AI HOT、小米以及各产品厂商无关。内容版权归原作者所有。

## 安装

下载 `.rpk` 文件，用第三方工具 [AstroBox](https://astrobox.online) 装到手表。

1.2.0 已在 REDMI Watch 5 eSIM 真表实测稳定可用。

## 开发

- `npm install`，然后 `npm run build` 生成调试包
- `npm run release` 生成正式包，需要自己在 `sign/release/` 放 `private.pem` 和 `certificate.pem`，不要提交到仓库
- `npm test` 跑数据与网络处理的测试
- `node preview/make.mjs` 用编译产物生成 `preview/index.html`，可在浏览器里点，里面的文章和时间都是虚构的示例

## 为低性能做的取舍

- 没有图片、动画、圆角、阴影和后台任务
- 同一时间最多一个网络请求，20 秒超时；超时或限流后不自动重试
- 精选每页固定 10 条，翻页是替换而不是追加
- 切换栏目时销毁另一栏的节点；首屏先画 4 条，其余下一拍再补
- 10 分钟内的数据读本地缓存，翻过的旧页最多留 3 页；解压后超过 256 KB 的响应直接放弃

## 联网排查

`src/common/net.js` 依次尝试四种取数据的方式（0 字节、1 文字、2 文件、3 下载器），成功的会被记住。响应被截断时保留前面完整的条目。
都失败时，列表底部会显示一行代码，例如 `1.2.0 0:200gx5120~9000! 1:406`：
方式编号、状态码、内容类型（g 压缩、gx 压缩且被截断、b 未压缩字节、s 文字、j 对象、n 空）、收到的长度、解压后的长度。

## 数据

使用 AI HOT 公开接口 `/api/v1/items` 和 `/api/v1/<产品>-resets/recent`，时间一律按北京时间显示。
AI HOT 说明商用需要书面许可，限流约为每分钟 60 次、每小时 150 次。

## 许可

代码使用 [MIT](LICENSE) 许可，不包含 AI HOT 的数据、名称和标志。
