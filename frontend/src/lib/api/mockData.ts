import type {
  DropItem,
  OwnerCalendarItem,
  OwnerEntry,
  OwnerResource,
  OwnerShelfItem,
  PublicEntryDetail,
  PublicHomeResponse,
  PublicPhoto,
  PublicPhotoRoll,
  PublicProfile,
  PublicTimelineResponse,
} from '@/types/api';

/**
 * 开发期高仿真模拟数据（前端独立可运行，零外部图床依赖）
 * - 当 VITE_API_MODE=api 时，前端会自动切走真实 FastAPI 后端数据
 * - 摄影样例图使用轻量矢量光影画（保留 3:2、2:3、16:9 等真实画幅比例）
 */

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export const DEMO_PHOTO_URLS = {
  sunset: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600">
    <defs>
      <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2c3358"/><stop offset="48%" stop-color="#b85d66"/><stop offset="100%" stop-color="#f7b272"/>
      </linearGradient>
      <radialGradient id="s1" cx="68%" cy="56%" r="30%">
        <stop offset="0%" stop-color="#fff4c7"/><stop offset="55%" stop-color="#f7b272" stop-opacity="0.45"/><stop offset="100%" stop-color="#f7b272" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="900" height="600" fill="url(#g1)"/><rect width="900" height="600" fill="url(#s1)"/>
    <circle cx="615" cy="328" r="64" fill="#fff4cf" opacity="0.92"/>
    <path d="M0 410 Q210 375 390 402 T760 390 T900 412 L900 600 L0 600 Z" fill="#1b1f33" opacity="0.72"/>
    <path d="M0 458 L130 458 L130 374 L198 374 L198 458 L330 458 L330 405 L418 405 L418 458 L740 458 L740 340 L805 340 L805 458 L900 458 L900 600 L0 600 Z" fill="#0f121e"/>
    <path d="M0 95 Q380 265 900 120 M0 135 Q410 302 900 165" stroke="#0d101c" stroke-width="3.2" fill="none" opacity="0.65"/>
    <path d="M80 520 L540 520 M615 520 L785 520" stroke="#ffe5a3" stroke-opacity="0.45" stroke-width="4" stroke-linecap="round"/>
  </svg>`),

  blueHour: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 840">
    <defs>
      <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0d1b36"/><stop offset="52%" stop-color="#1e4273"/><stop offset="100%" stop-color="#6fa6cc"/>
      </linearGradient>
    </defs>
    <rect width="600" height="840" fill="url(#g2)"/>
    <circle cx="430" cy="180" r="24" fill="#e8f3ff" opacity="0.9"/>
    <rect x="74" y="340" width="210" height="500" fill="#0c1526"/>
    <rect x="315" y="420" width="215" height="420" fill="#101d34"/>
    <g fill="#fde68a" opacity="0.88">
      <rect x="108" y="388" width="28" height="38" rx="2"/><rect x="160" y="388" width="28" height="38" rx="2"/>
      <rect x="212" y="458" width="28" height="38" rx="2"/><rect x="108" y="528" width="28" height="38" rx="2"/>
      <rect x="355" y="468" width="32" height="42" rx="2"/><rect x="415" y="540" width="32" height="42" rx="2"/>
    </g>
    <path d="M0 725 L600 725 L600 840 L0 840 Z" fill="#080e1a"/>
    <path d="M120 760 L260 760 M360 792 L505 792" stroke="#93c5fd" stroke-opacity="0.42" stroke-width="4" stroke-linecap="round"/>
  </svg>`),

  forestMist: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540">
    <defs>
      <linearGradient id="g3" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#d9ebe2"/><stop offset="52%" stop-color="#7ca895"/><stop offset="100%" stop-color="#22463d"/>
      </linearGradient>
    </defs>
    <rect width="960" height="540" fill="url(#g3)"/>
    <path d="M0 290 Q240 220 490 278 T960 250 L960 540 L0 540 Z" fill="#315c51" opacity="0.62"/>
    <path d="M0 365 Q290 310 560 360 T960 335 L960 540 L0 540 Z" fill="#1c3d35"/>
    <path d="M410 540 Q475 430 520 355 Q540 430 595 540 Z" fill="#d8e6dc" opacity="0.28"/>
    <circle cx="235" cy="148" r="72" fill="#f5faf6" opacity="0.34"/>
  </svg>`),

  monoStairs: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 750">
    <rect width="600" height="750" fill="#17191c"/>
    <polygon points="0,0 440,0 210,750 0,750" fill="#e5e7eb"/>
    <g stroke="#17191c" stroke-width="10">
      <line x1="0" y1="120" x2="405" y2="120"/><line x1="0" y1="210" x2="375" y2="210"/>
      <line x1="0" y1="300" x2="345" y2="300"/><line x1="0" y1="390" x2="318" y2="390"/>
      <line x1="0" y1="480" x2="290" y2="480"/><line x1="0" y1="570" x2="262" y2="570"/>
    </g>
    <circle cx="470" cy="240" r="52" fill="none" stroke="#9ca3af" stroke-width="6"/>
  </svg>`),

  nightRain: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600">
    <defs>
      <linearGradient id="g5" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0b1320"/><stop offset="65%" stop-color="#182b3a"/><stop offset="100%" stop-color="#0d151f"/>
      </linearGradient>
    </defs>
    <rect width="900" height="600" fill="url(#g5)"/>
    <circle cx="240" cy="240" r="88" fill="#fb923c" opacity="0.24"/>
    <circle cx="240" cy="240" r="24" fill="#fed7aa" opacity="0.92"/>
    <circle cx="645" cy="260" r="105" fill="#22d3ee" opacity="0.22"/>
    <circle cx="645" cy="260" r="22" fill="#cffafe" opacity="0.9"/>
    <rect x="0" y="385" width="900" height="215" fill="#091019" opacity="0.82"/>
    <ellipse cx="240" cy="468" rx="95" ry="22" fill="#fb923c" opacity="0.28"/>
    <ellipse cx="645" cy="482" rx="110" ry="26" fill="#22d3ee" opacity="0.25"/>
  </svg>`),
};

export const MOCK_PROFILE: PublicProfile = {
  name: 'Kardy',
  tagline: '把日常光影、多元热爱与顺手小工具装进一座自由生长的数字空间',
  bio: '这里是我长期打理的个人数字基地：记下每天的日程与心情、收藏喜欢的电影书游、存放拍下的慢半拍光影，也塞着顺手的小工具与跨设备中转站。',
  location: '东八区',
  links: [
    { label: 'GitHub', url: 'https://github.com/chz-0606', handle: '@chz-0606' },
    { label: 'Kardy Space', url: 'https://github.com/chz-0606/kardyspace', handle: 'chz-0606/kardyspace' },
    { label: 'Email', url: 'mailto:hello@kardy.example', handle: 'hello@kardy.example' },
  ],
  now: {
    headline: '正在打磨自由生长的个人数字空间 v2（互动日历 · 云中转站 · 私藏架）',
    focus: [
      '升级可点击标注与公私分层的个人日历，把每天的小事和纪念日安放好',
      '上线多元兴趣私藏架与跨设备云中转站，让网站成为平时真的会打开的基地',
      '周末慢下来出门逛逛，顺手拍几张十二月的冬日黄昏',
    ],
    updated_at: '2026-12-19',
  },
  uses: [
    {
      category: '开发与写作环境',
      items: [
        { name: 'React 19 + TypeScript + Vite', detail: '本站前端技术栈', note: '配合 Tailwind v4 与 Motion，写交互极顺手' },
        { name: 'FastAPI + PostgreSQL', detail: '本站后端组合', note: '契约清晰、轻量省内存，2C2G 云服务器跑得很稳' },
        { name: 'Ubuntu + ROS 2 / Gazebo', detail: '机器人学习环境', note: '偶尔折腾仿真建模与 SLAM 建图' },
      ],
    },
    {
      category: '摄影与光影装备',
      items: [
        { name: '微单机身 + 50mm f/1.8', detail: '日常扫街与校园黄昏主力', note: '轻便好带，大光圈拍蓝调时刻很有氛围' },
        { name: '35mm 挂机视角', detail: '旅行与街头纪实', note: '容得下环境故事，适合放进胶卷系列' },
      ],
    },
    {
      category: '硬件记忆角落',
      items: [
        { name: '单片机开发板 & 面包板', detail: '早年点亮过 LED、PWM 呼吸灯与串口外设', note: '名片下方留了一盏可调占空比的小灯作纪念' },
      ],
    },
  ],
  cover: {
    enabled: true,
    show_ring: false,
    show_constellations: true,
  },
};

export const MOCK_ENTRIES: PublicEntryDetail[] = [
  {
    id: 101,
    slug: 'building-kardy-personal-atlas',
    station_id: 'studio',
    entry_type: 'project',
    title: '从零搭一座能用很多年的个人网站',
    summary: '为什么放弃公式化的“你好我是某某”，改用晨光交互 Bento 空间 × 摄影暗房 × 个人运维书桌来安放日常与代码。',
    cover_url: null,
    maturity: 'growing',
    is_locked: false,
    unlock_at: null,
    occurred_at: '2026-12-18',
    first_published_at: '2026-12-18T10:00:00Z',
    updated_at: '2026-12-18T12:00:00Z',
    tags: ['个人网站', 'React', '架构设计'],
    extra_meta: { status: '进行中', tech_stack: ['React 19', 'Tailwind v4', 'FastAPI', 'PostgreSQL'] },
    content_md: `## 为什么要自己从头做一个网站？

市面上的静态博客模板太多了，清一色左边头像、右边按时间倒序的文字列表。写着写着就只剩下一堆没动力翻开的流水账。

我想做的是一个**真正属于自己的数字基地**：

- **首页即工作台（交互式 Bento）**：3D 相机相片堆、手风琴光影展墙、可玩 PWM/ROS 2 迷你实验、微工具架一目了然；
- **时间视角（日历与时间轴）**：年底回看时，重要节点、日常笔记和相机定格的光影都在同一条脉搏里；
- **实用视角（工具与资源）**：把平时高频查和反复算的小事做成纯前端工具，自己每天真的愿意点开。

## 公私分离与长期运维

为了避免写两篇就弃坑，我们把「公开展示」和「我的书桌」彻底拆清：文章、照片胶卷、学习计划、共享资源与个人近况都能在后台一键增删改，零代码即可维护。`,
    related: [],
  },
  {
    id: 102,
    slug: 'ros2-gazebo-room-grid',
    station_id: 'studio',
    entry_type: 'project',
    title: '小车眼里的房间 · Ros2Demo 第 7 章建图交互展板',
    summary: '把 Gazebo 仿真扫描出的 379×229 栅格地图搬进浏览器，按 Nav2 规范换算真实米制坐标，并可直接在房间里点选起点与终点跑 A* 寻路。',
    cover_url: null,
    maturity: 'evergreen',
    is_locked: false,
    unlock_at: null,
    occurred_at: '2026-12-14',
    first_published_at: '2026-12-14T15:20:00Z',
    updated_at: '2026-12-18T09:00:00Z',
    tags: ['ROS2', 'Gazebo', 'Canvas', 'A*寻路'],
    extra_meta: {
      status: '可交互试玩',
      widget: 'ros-map',
      repo: 'https://github.com/chz-0606/Ros2Demo',
      stack: ['ROS 2', 'Gazebo', 'Nav2 Map', 'TypeScript Canvas'],
    },
    content_md: `## 把仿真地图从终端搬进网页

在跟学 [Ros2Demo](https://github.com/chz-0606/Ros2Demo) 第 7 章时，小车在 Gazebo 仿真房间里扫出了一张 \`room.pgm\` + \`room.yaml\`（分辨率 \`0.05m/cell\`）。

比起只在博客里贴一张静态黑白色块截图，直接用纯前端 Canvas 解析地图参数要有趣得多：

- **严格遵循 Nav2 坐标规范**：读取 \`origin\` 原点偏移并做图像 Y 轴翻转，鼠标移到任意格子实时换算真实世界坐标 \`(x, y)\`（米）；
- **交互式 A\\* 路径规划**：点击房间里任意两块空地，实时避开墙体障碍算出路径，并且禁止对角穿墙，还能切换是否允许穿越未知灰色区域。`,
    related: [],
  },
  {
    id: 103,
    slug: 'til-oss-public-endpoint-2025',
    station_id: 'library',
    entry_type: 'til',
    title: '阿里云 2025-03-20 后新开内地 OSS 需用 CNAME 访问公网',
    summary: '新开通的内地 OSS Bucket 直接走默认公网域名调数据 API 会报 PublicEndpointForbidden，ECS 后台传图走内网域名、浏览器看图走已备案自定义域名即可。',
    cover_url: null,
    maturity: 'evergreen',
    is_locked: false,
    unlock_at: null,
    occurred_at: '2026-12-18',
    first_published_at: '2026-12-18T08:30:00Z',
    updated_at: '2026-12-18T08:30:00Z',
    tags: ['部署', '阿里云OSS', '踩坑'],
    extra_meta: {},
    content_md: `### 踩坑备忘

1. 同地域 ECS 上传或管理文件，使用内网 Endpoint（\`oss-cn-xxx-internal.aliyuncs.com\`），免流量费且不受限；
2. 前端浏览器加载摄影展示图，绑定已备案自定义域名（如 \`img.example.com\`）并配 HTTPS 证书；
3. **OSS 存储包只抵容量，不抵外网流出流量**，因此务必给相机照片生成轻量 WebP 缩略图与屏幕展示图，原图默认私密保存。`,
    related: [],
  },
  {
    id: 104,
    slug: 'til-caddy-spa-api-proxy',
    station_id: 'library',
    entry_type: 'til',
    title: 'Caddy 同时托管 React SPA 和反代 /api 别误吞 404',
    summary: '做 SPA 回退时必须把 /api/* 放在独立 handle 块里，否则后端报错或接口拼错会静默返回 index.html。',
    cover_url: null,
    maturity: 'evergreen',
    is_locked: false,
    unlock_at: null,
    occurred_at: '2026-12-17',
    first_published_at: '2026-12-17T14:00:00Z',
    updated_at: '2026-12-17T14:00:00Z',
    tags: ['Caddy', '部署', '前后端分离'],
    extra_meta: {},
    content_md: `\`\`\`caddyfile
example.com {
  handle /api/* {
    reverse_proxy backend:8000
  }
  handle {
    root * /srv/frontend
    try_files {path} /index.html
    file_server
  }
}
\`\`\`

这样 2C2G 云服务器能省掉一个前端常驻容器，HTTPS 证书还会自动续期。`,
    related: [],
  },
  {
    id: 105,
    slug: 'leave-one-next-step-before-closing-laptop',
    station_id: 'library',
    entry_type: 'note',
    title: '合上电脑前，给自己留一行足够具体的下一步',
    summary: '写「明天继续」等于没写；把明天的第一步拆小到一个具体命令或测试用例，重启上下文的成本能从二十分钟降到十秒钟。',
    cover_url: null,
    maturity: 'growing',
    is_locked: false,
    unlock_at: null,
    occurred_at: '2026-12-12',
    first_published_at: '2026-12-12T21:10:00Z',
    updated_at: '2026-12-16T10:00:00Z',
    tags: ['学习方法', '复盘'],
    extra_meta: {},
    content_md: `## 为什么总是“坐下二十分钟才进入状态”？

上次写完一个调试到一半的节点，我在便签里随手写了四个字：「明天继续」。结果第二天重新坐到电脑前，光回忆改到哪一行、哪组参数跑过，就白白耗掉了二十分钟。

## 改成“可执行的第一行动作”

现在合上电脑前，我会强迫自己只写一句**不需要再思考就能动手**的话：

> 「把输入列表换成空数组，重新跑一遍第二个边界测试，观察返回状态码。」

## 放进工具铺的每周复盘里

我也把这一问固定进了工具铺的「每周三问复盘器」里，每次复盘最后都留一个明早可以直接开工的钩子。`,
    related: [],
  },
  {
    id: 106,
    slug: 'five-extra-minutes-by-the-river',
    station_id: 'river',
    entry_type: 'essay',
    title: '下课后多绕五分钟，把一整场晚霞装进存储卡',
    summary: '走快路回宿舍只需要八分钟，但多绕河堤五分钟，刚好赶上天空从橙红掉进蓝调的那几分钟。',
    cover_url: DEMO_PHOTO_URLS.sunset,
    maturity: null,
    is_locked: false,
    unlock_at: null,
    occurred_at: '2026-12-16',
    first_published_at: '2026-12-16T18:45:00Z',
    updated_at: '2026-12-16T18:45:00Z',
    tags: ['校园日常', '黄昏', '明信片'],
    extra_meta: {
      postcard_location: '校园西河堤',
      postcard_note: '风很冷，但 50mm f/1.8 拍出来的逆光电线和晚霞刚好把这一天的疲惫清空了。',
    },
    content_md: `走食堂后面那条路回宿舍，八分钟。沿河边慢慢晃回去，十三分钟。

以前总觉得多花五分钟很奢侈，好像省下来就能多写完一个实验报告。后来才发现，快步走回宿舍，多半也是坐在椅子上刷十分钟手机。

倒是慢下来的这五分钟里，包里的相机没白背——天色从暖杏慢慢沉成紫蓝，水面亮起几道长长的反光，顺手就按出了这个月最喜欢的一张照片。`,
    related: [],
  },
  {
    id: 107,
    slug: 'letter-to-graduation-day',
    station_id: 'river',
    entry_type: 'letter',
    title: '写给大四毕业那天的自己',
    summary: '',
    cover_url: null,
    maturity: null,
    is_locked: true,
    unlock_at: '2027-06-30',
    occurred_at: '2026-12-15',
    first_published_at: '2026-12-15T22:00:00Z',
    updated_at: '2026-12-15T22:00:00Z',
    tags: ['时光信封'],
    extra_meta: {},
    content_md: '',
    related: [],
  },
  {
    id: 108,
    slug: 'letter-to-winter-2026',
    station_id: 'river',
    entry_type: 'letter',
    title: '给十二月开工第一天的自己',
    summary: '别等所有细节都完美才上线，先让这座小空间跑起来，哪怕只有几张照片和三条笔记。',
    cover_url: null,
    maturity: null,
    is_locked: false,
    unlock_at: '2026-12-10',
    occurred_at: '2026-12-10',
    first_published_at: '2026-12-10T20:00:00Z',
    updated_at: '2026-12-10T20:00:00Z',
    tags: ['时光信封'],
    extra_meta: {},
    content_md: `写下这封信的时候，网站还停留在几张草图和评审文档里。

如果你今天已经能顺手打开自己的域名，传上一组刚拍完的相机照片，记下一条排查完的踩坑笔记——那这件事就已经值回票价了。`,
    related: [],
  },
];

export const MOCK_PHOTO_ROLLS: PublicPhotoRoll[] = [
  {
    id: 1,
    slug: 'december-campus-light',
    title: '卷 #08 · 十二月的校园黄昏与蓝调',
    description: '傍晚五点半到七点，沿着西河堤与教学楼之间慢慢走完的一卷光影。',
    shot_date: '2026-12-15',
    location: '校园西河堤 / 教学楼',
    cover_thumb_url: DEMO_PHOTO_URLS.sunset,
    photo_count: 3,
  },
  {
    id: 2,
    slug: 'rainy-night-and-forest',
    title: '卷 #07 · 雨夜街灯与清晨薄雾',
    description: '两种截然不同的空气湿度：雨后的冷暖散景，以及早起撞见的树林轻雾。',
    shot_date: '2026-11-28',
    location: '老城区 / 郊野步道',
    cover_thumb_url: DEMO_PHOTO_URLS.nightRain,
    photo_count: 2,
  },
];

export const MOCK_PHOTOS: PublicPhoto[] = [
  {
    id: 1,
    roll_slug: 'december-campus-light',
    roll_title: '卷 #08 · 十二月的校园黄昏与蓝调',
    series_tag: '校园黄昏',
    thumb_url: DEMO_PHOTO_URLS.sunset,
    display_url: DEMO_PHOTO_URLS.sunset,
    width: 900,
    height: 600,
    exif_public: {
      camera: 'Sony A7C II',
      lens: 'FE 50mm F1.8',
      focal_length: '50mm',
      aperture: 'f/1.8',
      shutter: '1/500s',
      iso: '100',
      location: '校园西河堤',
    },
    dominant_color: 'warm',
    back_note: '下完软工课多绕了五分钟，太阳刚好擦过电线杆往下掉，赶紧端起 50 定连按了两张。',
    shot_at: '2026-12-15T17:42:00+08:00',
    featured_in_film: true,
  },
  {
    id: 2,
    roll_slug: 'december-campus-light',
    roll_title: '卷 #08 · 十二月的校园黄昏与蓝调',
    series_tag: '蓝调建筑',
    thumb_url: DEMO_PHOTO_URLS.blueHour,
    display_url: DEMO_PHOTO_URLS.blueHour,
    width: 600,
    height: 840,
    exif_public: {
      camera: 'Sony A7C II',
      lens: 'FE 50mm F1.8',
      focal_length: '50mm',
      aperture: 'f/2.0',
      shutter: '1/125s',
      iso: '640',
      location: '东区实验楼',
    },
    dominant_color: 'blue',
    back_note: '六点半天空彻底沉进深蓝，实验楼零星亮起几格暖黄的窗灯，竖构图刚好装进整面冷暖对比。',
    shot_at: '2026-12-15T18:28:00+08:00',
    featured_in_film: true,
  },
  {
    id: 3,
    roll_slug: 'december-campus-light',
    roll_title: '卷 #08 · 十二月的校园黄昏与蓝调',
    series_tag: '几何黑白',
    thumb_url: DEMO_PHOTO_URLS.monoStairs,
    display_url: DEMO_PHOTO_URLS.monoStairs,
    width: 600,
    height: 750,
    exif_public: {
      camera: 'Sony A7C II',
      lens: 'FE 35mm F1.8',
      focal_length: '35mm',
      aperture: 'f/4.0',
      shutter: '1/250s',
      iso: '200',
      location: '图书馆楼梯间',
    },
    dominant_color: 'mono',
    back_note: '下午三点的斜阳光把楼梯切成了非常利落的斜线，转成黑白后所有干扰信息都消失了。',
    shot_at: '2026-12-15T15:10:00+08:00',
    featured_in_film: false,
  },
  {
    id: 4,
    roll_slug: 'rainy-night-and-forest',
    roll_title: '卷 #07 · 雨夜街灯与清晨薄雾',
    series_tag: '自然与雾',
    thumb_url: DEMO_PHOTO_URLS.forestMist,
    display_url: DEMO_PHOTO_URLS.forestMist,
    width: 960,
    height: 540,
    exif_public: {
      camera: 'Sony A7C II',
      lens: 'FE 35mm F1.8',
      focal_length: '35mm',
      aperture: 'f/2.8',
      shutter: '1/320s',
      iso: '160',
      location: '郊野步道',
    },
    dominant_color: 'green',
    back_note: '难得早起的一次，雾还没散开，远处的山脊一层叠一层像水彩晕开一样。',
    shot_at: '2026-11-28T07:15:00+08:00',
    featured_in_film: true,
  },
  {
    id: 5,
    roll_slug: 'rainy-night-and-forest',
    roll_title: '卷 #07 · 雨夜街灯与清晨薄雾',
    series_tag: '夜晚扫街',
    thumb_url: DEMO_PHOTO_URLS.nightRain,
    display_url: DEMO_PHOTO_URLS.nightRain,
    width: 900,
    height: 600,
    exif_public: {
      camera: 'Sony A7C II',
      lens: 'FE 50mm F1.8',
      focal_length: '50mm',
      aperture: 'f/1.8',
      shutter: '1/80s',
      iso: '1600',
      location: '老街十字路口',
    },
    dominant_color: 'blue',
    back_note: '刚下完小雨的柏油路像一块天然反光板，把暖色车灯和青色店招拉成两道长光晕。',
    shot_at: '2026-11-28T20:40:00+08:00',
    featured_in_film: true,
  },
];

export const MOCK_RESOURCES: OwnerResource[] = [
  {
    id: 1,
    name: 'Flexoki 纸墨配色规范',
    url: 'https://stephango.com/flexoki',
    category: 'design',
    my_take: '设计个人博客与笔记界面的配色灵感库，浅色不刺眼、深色不发灰。',
    tips: '配合 Tailwind v4 的变量调轻透明度，可以调出很高级的晨光浅色质感。',
    status: 'using',
    visibility: 'public',
    is_pinned: true,
    icon_key: 'palette',
  },
  {
    id: 2,
    name: 'Motion (motion.dev)',
    url: 'https://motion.dev/',
    category: 'dev',
    my_take: 'React 动效主力，用异步 LazyMotion 控体积的同时做出接近原生 App 的弹簧反馈。',
    tips: '务必搭配 useReducedMotion 遵守系统减弱动画设置。',
    status: 'using',
    visibility: 'public',
    is_pinned: true,
    icon_key: 'sparkles',
  },
  {
    id: 3,
    name: 'GitHub',
    url: 'https://github.com/chz-0606',
    category: 'dev',
    my_take: '个人项目托管与日常开源探索基地。',
    tips: '',
    status: 'using',
    visibility: 'public',
    is_pinned: true,
    icon_key: 'code',
  },
  {
    id: 4,
    name: '霞鹜文楷 (LXGW WenKai)',
    url: 'https://github.com/lxgw/LxgwWenKai',
    category: 'design',
    my_take: '开源免费可商用的温润中文字体，放随笔和照片背面特别有温度。',
    tips: '完整包太大，上云前务必做常用字子集化转成 woff2。',
    status: 'using',
    visibility: 'public',
    is_pinned: true,
    icon_key: 'book',
  },
  {
    id: 5,
    name: 'Digital Gardening 指南',
    url: 'https://maggieappleton.com/garden-history',
    category: 'reading',
    my_take: '彻底治好了“文章没写完美就不敢发布”的拖延症。',
    tips: '把笔记分成刚记下 / 整理中 / 已验证三个阶段，空间才能真正活起来。',
    status: 'using',
    visibility: 'public',
    is_pinned: false,
    icon_key: 'book',
  },
  {
    id: 6,
    name: '云服务器控制台（私人书签）',
    url: 'https://ecs.console.aliyun.com/',
    category: 'life',
    my_take: '仅站主登录后显示的私人快捷入口，方便一键直达服务器管理。',
    tips: '切到「仅自己可见」后，访客完全看不到这条快捷磁贴。',
    status: 'using',
    visibility: 'private',
    is_pinned: true,
    icon_key: 'server',
  },
];

export const MOCK_SHELF: OwnerShelfItem[] = [
  {
    id: 1,
    title: '星际穿越 (Interstellar)',
    category: 'movie',
    creator: '克里斯托弗·诺兰',
    status: 'favorite',
    rating: 5,
    comment: '每次重看配乐响起还是会起鸡皮疙瘩，关于时间与牵挂最浪漫的科幻表达。',
    cover_url: '',
    cover_media_id: null,
    accent_color: 'sky',
    visibility: 'public',
    occurred_at: '2026-12-10',
  },
  {
    id: 2,
    title: '葬送的芙莉莲',
    category: 'anime',
    creator: 'Madhouse',
    status: 'favorite',
    rating: 5,
    comment: '节奏极度克制温柔，把“回望旅途”讲得像一首长诗，非常适合周末静静看两集。',
    cover_url: '',
    cover_media_id: null,
    accent_color: 'mint',
    visibility: 'public',
    occurred_at: '2026-12-04',
  },
  {
    id: 3,
    title: '塞尔达传说：旷野之息',
    category: 'game',
    creator: 'Nintendo',
    status: 'done',
    rating: 5,
    comment: '最自由的“绕路感”教科书——永远会被山坡后面突然出现的风景勾走脚步。',
    cover_url: '',
    cover_media_id: null,
    accent_color: 'peach',
    visibility: 'public',
    occurred_at: '2026-11-22',
  },
  {
    id: 4,
    title: '设计心理学',
    category: 'book',
    creator: '唐·诺曼',
    status: 'doing',
    rating: 4,
    comment: '读完会忍不住观察身边每一扇门、每一个按钮为什么顺手或别扭。',
    cover_url: '',
    cover_media_id: null,
    accent_color: 'violet',
    visibility: 'public',
    occurred_at: '2026-12-16',
  },
  {
    id: 5,
    title: '白日梦想家 (The Secret Life of Walter Mitty)',
    category: 'movie',
    creator: '本·斯蒂勒',
    status: 'favorite',
    rating: 5,
    comment: '滑板冲下冰岛公路那段百看不厌，让人立刻想背上包出发看世界。',
    cover_url: '',
    cover_media_id: null,
    accent_color: 'rose',
    visibility: 'public',
    occurred_at: '2026-11-11',
  },
];

export const MOCK_DROPS: DropItem[] = [
  {
    id: 1,
    kind: 'text',
    title: '本地联调备忘命令',
    content_text: 'uvicorn app.main:app --reload --host 127.0.0.1 --port 8000',
    file_name: '',
    mime_type: 'text/plain',
    size_bytes: 58,
    pickup_code: 'K8M2',
    expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
    burn_after_read: false,
    download_count: 0,
    created_at: new Date().toISOString(),
    download_url: null,
  },
];

export const MOCK_HOME: PublicHomeResponse = {
  now: MOCK_PROFILE.now,
  stations: [
    {
      station_id: 'start',
      public_count: 1,
      recently_active: false,
      latest_published_at: '2026-12-10T10:00:00Z',
      featured: {
        kind: 'entry',
        slug: 'start',
        title: 'Kardy 的立体名片与装备清单',
        summary: MOCK_PROFILE.tagline,
        occurred_at: '2026-12-18',
        badge: '关于我 · /now',
        cover_url: null,
      },
    },
    {
      station_id: 'river',
      public_count: 3,
      recently_active: true,
      latest_published_at: '2026-12-16T18:45:00Z',
      featured: {
        kind: 'entry',
        slug: 'five-extra-minutes-by-the-river',
        title: '下课后多绕五分钟，把一整场晚霞装进存储卡',
        summary: '走快路回宿舍八分钟，多绕河堤五分钟，刚好赶上天空掉进蓝调的那一刻。',
        occurred_at: '2026-12-16',
        badge: '随笔 · 明信片',
        cover_url: DEMO_PHOTO_URLS.sunset,
      },
    },
    {
      station_id: 'library',
      public_count: 3,
      recently_active: true,
      latest_published_at: '2026-12-18T08:30:00Z',
      featured: {
        kind: 'entry',
        slug: 'til-oss-public-endpoint-2025',
        title: '阿里云 2025-03-20 后新开内地 OSS 需用 CNAME 访问公网',
        summary: '同地域 ECS 走内网上传，公网看图走已备案自定义域名，并把原图与展示图分离控流量。',
        occurred_at: '2026-12-18',
        badge: 'TIL · 🌲 已验证',
        cover_url: null,
      },
    },
    {
      station_id: 'clock',
      public_count: 9,
      recently_active: true,
      latest_published_at: '2026-12-18T10:00:00Z',
      featured: {
        kind: 'entry',
        slug: 'timeline',
        title: '十二月城市时间轴与精选胶片',
        summary: '年度更新脉搏、同日多条公开记录聚合，以及 4 帧精选光影与文字胶片。',
        occurred_at: '2026-12-18',
        badge: '钟楼 · 时间轴',
        cover_url: DEMO_PHOTO_URLS.blueHour,
      },
    },
    {
      station_id: 'darkroom',
      public_count: 5,
      recently_active: true,
      latest_published_at: '2026-12-15T19:00:00Z',
      featured: {
        kind: 'photo_roll',
        slug: 'december-campus-light',
        title: '卷 #08 · 十二月的校园黄昏与蓝调',
        summary: '50mm f/1.8 与 35mm 定焦记录的傍晚光影，保留原始画幅，支持暗色灯箱与翻看背面。',
        occurred_at: '2026-12-15',
        badge: '暗房 · 3 张',
        cover_url: DEMO_PHOTO_URLS.sunset,
      },
    },
    {
      station_id: 'tools',
      public_count: 12,
      recently_active: false,
      latest_published_at: '2026-12-11T10:00:00Z',
      featured: {
        kind: 'entry',
        slug: 'tools',
        title: '6 个纯前端微工具 + 精选共享资源库',
        summary: '包含每周三问复盘、JSON/YAML、进制位运算、四元数换算与 EXIF 极简相框生成器。',
        occurred_at: '2026-12-14',
        badge: '工具铺 · 即开即用',
        cover_url: null,
      },
    },
    {
      station_id: 'studio',
      public_count: 2,
      recently_active: true,
      latest_published_at: '2026-12-18T10:00:00Z',
      featured: {
        kind: 'entry',
        slug: 'ros2-gazebo-room-grid',
        title: '小车眼里的房间 · Ros2Demo 交互建图展板',
        summary: '零后端 Canvas 解析 Gazebo 仿真地图，悬停换算真实米制坐标，点击两点演示 A* 寻路。',
        occurred_at: '2026-12-14',
        badge: '工作室 · 可交互',
        cover_url: null,
      },
    },
  ],
};

function buildMockHeatmap(): { date: string; count: number }[] {
  const days: { date: string; count: number }[] = [];
  const end = new Date('2026-12-18T00:00:00Z');
  for (let i = 168; i >= 0; i -= 1) {
    const d = new Date(end.getTime() - i * 86400_000);
    const iso = d.toISOString().slice(0, 10);
    const seed = (d.getUTCDate() * 7 + (d.getUTCMonth() + 1) * 13) % 11;
    let count = 0;
    if (iso === '2026-12-18') count = 3;
    else if (iso === '2026-12-15' || iso === '2026-12-16') count = 2;
    else if (seed === 0 || seed === 4) count = 1;
    else if (seed === 8) count = 2;
    else if (seed === 10) count = 3;
    days.push({ date: iso, count });
  }
  return days;
}

export const MOCK_TIMELINE: PublicTimelineResponse = {
  heatmap: buildMockHeatmap(),
  month_days: {
    '2026-12-10': [
      { kind: 'entry', title: '给十二月开工第一天的自己', summary: '已拆封的时光信封', route: '/river/letter-to-winter-2026', badge: '随笔' },
    ],
    '2026-12-12': [
      { kind: 'entry', title: '合上电脑前，留一行足够具体的下一步', summary: '学习与复盘笔记', route: '/library/leave-one-next-step-before-closing-laptop', badge: '笔记' },
    ],
    '2026-12-15': [
      { kind: 'photo', title: '卷 #08 · 十二月的校园黄昏与蓝调（3 张）', summary: '50mm f/1.8 校园西河堤与实验楼', route: '/darkroom', badge: '摄影', icon_key: 'camera', color_key: 'amber' },
    ],
    '2026-12-16': [
      { kind: 'entry', title: '下课后多绕五分钟，把一整场晚霞装进存储卡', summary: '日常随笔与明信片', route: '/river/five-extra-minutes-by-the-river', badge: '随笔' },
    ],
    '2026-12-17': [
      { kind: 'entry', title: 'Caddy 同时托管 React SPA 和反代 /api 别误吞 404', summary: 'TIL 运维小记', route: '/library/til-caddy-spa-api-proxy', badge: 'TIL' },
    ],
    '2026-12-18': [
      { kind: 'entry', title: '阿里云 2025-03-20 后新开内地 OSS 需用 CNAME', summary: 'TIL 云存储避坑', route: '/library/til-oss-public-endpoint-2025', badge: 'TIL' },
      { kind: 'entry', title: '从零搭一座能用很多年的个人网站', summary: '前后端分离正式动工', route: '/studio/building-kardy-personal-atlas', badge: '项目' },
      { kind: 'milestone', title: '个人网站晨光交互版在本地跑通', summary: '晨光流光渐变 × 交互式 Bento 空间与全量运维后台上线', route: '/', badge: '里程碑', icon_key: 'flag', color_key: 'mint' },
    ],
  },
  upcoming: [],
  on_this_day: [],
  filmstrip: [
    {
      id: 'f1',
      kind: 'photo',
      date: '2026-12-15',
      station_id: 'darkroom',
      title: '西河堤的五分钟晚霞',
      caption: '走慢一点，刚好把太阳掉进蓝调前最后两分钟留在 50mm 镜头里。',
      image_url: DEMO_PHOTO_URLS.sunset,
      route: '/darkroom',
      exif_short: '50mm · f/1.8 · 1/500s · ISO 100',
    },
    {
      id: 'f2',
      kind: 'photo',
      date: '2026-12-15',
      station_id: 'darkroom',
      title: '实验楼的蓝调时刻',
      caption: '傍晚六点半，冷蓝夜空下亮起零星暖黄窗灯。',
      image_url: DEMO_PHOTO_URLS.blueHour,
      route: '/darkroom',
      exif_short: '50mm · f/2.0 · 1/125s · ISO 640',
    },
    {
      id: 'f3',
      kind: 'entry',
      date: '2026-12-18',
      station_id: 'library',
      title: '无图也能体面的 TIL 票根帧',
      caption: '阿里云 2025-03-20 后新开内地 OSS 需配已备案自定义域名 CNAME，同地域 ECS 走内网。',
      image_url: null,
      route: '/library/til-oss-public-endpoint-2025',
    },
    {
      id: 'f4',
      kind: 'photo',
      date: '2026-11-28',
      station_id: 'darkroom',
      title: '雨夜老街的冷暖反光',
      caption: '柏油路变成镜子，把橙黄车灯和青蓝招牌拉长成光斑。',
      image_url: DEMO_PHOTO_URLS.nightRain,
      route: '/darkroom',
      exif_short: '50mm · f/1.8 · 1/80s · ISO 1600',
    },
  ],
};

export const MOCK_OWNER_ENTRIES: OwnerEntry[] = [
  ...MOCK_ENTRIES.map((e) => ({
    ...e,
    visibility: 'public' as const,
    publish_status: 'published' as const,
    draft_content_md: null,
    version: 1,
    featured_in_film: e.id === 103 || e.id === 106,
    is_pinned: e.id === 102,
  })),
  {
    id: 201,
    slug: 'vault-ros2-cheat-sheet',
    station_id: 'library',
    entry_type: 'vault',
    title: '【私密储物间】ROS 2 与 Ubuntu 高频排错命令备忘',
    summary: '仅站主登录可见：colcon build 常用参数、网卡与 Gazebo 环境变量速查。',
    cover_url: null,
    maturity: 'seed',
    is_locked: false,
    unlock_at: null,
    occurred_at: '2026-12-18',
    first_published_at: null,
    updated_at: '2026-12-18T11:00:00Z',
    tags: ['私密备忘', 'ROS2'],
    extra_meta: {},
    content_md: `\`\`\`bash\ncolcon build --symlink-install --packages-select fishbot_navigation2\nsource install/setup.bash\n\`\`\``,
    related: [],
    visibility: 'private',
    publish_status: 'draft',
    draft_content_md: null,
    version: 1,
    featured_in_film: false,
    is_pinned: false,
  },
];

export const MOCK_OWNER_CALENDAR: OwnerCalendarItem[] = [
  {
    id: 1,
    title: '完成个人空间 v2 互动日历与三大多元模块联调',
    kind: 'project',
    plan_date: '2026-12-19',
    due_date: '2026-12-21',
    is_done: false,
    completed_at: null,
    visibility: 'public',
    public_title: '个人空间 v2 升级冲刺',
    public_summary: '点格标注日历、云中转站与多元私藏架联调上线',
    source_entry_id: 101,
    output_entry_id: null,
    note: '记得检查 EXIF GPS 剥离、孤立媒体 404 回归测试和乐观锁 409 提示',
    color_key: 'mint',
    icon_key: 'flag',
    repeat_rule: 'none',
    is_pinned: true,
    public_countdown: false,
  },
  {
    id: 2,
    title: '整理十二月想看的电影和番剧加入私藏架',
    kind: 'life',
    plan_date: '2026-12-19',
    due_date: null,
    is_done: false,
    completed_at: null,
    visibility: 'private',
    public_title: '',
    public_summary: '',
    source_entry_id: null,
    output_entry_id: null,
    note: '趁周末补完两部老电影',
    color_key: 'sky',
    icon_key: 'coffee',
    repeat_rule: 'none',
    is_pinned: false,
    public_countdown: false,
  },
  {
    id: 3,
    title: '2027 新年倒计时',
    kind: 'anniversary',
    plan_date: '2027-01-01',
    due_date: null,
    is_done: false,
    completed_at: null,
    visibility: 'public',
    public_title: '2027 新年快乐',
    public_summary: '新的一年，继续把日子过得更自由、更有趣',
    source_entry_id: null,
    output_entry_id: null,
    note: '年度纪念节点',
    color_key: 'amber',
    icon_key: 'sparkles',
    repeat_rule: 'yearly',
    is_pinned: true,
    public_countdown: true,
  },
  {
    id: 4,
    title: '个人网站正式建站纪念日',
    kind: 'anniversary',
    plan_date: '2026-12-18',
    due_date: null,
    is_done: true,
    completed_at: '2026-12-18T15:00:00Z',
    visibility: 'public',
    public_title: '个人空间建站纪念日',
    public_summary: '第一版晨光流光 Bento 空间归档入库 GitHub',
    source_entry_id: 101,
    output_entry_id: null,
    note: '以后每年 12 月 18 日自动在日历上亮起',
    color_key: 'rose',
    icon_key: 'star',
    repeat_rule: 'yearly',
    is_pinned: false,
    public_countdown: true,
  },
];
