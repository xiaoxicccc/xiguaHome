# 音乐坞的 Folia 渲染器

上游为 [chthollyphile/folia-major 0.8.6](https://github.com/chthollyphile/folia-major/tree/dee99ca420944f16d0f54c6a318ccfe04f7654ce)，提交 `dee99ca420944f16d0f54c6a318ccfe04f7654ce`。许可见 [GNU AGPL v3](upstream/LICENSE)，调谐的字体和素材授权保留在 [licenses/tune](upstream/public/licenses/tune/)。

`upstream/` 中的 1,440 个文件保留上游路径和原始字节，包括完整的 `src/components/visualizer/` 目录、依赖模块、样式、字体和占位封面。没有引入桌面应用的登录、音源或播放器作为运行入口。原件之外的接入文件由本项目添加。

- `bridge.tsx` 直接挂载上游的 VisualizerRenderer。样式、默认参数、背景、着色器、过渡及延迟加载都由 Folia 管理。独立页面避免站点 CSS 和 Folia 的 Tailwind 互相干扰。
- `lines.ts` 使用原版估时、分词、间奏与渲染提示，保留增强 LRC 给出的词时间。音乐坞提供歌曲和播放时钟。静音演示使用本站原创文字、Folia 的预览封面和预览频谱。
- `audio.ts` 在浏览器和音源允许时经 captureStream 读取播放器频谱，频段计算和空闲分支取自 Folia 的 usePlaybackVisualizerBridge.ts。无法捕获时走原版空闲分支，不接管音频输出。
- `contract.ts` 与站点的 FoliaFrame.tsx 负责同源通信。音乐坞保留风格选择、曲目、进度与音量操作。这里没有移植 Folia 的完整设置面板、桌面服务、插件和用户预设。
- `source.mjs` 对上游文件名和内容做完整性校验。基准逐一对照固定提交的 Git 对象核验。重新引入上游版本时应重新检查其文件树、依赖和许可。

使用 Node 24 在仓库或解压后的根目录执行 `npm ci`、`npm run check:folia`、`npm run build:folia`。渲染页面和本模块源码包生成在 `public/folia-stage/`。在完整站点执行 `npm run dev` 和 `npm run build` 会自动完成这一步。修改接入层后需要重新构建并重启开发服务。不要直接修改生成文件。
