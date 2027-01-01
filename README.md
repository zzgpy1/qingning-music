# 青柠音乐

一个自己用的多平台音乐检索与播放器，桌面端（Tauri + WebView2）和安卓端（Capacitor）来自同一份前端代码。

搜索和榜单聚合了网易云、QQ 音乐、酷狗、酷我、咪咕的公开接口，点开就能听；播放走聚合解析服务拿直链，支持 320k 和无损。

## 功能

- **五平台聚合搜索**：一次输入同时查五个平台，结果按平台分组，可单独展开、单独「播放全部」
- **榜单**：网易云 66 张、酷狗 26 张、QQ 25 张榜单，彩色卡片网格展示，支持星标收藏榜单、一键刷新
- **播放**：进度拖动、上/下一首、顺序 / 单曲 / 随机、音量与静音、播放队列抽屉（可删单曲、可清空）
- **歌词**：跟唱滚动、当前行高亮、点歌词跳转时间轴（网易云自动补齐歌词与封面）
- **睡眠定时**：15 / 30 / 45 / 60 / 90 分钟，或「播完这首暂停」
- **主题**：青柠绿、午夜蓝、暖橙、樱粉、紫罗兰五套，即时生效并记住
- **本地数据**：收藏、最近播放、搜索记录、上次播放位置全部存在本机
- **快捷键**：空格播放暂停、← → 快退快进 5 秒、Shift + ← → 上下一首、↑ ↓ 调音量、M 静音、L 歌词页、Q 队列

## 技术栈

| 部分 | 选型 |
| --- | --- |
| 前端 | Vue 3 + Vite + Pinia + Tailwind CSS |
| 桌面壳 | Tauri 2（系统自带 WebView2，安装包只有几 MB） |
| 安卓壳 | Capacitor 5 |
| Web 部署 | Node 静态服务 + 受限域名代理（Docker） |

## 本地开发

```bash
npm install
npm run dev          # http://localhost:4174
npm run build        # 产出 dist/
npx tauri dev        # 桌面端调试
```

> 浏览器里直接跑时会有跨域限制，开发时用带 `--disable-web-security` 的浏览器，或直接跑 `npx tauri dev`。

## 打包

推 `v*` 标签后 GitHub Actions 自动完成三件事：

1. `release-full.yml`：构建前端 → 打 Windows NSIS 安装包 → 打签名 APK → 发到 Release
2. `docker-publish.yml`：构建多架构镜像推到 Docker Hub

手动触发也可以（Actions → Run workflow → 填 tag）。

需要的 Secrets：

| 名称 | 说明 |
| --- | --- |
| `KEYSTORE_BASE64` | 安卓签名库的 base64 |
| `KEYSTORE_PASSWORD` / `KEY_PASSWORD` / `KEY_ALIAS` | 签名库口令与别名 |
| `DOCKER_USERNAME` / `DOCKER_PASSWORD` | Docker Hub 账号与访问令牌 |

## Docker 部署

```bash
docker run -d --name qingning-music -p 8080:80 zzgpy/qingning-music:latest
```

镜像里带一个 `/api/fetch?url=` 白名单代理，只放行音乐相关域名，用来解决浏览器端的跨域问题。

## 飞牛 NAS 应用（fpk）

同样这套前端也打成了飞牛 fnOS 的 fpk 应用，装完从应用中心点开就是网页版，手机电脑都能用，不占端口以外的东西。

- 固定端口 **18761**，包体约 360 KB，双架构（arm / x86）
- 不自带运行时，用飞牛系统自带的 python3 起一个静态服务
- `fpk/`（本地打包工程）里的 `server.py` 和 Docker 那份逻辑一致：静态托管 + SPA 回退 + 音乐域名白名单代理 + `/api/health`

## 说明

歌曲信息与音源来自各平台公开接口和第三方聚合解析服务，版权归各平台与权利人所有。本项目仅作个人试听与技术学习使用，请勿用于商业用途。
