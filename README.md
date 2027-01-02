<div align="center">

<img src="docs/banner.jpg" width="100%" alt="青柠音乐">

**五个平台一起搜，点开就能听**

电脑端（Windows）· 安卓端 · 飞牛 NAS 应用

[![Release](https://img.shields.io/badge/release-v1.2.2-B6F400?style=flat-square)](https://github.com/zzgpy1/qingning-music/releases)
[![Windows](https://img.shields.io/badge/Windows-Tauri%202-1f2328?style=flat-square&logo=windows&logoColor=white)](https://github.com/zzgpy1/qingning-music/releases)
[![Android](https://img.shields.io/badge/Android-Capacitor%205-3DDC84?style=flat-square&logo=android&logoColor=white)](https://github.com/zzgpy1/qingning-music/releases)
[![License](https://img.shields.io/badge/license-MIT-9be15d?style=flat-square)](LICENSE)

</div>

---

一个自己用的多平台音乐检索与播放器。桌面端和安卓端来自同一份前端代码，都只有几 MB；另有一份飞牛 NAS 应用包，装到 NAS 上用浏览器打开就能听。

搜索和榜单聚合了网易云、QQ 音乐、酷狗、酷我、咪咕的公开接口，点开就能听。取链不走单一大后端：每个平台挂多套解析服务，一条不通自动换下一条；拿到的地址先抓回前 1KB 认音频格式（mp3 / aac / m4a / ogg / flac），是加密容器或错误页就判死换下一条，不会出现「探测成功、一点就没声」。QQ 和咪咕现在没有可用的本平台音源，会自动按「歌名 + 歌手」去网易云、酷我、酷狗找同款，歌名歌手都对得上才用，播放页会标明正在放哪个平台的同款。320k 和无损都支持。

## 界面

<table>
<tr>
<td width="33%"><img src="docs/screenshots/home.jpg" alt="首页"><br><sub>首页：五个平台一个搜索框，今日热歌与热搜</sub></td>
<td width="33%"><img src="docs/screenshots/rank.jpg" alt="排行榜"><br><sub>排行榜：网易云、酷狗、QQ 一百多张榜单</sub></td>
<td width="33%"><img src="docs/screenshots/search.jpg" alt="搜索结果"><br><sub>搜索结果：按平台分组，可只看某一家</sub></td>
</tr>
<tr>
<td width="33%"><img src="docs/screenshots/player.jpg" alt="播放页"><br><sub>播放页：旋转唱片、模糊背景、歌词跟唱高亮</sub></td>
<td width="33%"><img src="docs/screenshots/settings.jpg" alt="设置"><br><sub>设置：音质、睡眠定时、播放模式、五套主题</sub></td>
<td width="33%"></td>
</tr>
</table>

## 下载

| 平台 | 怎么装 | 大小 |
| --- | --- | --- |
| Windows 10/11 | [下载 `Setup.x.x.x.exe`](https://github.com/zzgpy1/qingning-music/releases) 双击安装，用系统自带 WebView2，不用另装运行环境 | 约 1.3 MB |
| 安卓 7.0+ | [下载 `app-release.apk`](https://github.com/zzgpy1/qingning-music/releases) 直接安装，已签名 | 约 3 MB |
| 飞牛 fnOS | 应用中心安装 `qingningmusic_1.2.2_arm.fpk` / `_x86.fpk`，端口 18761 | 约 435 KB |

> Windows 版首次打开如果提示网络异常，多半是没连上代理或本地没通外网——搜歌和播放都要联网。
> 安卓版因为跨域限制，走的是同一套解析服务，不需要梯子。

## 功能

**搜歌**

- 一次输入查五个平台，结果按平台分组，可以只切到某一家看
- 输入联想、搜索历史、热搜榜
- 首页「今日热歌」直接推八首，点开就播

**榜单**

- 网易云 66 张、酷狗 26 张、QQ 25 张，彩色卡片网格
- 单张榜单可收藏、可一键播放全部、可刷新
- 点进去就是整张歌单，支持翻页加载

**播放**

- 进度拖动、上一首/下一首、顺序 / 单曲 / 随机三种模式
- 音量滑杆、一键静音
- 播放队列抽屉：看接下来放什么，可删单曲、可清空、可从当前重排
- 320k 与无损音质切换，按平台能力自适应

**歌词**

- 逐行跟唱滚动，当前行高亮
- 点歌词直接跳到那一句
- 网易云的歌自动补齐歌词和封面

**在线更新**

- 桌面端与安卓端启动 5 秒后自动查一次新版，之后每 10 分钟复查
- 发现新版本在底部弹提示，点一下就在应用内下载、自动拉起安装
- 桌面端的下载器支持自填代理（比如 `http://192.168.1.175:7890`），首包 12 秒 / 单块 10 秒超时，前 6 秒不到 40KB 就换通道；不填代理就先走公共中转
- 设置页能看到当前版本、平台、进度，也能手动点「检查更新」

**其他**

- 收藏、最近播放、搜索记录、上次听到哪首——全部存在本机
- 睡眠定时：15 / 30 / 45 / 60 / 90 分钟，或「播完这首暂停」
- 五套主题：青柠绿、午夜蓝、暖橙、樱粉、紫罗兰

**快捷键（电脑端）**

| 键 | 作用 | 键 | 作用 |
| --- | --- | --- | --- |
| `空格` | 播放 / 暂停 | `M` | 静音 |
| `←` `→` | 快退 / 快进 5 秒 | `L` | 歌词页 |
| `Shift + ← →` | 上一首 / 下一首 | `Q` | 播放队列 |
| `↑` `↓` | 音量 | `Esc` | 关掉浮层 |

## 技术栈

| 部分 | 选型 |
| --- | --- |
| 前端 | Vue 3 + Vite + Pinia + Tailwind CSS |
| 桌面壳 | Tauri 2（系统自带 WebView2，安装包只有 1 MB 出头） |
| 安卓壳 | Capacitor 5 |
| NAS 应用 | fnOS fpk，用系统自带 python3 起静态服务 |

## 部署

### 飞牛 NAS（fpk）

装完从应用中心点开就是网页版，手机电脑浏览器都能用。

- 固定端口 **18761**，双架构（arm / x86），包体约 435 KB
- 不带运行时，直接用飞牛系统里的 python3
- 打包工程在 [`fpk/`](fpk/)，改完跑一条命令重新出包：

```bash
python fpk/build_fpk.py
```

### 本地开发

```bash
npm install
npm run dev          # http://localhost:4174
npm run build        # 产出 dist/
npx tauri dev        # 桌面端调试
```

> 浏览器里直接跑会撞跨域，开发时要么用带 `--disable-web-security` 的浏览器，要么直接 `npx tauri dev`。

## 打包

推一个 `v*` 标签，`release-full.yml` 自动跑完：构建前端 → 打 Windows NSIS 安装包 → 打签名 APK → 发到 Release。

也可以手动触发（Actions → 选工作流 → Run workflow → 填 tag）。

需要的 Secrets：

| 名称 | 用途 |
| --- | --- |
| `KEYSTORE_BASE64` | 安卓签名库的 base64 |
| `KEYSTORE_PASSWORD` / `KEY_PASSWORD` / `KEY_ALIAS` | 签名库口令与别名 |

## 项目结构

```
src/            前端源码（Vue 3）
  views/        首页、榜单、搜索、设置、播放页
  components/   播放条、队列抽屉、歌词、卡片等
  services/     五平台接口、多链路取链、版本检查与更新
  stores/       Pinia：播放状态、收藏、设置
src-tauri/      Tauri 桌面壳（含 Rust 侧更新下载器）
resources/      图标与图标生成脚本
resources/android/  安卓图标资源
fpk/            飞牛 NAS 打包工程
docs/           README 用图
```

## 说明

歌曲信息与音源来自各平台公开接口和第三方聚合解析服务，版权归各平台与权利人所有。本项目仅作个人试听与技术学习使用，请勿用于商业用途。
