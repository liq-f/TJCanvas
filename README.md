# TJCanvas · 同济课程中枢

同济大学 Canvas 的第三方客户端，**Android App 与桌面网页共用一套代码**。打开就看到 **DDL 倒计时**，课程、成绩、录课回看一屏直达。

> 非官方客户端，与同济大学及 Instructure 无关。仅代表个人学习用途，请勿用于批量抓取或商业分发。

## 功能

| 模块 | 说明 |
| --- | --- |
| **总览** | 最近一个 DDL 的倒计时大卡、今日/本周/逾期/在修课程四项统计、未来两周任务负载柱状图、即将截止清单、录课回看与最新通知侧栏 |
| **课程** | 课程卡片网格（进度、待办数、最近 DDL），点进去是作业 / 通知 / 文件 / 录课回看 四个标签页 |
| **成绩** | 按学分加权的 GPA、分档分布、逐门成绩与绩点 |
| **日历** | 周视图（一周七天固定不折行）+ 选中日详情 + 全部待办 + 无截止分组 |
| **录课回看** | 内嵌 look.tongji.edu.cn，未登录时给出登录提示，可一键用系统浏览器打开 |
| **设置** | 账号、主题（自动/浅色/深色）、DDL 提醒、隐藏已提交、录课平台地址 |

手机上底部是六项标签栏（总览 / 课程 / 成绩 / 日历 / 录播 / 设置），桌面端则是左侧竖排导航，两者共用同一套视图与状态。

其他细节：明暗双主题、窄屏自适应、Esc 关闭弹窗、逾期数量导航徽标、本地缓存优先渲染。

## 安装 Android App

从 [Releases](https://github.com/liq-f/TJCanvas/releases/latest) 下载 `TJCanvas.apk`，传到手机上点开安装。首次安装需要在系统设置里允许「安装未知来源应用」。

App 里请用**访问令牌**登录（Canvas → 账户 → 设置 → 新建访问令牌），生成后粘贴进来即可。手机上无法完成统一身份认证的弹窗流程，因此不提供那条路径。

数据全部留在手机本地（`@capacitor/preferences`），请求由原生层直接发往 `canvas.tongji.edu.cn`，不经过任何中转服务器。

## 快速开始

```bash
npm install
npm run dev        # 前端 5301 + 后端 5300，开发模式
```

生产模式：

```bash
npm run build      # 产出 dist/
npm start          # http://127.0.0.1:5300
```

未登录时展示**演示数据**（6 门课、16 个作业），可以先看界面，再连真实账号。

## 登录方式

### 方式一：统一身份认证（推荐）

点「立即登录」→「打开登录窗口」，程序会拉起一个浏览器窗口跳到 `iam.tongji.edu.cn`，正常输入学号密码即可。登录成功后窗口自动关闭，凭据保存在本机 `~/.tjcanvas/config.json`，之后无需重复登录。

### 方式二：个人访问令牌

Canvas 里依次打开「账户 → 设置 → 新建访问令牌」，生成后粘贴进来。令牌只显示一次。

### 数据与隐私

- 所有请求由本机直接发往 `canvas.tongji.edu.cn`，不经过任何第三方服务器。
- 凭据只写在本机 `~/.tjcanvas/config.json`，不会上传。
- 请勿在公共电脑上登录。

## 技术说明

```
src/                React + TypeScript 界面（桌面与 App 共用）
  views/            七个页面视图
  components/       按天分组的 DDL 列表等
  lib/api.ts        统一数据入口，按平台分流
  lib/nativeApi.ts  App 内数据层：CapacitorHttp 直连 Canvas
  lib/demo.ts       内置演示数据
server/             仅桌面端使用的 Express 后端（端口 5300）
  canvas.js         Canvas REST 封装：Bearer / Cookie 双模式、Link 头分页、错误归一
  login.js          Playwright 拉起浏览器完成统一身份认证，抓取会话 Cookie
  aggregate.js      并发聚合课程/作业/通知/成绩，失败时降级到演示数据
  store.js          配置持久化与内存缓存
android/            Capacitor 生成的 Android 工程
scripts/            Playwright 截图脚本（开发自检用）
```

**桌面端为什么需要后端**：Canvas API 不返回 CORS 头，浏览器无法直接请求；后端同时负责 Cookie 会话与令牌两种鉴权。

**App 为什么不需要后端**：Capacitor 的原生 HTTP 层（`CapacitorHttp`）不受 CORS 限制，可以直连 Canvas，所以打包成 APK 后不再依赖任何本地服务。

## 自己构建 APK

需要 JDK 21 与 Android SDK（platform 34 / build-tools 34.0.0）。

```bash
npm install
npm run build                 # 产出 dist/
npx cap sync android          # 把 dist 同步进 Android 工程
cd android && ./gradlew assembleDebug
```

产物在 `android/app/build/outputs/apk/debug/app-debug.apk`。

仓库自带 GitHub Actions 工作流（`.github/workflows/android.yml`）：推送到 `main` 会自动构建并更新一个固定的 `latest` Release，下载地址始终是

```
https://github.com/liq-f/TJCanvas/releases/latest
```

打 `v*` 标签则会生成正式 Release。想发布签名版，在仓库 Settings → Secrets 里加 `TJCANVAS_KEYSTORE_BASE64`（`base64 -w0 keystore/tjcanvas.jks` 的结果）以及三个密码相关的 secret 即可。

**关于录课回看**：look 平台没有公开 API，只能内嵌或跳转。它的 `X-Frame-Options: ALLOW-FROM` 是已废弃指令，浏览器会忽略，因此 iframe 能正常加载；未登录时显示的是平台自己的登录页。

## 已知限制

- 课表、考试、讨论、公告的完整同步尚未接入，当前以 DDL 与成绩为主线。
- look 平台没有公开 API，录课列表暂不自动同步。桌面端内嵌该平台，App 里则用系统浏览器打开（`@capacitor/browser`），因为跨域 iframe 无法完成统一身份认证。
- 演示数据用于首次打开时的界面预览，登录后自动切换为真实数据。
- App 目前只有 debug 签名可用，自签名证书首次安装会被系统提示「未知来源」，属于正常现象。
