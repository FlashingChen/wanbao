// 演示用的虚构数据：标题、来源、分数和重置时间都是编的，不来自任何网站。
window.DEMO = {
  now: Date.parse('2026-12-26T20:15:00+08:00'),
  items: { page: { hasMore: true, nextCursor: 'demo2' }, items: [
    { title: '给编程助手布置大任务：先写验收标准，再让它动手', source: { name: '示例周刊' }, category: 'tip', score: 78, publishedAt: '2026-12-26T11:40:00.000Z', summary: '一篇实践文章总结了把大任务交给编程助手的几个习惯。第一步是写清验收标准，让它知道做到什么程度算完成。第二步是先让它提问，把含糊的地方问明白再动手。第三步是把任务拆成能单独检查的小块，每完成一块就运行一次测试。作者认为，最值得花时间的不是提示词，而是说清楚哪些地方不能改、改坏了怎么退回去。' },
    { title: '一款开源小模型发布，普通手机也能离线运行', source: { name: '示例开源站' }, category: 'ai-models', score: 86, publishedAt: '2026-12-26T09:05:00.000Z', summary: '开发团队放出了一款面向手机的小模型，下载后不联网也能完成翻译、摘要和简单问答。团队同时公开了训练方法和评测结果，并提醒它不适合处理需要最新信息的问题。' },
    { title: '研究者用一万道错题，测试模型会不会承认不知道', source: { name: '示例论文速递' }, category: 'paper', score: 81, publishedAt: '2026-12-26T06:30:00.000Z', summary: '研究者收集了一万道没有正确答案的题目，观察模型是编一个答案，还是直接说不知道。结果显示，允许模型回答“不确定”之后，编造的比例明显下降。' },
    { title: '语音助手新增同声传译，两个人可以各说各的语言', source: { name: '示例数码' }, category: 'ai-products', score: 74, publishedAt: '2026-12-26T03:20:00.000Z', summary: '新版语音助手可以同时听两种语言，并把译文分别念给对方。官方说嘈杂环境里仍可能漏句，重要场合建议打开字幕核对。' },
    { title: '把会议录音变成待办清单，只需要三步', source: { name: '示例效率手册' }, category: 'tip', score: 68, publishedAt: '2026-12-25T13:10:00.000Z', summary: '文章给出三步做法：先转成文字，再让模型按负责人整理，最后由人核对日期。作者提醒，模型常把讨论中的想法当成决定，核对这一步不能省。' },
    { title: '观点：评价一个智能体，先看它出错后怎么收场', source: { name: '示例专栏' }, category: 'opinion', score: 72, publishedAt: '2026-12-25T08:45:00.000Z', summary: '作者认为，成功率只说明一半问题。更重要的是出错后能不能及时停下、说明原因，并把改动退回去。' },
    { title: '新的图像模型能看懂手写草图，直接画成流程图', source: { name: '示例设计' }, category: 'ai-models', score: 76, publishedAt: '2026-12-25T02:15:00.000Z', summary: '用户拍下纸上的草图，模型会识别方框、箭头和文字，生成可以继续编辑的流程图。字迹太乱时，它会标出不确定的地方。' },
    { title: '数据中心开始用余热给附近的游泳馆供暖', source: { name: '示例科技' }, category: 'industry', score: 65, publishedAt: '2026-12-24T07:00:00.000Z', summary: '一座数据中心把机房余热送到附近的游泳馆，用来加热池水。运营方表示，这样既减少了散热开销，也降低了场馆的取暖费用。' }
  ] },
  resets: {
    codex: { monitor: { status: 'healthy' }, events: [
      { type: 'direct_reset', status: 'announced', presentation: { status: 'announced' }, estimate: { from: '2026-12-27T04:00:00+08:00', through: '2026-12-27T08:00:00+08:00' }, schedule: null, confirmedAt: null, updatedAt: '2026-12-26T06:49:00+08:00', posts: [{ text: '示例：额度将在明天早上前重置，不需要任何操作。' }] },
      { type: 'direct_reset', status: 'confirmed', presentation: { status: 'confirmed' }, estimate: null, schedule: null, confirmedAt: '2026-12-21T06:20:00+08:00', updatedAt: '2026-12-21T06:20:00+08:00', posts: [{ text: '示例：额度已经恢复。' }] }
    ] },
    claude: { monitor: { status: 'healthy' }, events: [
      { type: 'reset_credit', status: 'confirmed', presentation: { status: 'confirmed' }, estimate: null, schedule: null, confirmedAt: '2026-12-22T03:45:00+08:00', updatedAt: '2026-12-22T03:45:00+08:00', posts: [{ text: '示例：每位订阅用户获得一张重置卡。' }] }
    ] },
    antigravity: { monitor: { status: 'healthy' }, events: [
      { type: 'direct_reset', status: 'confirmed', presentation: { status: 'confirmed' }, estimate: null, schedule: null, confirmedAt: '2026-12-25T06:50:00+08:00', updatedAt: '2026-12-25T06:50:00+08:00', posts: [] }
    ] },
    'grok-bot': { monitor: { status: 'healthy' }, events: [] },
    minimax: { monitor: { status: 'healthy' }, events: [
      { type: 'reset_credit', status: 'confirmed', presentation: { status: 'confirmed' }, estimate: null, schedule: null, confirmedAt: '2026-12-24T10:35:00+08:00', updatedAt: '2026-12-24T10:35:00+08:00', posts: [{ text: '示例：订阅用户获得一次可留存的重置。' }] }
    ] }
  }
}
