// EN is the markup itself; ZH maps data-i18n keys to Chinese. Dynamic strings use t(en, zh).
export const ZH = {
  skip: '跳到正文', navGames: '游戏', navCpu: 'CPU', navTour: '锦标赛', navBuild: '制作卡带', arcade: '打开街机',
  heroLine: '一台 CPU 由 2,978 个 NAND 门构成的掌机。每个分数都由 X Layer 裁定。',
  play: '立即游玩', watch: '观看一次争议', running: '正在本页运行：', cycles: '周期', evals: '门运算', speed: 'kHz，本页实测', flip: '翻到背面，看逻辑门翻转', flipBack: '翻回正面',
  gamesLine: '13 款原创卡带，其中 5 款支持双人。',
  g_fight: '格斗', g_volley: '球拍对战', g_tanks: '坦克对战', g_climber: '梯子与滚桶', g_four: '四子连珠', g_reversi: '黑白棋', g_breaker: '打砖块', g_invaders: '固定射击', g_maze: '迷宫追逐', g_stack: '方块堆叠', g_snake: '贪吃蛇', g_rain: '躲避', g_template: '入门模板', twoP: '1–2 人',
  cpuLine: 'NES 时代的 6502，用 TapeOut NAND 门重建。',
  regs: '寄存器', regsSub: 'A · X · Y · S · P · PC', dec: '译码器', decSub: '操作码 → 微操作', ctl: '控制', ctlSub: '逐周期状态机', alu: 'ALU', aluSub: '加法 · 逻辑 · 移位 · BCD',
  coreMod: 'cpu 模块', aluMod: 'ALU 模块', gates: '门', latches: '锁存器', abus: '地址总线 16 位', dbus: '数据总线 8 位', mem: '内存与卡带，64 KB',
  modNote: '来自分层综合（2,990）。链上使用的扁平网表为 2,978 个门。',
  fNand: 'NAND 门', fLatch: '锁存器', fNet: 'TapeOut 网表', fTest: 'Klaus Dormann 6502 功能测试', fPass: '通过，9,600 万周期', fSpeed: '本浏览器速度',
  tourLine: '有争议的运行被不断对半分，直到只剩一个周期。X Layer 在电路上执行这个周期。',
  recTitle: '录制的运行 · 本地 X Layer 主网分叉 · 条形为对数刻度', claimed: '声称分数', real: '芯片重放分数', length: '运行长度', prev: '上一步', next: '下一轮', replay: '重播',
  honest: '它证明游戏按规则进行。它无法证明是真人在操作。',
  buildLine: '在浏览器里写 6502，在芯片上运行，在链上出售。', size: '卡带大小上限', sizeV: '61 KB', price: '价格与数量', priceV: '由你决定',
  you: '开发者', platform: '平台', studio: '打开 Studio', store: '浏览商店',
  status: '状态', statusLine: '以下功能目前运行在本地 X Layer 主网分叉上。', today: '今天可用（本地主网分叉）', nextH: '下一步',
  s1: '门级 6502 上的 13 款原创卡带', s2: '带保证金的分数声明，以及在 TapeOut 电路上裁定的单周期争议', s3: '85/15 分成的卡带商店', s4: 'Studio 和 X 帖子嵌入播放器',
  n1: 'X Layer 主网上的流片与合约', n2: '经过核验的高分赛季', n3: '托管到 DeWEB',
  built: '基于 TapeOut 与 X Layer 构建', fArcade: '街机', fStudio: 'Studio', fEmbed: 'X 帖子嵌入播放器',
  navArcade: '街机', navStudio: 'Studio', demo: '演示', pressStart: '按开始键或空格键开始', start: '开始', aScore: '分数', aClock: '时钟',
  arcLine: '在门级 6502 上玩 13 款卡带中的任意一款。锦标赛的运行可以在 X Layer 上重放和核验。', twoP: '1–2 名玩家',
  share: '在 X 上分享分数', verify: '重放并核验本次运行', chainCheck: '在 X Layer 上核验这个周期', loadBin: '载入 .bin 或 .s 文件',
  aTour: '锦标赛', aPrize: '奖池', aEnds: '剩余时间', aStore: '卡带商店', aStoreLine: '运行在 X Layer 上。开发者获得每笔销售的 85%。',
  aNetSize: '网表大小', aProc: '处理器合约', aCid: '电路 ID', notTaped: '尚未流片',
  stLine: '用 6502 汇编写卡带，然后在本页的门级芯片上运行。', example: '示例', run: '运行', stopB: '停止', download: '下载 .bin',
  playArc: '在街机中游玩', stLoading: '正在载入芯片…', stReady: '芯片已就绪', tapPlay: '点击游玩', moreGames: '全部 13 款游戏',
  editor: '源代码', preview: '预览', bytesL: '字节', g_template: '入门套件',
  openFile: '打开 .s 文件', starter: '入门模板', agentH: '用 AI 编程助手开发', agentLine: '连接钱包即可获得你的 MCP 链接。AI 助手在真实芯片上编写和测试，上架内容由你签名。', dlSkill: '下载 SKILL.md',
  linkBtn: '连接钱包', copy: '复制', waiting: '等待你签名',
  toClaude: '添加到 Claude', toGpt: '添加到 ChatGPT', toCursor: '添加到 Cursor', toVscode: '添加到 VS Code', toCC: '复制 Claude Code 命令', connHint: 'Cursor 和 VS Code 会自动填入链接。Claude 和 ChatGPT 会复制链接并打开设置页，粘贴即可。',
};

let lang = 'en';
try { lang = localStorage.getItem('lang') === 'zh' ? 'zh' : 'en'; } catch {}
const subs = new Set();
export const t = (en, zh) => (lang === 'zh' ? zh : en);
export const onLang = (f) => subs.add(f);
export const getLang = () => lang;

export function setLang(next) {
  lang = next;
  try { localStorage.setItem('lang', lang); } catch {}
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.dataset.en ??= el.textContent;
    el.textContent = lang === 'zh' ? ZH[el.dataset.i18n] ?? el.dataset.en : el.dataset.en;
  }
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
  subs.forEach((f) => f(lang));
}
