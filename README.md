# 西瓜的家

「西瓜的家」是一个面向《英雄联盟》玩家的个人工具站：包含海克斯大乱斗数据查询、多音源在线音乐坞、奇瑞车辆远程查看与个人主页等功能。前端基于 React 19 + Vite，后端是一个无框架的 Node.js HTTP 服务（`server.mjs`），负责聚合上游接口、处理登录会话与静态资源托管。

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

### 3. 前端配置（`.env.production`）

前端通过 Vite 环境变量读取高德地图配置，用于登录页滑块验证：

```dotenv
VITE_AMAP_KEY=你的高德地图 Web 端 Key
VITE_AMAP_SECURITY_CODE=你的高德安全密钥
```

`.env.production` 中的 `VITE_` 变量会被打包进前端产物，请使用仅限前端 Web 端使用的 Key，并配置域名白名单。

### 4. 服务端密钥（`.env.local`）

车辆相关接口需要奇瑞 App 的协议密钥。**不要提交真实密钥到仓库**，请在本机创建 `.env.local`（已在 `.gitignore` 中忽略），`server.mjs` 启动时会自动加载：

```dotenv
CHERY_NTSP_SECRET=
CHERY_DTSP_SECRET=
CHERY_STSP_SECRET=
# 可选：登录会话签名密钥，不填会基于上面的密钥派生
SESSION_SECRET=
```

其他可用环境变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8000` | 后端服务监听端口 |
| `SESSION_SECRET` | 自动派生 | 登录 Cookie 会话签名密钥 |

### 5. 启动开发环境

需要同时启动后端与前端：

```bash
# 终端 1：启动后端（默认 http://127.0.0.1:8000）
node server.mjs

# 终端 2：启动前端开发服务器（默认 http://127.0.0.1:5173）
npm run dev
```

Vite 已将 `/api` 代理到 `http://127.0.0.1:8000`。

### 6. 构建与部署

```bash
npm run build
```

构建产物输出到 `dist/public`，由 `server.mjs` 同源托管。仓库提供了 `build.sh`：安装依赖、构建前端，并将 `server.mjs`、`zstd.mjs`、`package.json`、`run.sh` 与构建产物一起复制到 `dist/`，用于函数式计算平台部署。

```bash
./build.sh
# 部署后启动
node server.mjs
```

重新部署后端时需在运行环境中配置好 `.env.local` 中的三项 `CHERY_*_SECRET` 密钥。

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
- **沉浸歌词舞台**：`src/components/lyrics-stage/LyricsStage.tsx`，全屏歌词可视化舞台，含底部灵动岛控制、风格切换器与舞台内播放列表面板；主题包括手写 Canvas 主题与移植自 Folia 的花火（hanabi）、绘光（lumiere）、雾笺（nebbia）等 Pixi 渲染主题，其中 Folia 移植代码位于 `src/folia/`（遵循原仓库 AGPL-3.0 许可）。

### 3. 登录与车辆（`/login` 及主页车辆面板）

- **登录认证**：`src/pages/LoginPage.tsx`、`src/auth/AuthContext.tsx`，支持手机验证码登录、高德滑块验证（`src/components/login/AmapPanel.tsx`）与短信冷却；会话保存在服务端内存与加密的 HttpOnly Cookie 中。
- **车辆接口**：`src/components/login/GaragePanel.tsx` 与 `/api/auth/*`、`/api/vehicles*` 接口，负责车辆列表、车况、权限与远程控制结果的转发。
- 服务端对应接口：`/api/auth/sms/send`、`/api/auth/sms/login`、`/api/auth/me`、`/api/auth/logout`、`/api/vehicles`、`/api/vehicles/:id/:action`。

### 4. 主页 / 个人中心（`/`）

- `src/pages/ProfilePage.tsx`：主页展示天气、搜索最近查询的玩家、战绩卡片与车辆相关内容；`/api/weather`、`/api/hitokoto` 提供天气与一言数据。
- 最近查询玩家缓存于 `src/hooks/useRecentPlayers.ts`。

### 5. 公共层

- **应用外壳**：`src/components/AppShell.tsx`，负责页面背景、站点布局与左上角固定返回按钮。
- **接口封装**：`src/api/`（`client.ts`、`auth.ts`、`types.ts`），统一请求与类型定义。
- **业务工具**：`src/lib/`（歌词解析、音乐源元信息、舞台主题配置、格式化、常量等）。
- **样式体系**：`src/styles/`，`theme.css` 为全局主题变量与通用组件样式，其余按 `music`、`music-playlist`、`lyrics-stage`、`volume-popover`、`arena` 等功能拆分。
- **开源可视化工具**：`src/folia/`，从 Folia 项目抽取的 Pixi 渲染基础设施、字体栈、歌词分段与着色工具。

## 前端本地缓存说明

| `localStorage` 键 | 用途 |
| --- | --- |
| `haidou_music_library_v1` | 音乐库：我的最爱与全部播放列表 |
| `haidou_music_volume` | 播放器音量 |
| `haidou_music_last_track` | 上一次播放的歌曲（下次进入恢复为暂停状态） |
| `haidou:profile:weather:v4` | 主页天气缓存 |
| 常量文件中的最近查询记录键 | 最近查询的玩家列表 |

认证登录态保存在 HttpOnly Cookie（`hd_auth` / `hd_session`），不写入 `localStorage`。

## 目录结构

```text
.
├── public/                    # 静态资源与海斗本地数据
├── src/
│   ├── animations/            # GSAP 动效配置
│   ├── api/                   # 后端接口封装与类型
│   ├── auth/                  # 登录认证上下文
│   ├── components/
│   │   ├── champion/          # 英雄详情与各面板
│   │   ├── home/              # 查分首页组件
│   │   ├── login/             # 高德滑块、车辆面板
│   │   ├── lyrics-stage/      # 沉浸歌词舞台与各可视化主题
│   │   ├── music/             # 音乐页与播放器组件
│   │   └── ...
│   ├── folia/                 # Folia 可视化基础设施移植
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

- 沉浸歌词舞台中花火 / 绘光等渲染器部分代码抽取自 [chthollyphile/folia-major](https://github.com/chthollyphile/folia-major)（AGPL-3.0），相应文件保留在 `src/folia/` 与 `src/components/lyrics-stage/` 中，使用时请遵循原仓库许可。
- 音乐搜索与播放依赖第三方公开接口，仅用于个人学习与在线试听，不提供下载功能。
