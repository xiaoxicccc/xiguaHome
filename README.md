# 西瓜的家

「西瓜的家」是一个面向《英雄联盟》玩家的个人工具站：包含海克斯大乱斗数据查询、多音源在线音乐坞与个人主页等功能。前端基于 React 19 + Vite，后端是一个无框架的 Node.js HTTP 服务（`server.mjs`），负责聚合上游接口与静态资源托管。

## 技术栈

- **前端**：React 19、React Router 7、TypeScript 5、Vite 6
- **UI 与动效**：animal-island-ui、GSAP、lucide 风格内联 SVG 图标
- **可视化渲染**：PixiJS 8（WebGL 粒子、光场、Bloom 滤镜）
- **后端**：Node.js ≥ 20，原生 `http` 服务与 AES / RSA 加解密
- **样式**：原生 CSS（按模块拆分在 `src/styles/`），无额外 CSS 框架

## 运行环境与配置

### 1. 环境要求

- Node.js ≥ 20（建议 20 LTS 或更高）
- npm（仓库已包含 `package-lock.json`）

### 2. 安装依赖

```bash
npm ci
# 或 npm install
```

### 3. 环境变量

项目无需额外密钥即可在本地运行，仅支持通过环境变量调整后端监听端口：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8000` | 后端服务监听端口 |

### 4. 启动开发环境

需要同时启动后端与前端：

```bash
# 终端 1：启动后端（默认 http://127.0.0.1:8000）
node server.mjs

# 终端 2：启动前端开发服务器（默认 http://127.0.0.1:5173）
npm run dev
```

Vite 已将 `/api` 代理到 `http://127.0.0.1:8000`。

### 5. 构建与部署

```bash
npm run build
```

构建产物输出到 `dist/public`，由 `server.mjs` 同源托管。仓库提供了 `build.sh`：安装依赖、构建前端，并将 `server.mjs`、`zstd.mjs`、`package.json`、`run.sh` 与构建产物一起复制到 `dist/`，用于函数式计算平台部署。

```bash
./build.sh
# 部署后启动
node server.mjs
```

## 功能模块划分

### 1. 海克斯大乱斗数据（`/arenas`）

通过 `src/pages/ArenaPage.tsx` 的顶部 Tabs 聚合六个子功能，旧路径会重定向到对应 tab：

| Tab | 路由参数 | 页面组件 | 说明 |
| --- | --- | --- | --- |
| 查分 | `?tab=search` | `HomePage` | 按玩家昵称 / 区服查询隐藏分、近期对局与评分变化 |
| 英雄排行 | `?tab=champions` | `ChampionsPage` | 英雄强度、胜率与登场率排行，可进入英雄详情 |
| 海克斯排行 | `?tab=augments` | `RankPage(type="augments")` | 强化符文选取率与胜率排行 |
| 海克斯概率 | `?tab=rarity` | `AugmentRarityPage` | 强化符文品质 / 概率统计 |
| 趣味榜单 | `?tab=fun` | `FunStatsPage` | 娱乐向数据榜单 |
| 装备排行 | `?tab=items` | `RankPage(type="items")` | 装备选取率与表现排行 |

英雄详情页 `/champion/:id` 按需懒加载，内部再拆分为统计、技能加点、强化符文、装备、阵容搭配、打法思路等面板（`src/components/champion/panels/`）。

服务端对应接口：`/api/player`、`/api/rankings/:type`、`/api/champion-roster`、`/api/champion-detail`、`/api/augment-rarity`、`/api/fun-stats`、`/api/health`。

### 2. 音乐坞（`/music`）

音乐模块分为页面、播放器、本地曲库与数据服务几层：

- **搜索与播放页**：`src/pages/MusicPage.tsx`，左侧歌单栏（我的最爱 / 播放列表 / 自建歌单），右侧搜索结果或当前歌单详情；未搜索时展示选中歌单的歌曲列表。
- **底部播放器**：`src/components/music/MusicPlayer.tsx`，单行网易云风格布局：
  - 左侧封面、歌名歌手与收藏；
  - 中间播放模式（列表顺序 / 随机 / 单曲循环）、上一首、播放暂停、下一首、播放列表图标；
  - 顶部细进度条、右侧时间、音量与沉浸歌词入口；
  - 进入页面时恢复上一次播放歌曲并保持暂停，音量同样本地缓存。
- **播放列表面板**：`src/components/music/MusicPlaylistDock.tsx`，展示我的最爱与播放列表，支持新建歌单、收藏、勾选歌曲添加到不同歌单、移除歌单歌曲。
- **曲库数据**：`src/hooks/useMusicLibrary.ts`，收藏与歌单状态统一管理并持久化到 `localStorage`（键 `haidou_music_library_v1`）。
- **多音源聚合**：`server.mjs` 的 `/api/music/search`、`/api/music/stream`、`/api/music/lyrics`，支持 QQ 音乐、网易云音乐、酷我音乐三个公开来源，播放时自动匹配可用音源与歌词；仅提供在线试听，不提供下载。
- **沉浸歌词舞台** 由 `src/components/lyrics-stage/LyricsStage.tsx` 管理播放进度、风格选择和播放列表。右上角可切换 20 种风格。普通 LRC 按句估算逐词时间，增强型 LRC 优先使用行内时间标签。没有选歌时可从底栏进入静音预览，也可以直接打开 [预览页](http://127.0.0.1:5173/#/music/preview)。预览使用原创文字和本地时钟，不加载音频。
- 20 种风格、背景和切换动效通过 Folia 原版 `VisualizerRenderer` 加载。运行 `npm run dev` 和 `npm run build` 会自动构建独立的渲染页面。来源与接入细节见 [Folia 说明](vendor/folia/README.md)。使用 Node 24 执行 `node --test tests/lyrics-stage.test.mjs` 可校验上游文件、入口列表和时间轴。

### 3. 主页 / 个人中心（`/`）

- 默认使用 [Animal Island UI 主题](http://127.0.0.1:5173/?theme=island#/)，右上角可切换到 [夜景主题](http://127.0.0.1:5173/?theme=night#/)。主题参数位于路由散列之前。
- 首页滚轮控制缩放、轨迹和快捷入口展开。动态效果开关使用 `sessionStorage` 保存，首次打开时跟随系统的减少动态效果设置。
- `/api/weather`、`/api/hitokoto` 提供天气与一言数据，最近查询记录在大乱斗的查分页面查看。

### 4. 公共层

- **应用外壳**：`src/components/AppShell.tsx`，负责页面背景、站点布局与共享导航。
- **接口封装**：`src/api/`（`client.ts`、`types.ts`），统一请求与类型定义。
- **业务工具**：`src/lib/`（歌词解析、音乐源元信息、舞台主题配置、格式化、常量等）。
- **样式体系**：`src/styles/`，`theme.css` 为全局主题变量与通用组件样式，其余按 `music`、`music-playlist`、`lyrics-stage`、`volume-popover`、`arena` 等功能拆分。
- **歌词渲染器** 使用 `vendor/folia/upstream/` 的原版代码，由 `vendor/folia/bridge.tsx` 接收播放器数据，样式与主站隔离。

## 前端本地缓存说明

| `localStorage` 键 | 用途 |
| --- | --- |
| `haidou_music_library_v1` | 音乐库：我的最爱与全部播放列表 |
| `haidou_music_volume` | 播放器音量 |
| `xigua:lyrics-style` | 歌曲播放时选定的歌词风格，静音预览单独切换 |
| `haidou_music_last_track` | 上一次播放的歌曲（下次进入恢复为暂停状态） |
| `haidou:profile:weather:v4` | 主页天气缓存 |
| 常量文件中的最近查询记录键 | 最近查询的玩家列表 |

## 目录结构

```text
.
├── public/                    # 静态资源与海斗本地数据
├── vendor/folia/             # Folia 原始渲染代码与播放器接口
├── src/
│   ├── animations/            # GSAP 动效配置
│   ├── api/                   # 后端接口封装与类型
│   ├── components/
│   │   ├── champion/          # 英雄详情与各面板
│   │   ├── home/              # 查分首页组件
│   │   ├── lyrics-stage/      # 沉浸歌词舞台与播放器控制
│   │   ├── music/             # 音乐页与播放器组件
│   │   └── ...
│   ├── hooks/                 # 曲库、最近查询等 hooks
│   ├── lib/                   # 工具函数与配置
│   ├── pages/                 # 路由页面
│   ├── router/                # 路由辅助
│   ├── styles/                # 分模块 CSS
│   └── ...
├── server.mjs                 # Node.js BFF 与静态托管服务
├── zstd.mjs                   # 上游压缩响应解压
├── build.sh / run.sh          # 构建与启动脚本
├── vite.config.ts
└── package.json
```

## 分支约定

- `dev`：默认开发分支，日常改动提交并推送到这里。
- `master`：稳定分支，开启分支保护，仅仓库管理员可直接提交，其余改动需通过 PR 并至少 1 个批准后合并。

## 第三方声明

- 沉浸歌词使用 [chthollyphile/folia-major](https://github.com/chthollyphile/folia-major/tree/dee99ca420944f16d0f54c6a318ccfe04f7654ce) 的原版渲染器。见 [AGPL-3.0 许可](vendor/folia/upstream/LICENSE) 和 [来源说明](vendor/folia/README.md)。风格选择器底部提供本模块源码包。
- 音乐搜索与播放依赖第三方公开接口，仅用于个人学习与在线试听，不提供下载功能。
