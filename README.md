# 济课 · 同济课程中枢

<p align="center"><img src="assets/icon.png" width="128" alt="济课"></p>

**济课**（Jìkè）——「同济 + 课」。打开就看到今天上什么课、哪些作业快到期。

同济大学 Canvas 的第三方客户端，**Android App 与桌面网页共用一套代码**。打开就看到 **DDL 倒计时**，课程、成绩、录课回看一屏直达。

> 非官方客户端，与同济大学及 Instructure 无关。仅代表个人学习用途，请勿用于批量抓取或商业分发。

## 功能

| 模块 | 说明 |
| --- | --- |
| **作业**（原「总览」） | 最近一个 DDL 的倒计时大卡、今日/本周/逾期/在修课程四项统计、**未来两周的周视图任务板**（按周一对齐，每天列出当天的作业）、即将截止清单、下方是课程通知与课程速览 |
| **课程** | 课程卡片网格（进度、待办数、最近 DDL），点进去是作业 / 成绩 / 通知 / 文件 / 录课回看 五个标签页；作业得分都在课程内查看 |
| **课表** | 从教务处（1.tongji.edu.cn）拉整学期课表，七列网格、一门课一个颜色（按课程数等分色环，同屏不撞色）、格子里显示**上课地点**、可切换周次，进 App 默认就是这一页 |
| **成绩** | 绩点计算器：手动录入、从教务处一键导入、拍照/截图识别成绩单，按同济 5.0 制换算，加权 GPA + 平均分 + 七档分布，并按学期预测「这学期会怎么影响累计绩点」 |
| **通知** | 直接读教务处「1 系统」的通知公告（不是 Canvas 课程通知），按发布时间倒序，点开看正文，可一键跳回教务处 |
| **录课回看** | App 内用独立 WebView 打开 look.tongji.edu.cn，复用已登录的统一身份认证会话，不用再输密码；点底栏「录播」会自动打开一次 |
| **设置** | 账号、教务处连接状态、主题（自动/浅色/深色）、6 套配色（同济蓝 / 文远红 / 松林绿 / 夜航紫 / 水墨灰 / 秋日橙）、DDL 提醒、隐藏已提交、录课平台地址 |

手机上底部是六项标签栏（课表 / 作业 / 课程 / 通知 / 录播 / 成绩），桌面端则是左侧竖排导航（另含设置），两者共用同一套视图与状态。

其他细节：明暗双主题 × 6 套配色（深色模式跟着配色一起变）、窄屏自适应、Esc 关闭弹窗、逾期数量导航徽标、本地缓存优先渲染。

## 安装 Android App

<p align="left"><img src="assets/qr-download.png" width="160" alt="扫码下载"></p>

手机扫码直接进 Releases，或从 [Releases](https://github.com/liq-f/TJCanvas/releases/latest) 下载 `Jike.apk`，传到手机上点开安装。首次安装需要在系统设置里允许「安装未知来源应用」。

固定直链（链接永远不变，每次 CI 构建都会覆盖）：

```
https://github.com/liq-f/TJCanvas/releases/latest/download/Jike.apk
```

装好之后就不用再回来了：**App 每次启动都会检查新版**，发现更新会弹窗，点「立即更新」在应用内下载并拉起安装器。也可以在「设置 → 版本更新」里手动查一次。

App 里用**学号 + 密码**登录：点「登录」后，原生层会用一个隐藏的 WebView 走完统一身份认证（支持验证码与二次认证），登录成功后 Canvas、录课、教务处三个站点的会话一起建立。密码用 AndroidKeyStore 的 AES-GCM 加密后存在本机 SharedPreferences，**不出设备、不上传**，JS 层也读不到明文。

也可以用**访问令牌**（Canvas → 账户 → 设置 → 新建访问令牌）作为备选，适合不想交出密码的场景。

数据全部留在手机本地（`@capacitor/preferences` + SharedPreferences），请求由原生层直接发往 `canvas.tongji.edu.cn` 与 `1.tongji.edu.cn`，不经过任何中转服务器。

## iPhone 使用

项目也提供了 iPhone 主屏幕网页应用所需的图标与显示配置。发布到可通过 HTTPS 访问的网站后，用 iPhone 的 Safari 打开网站，点「分享」→「添加到主屏幕」即可像 App 一样启动；此方式不需要 Apple Developer 账号，也不经过 App Store。

这不是 IPA 安装包。当前仓库没有配置公开网站和桌面端后端部署，因此还没有可供 iPhone 安装的线上链接；直接打开本地开发服务器也不能替代正式部署。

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

### 方式二：教务处（课表 / 成绩）

课表和绩点来自 `1.tongji.edu.cn`，与 Canvas 是两套会话，需要在**设置 → 教务处 → 连接**单独授权一次。桌面端点「连接」会弹出浏览器窗口走 SSO，App 内则复用已登录的统一身份认证会话。

教务处接口用的是 `X-Token: <sessionid>` 头（这个值由前端页面自己完成 SSO 交换后写进 sessionStorage），不是 OAuth Bearer。会话会过期，过期后重新连接即可。

### 方式三：个人访问令牌

Canvas 里依次打开「账户 → 设置 → 新建访问令牌」，生成后粘贴进来。令牌只显示一次。

### 数据与隐私

- 所有业务请求（课程、作业、成绩、课表、通知）由本机直接发往 `canvas.tongji.edu.cn` 与 `1.tongji.edu.cn`，不经过任何第三方服务器。
- 唯一的例外是启动时的版本检查：它向 GitHub 取一次 `version.json`，判断有没有新版。这个请求顺带就是使用量统计——GitHub 会记下这个文件被下载了几次，作者据此估算启动次数，**不含任何设备标识、学号或账号信息**，只是"这个文件被请求了第 N 次"的累计数。每日统计公开在 [stats/](stats/README.md)。
- 桌面端凭据只写在本机 `~/.tjcanvas/config.json`；App 内密码由 AndroidKeyStore 加密后存在 SharedPreferences，JS 层拿不到明文。
- 登录走的是学校官方的统一身份认证页面，程序只是代替你填表提交，不解析也不外传密码。
- 请勿在公共电脑上登录。

## 技术说明

```
src/                React + TypeScript 界面（桌面与 App 共用）
  views/            七个页面视图
  components/       按天分组的 DDL 列表等
  lib/api.ts        统一数据入口，按平台分流
  lib/nativeApi.ts  App 内数据层：CapacitorHttp 直连 Canvas
  lib/jwApi.ts      教务处数据层（课表 / 成绩），App 内直连
  lib/jwClient.ts   教务处的平台分流层：App 直连、桌面走 /api/jw/*
  lib/grades.ts     绩点换算与本地成绩单存储
  lib/tjAuth.ts     原生登录插件（TjAuth）的 JS 封装
  lib/demo.ts       内置演示数据
server/             仅桌面端使用的 Express 后端（端口 5300）
  canvas.js         Canvas REST 封装：Bearer / Cookie 双模式、Link 头分页、错误归一
  login.js          Playwright 拉起浏览器完成统一身份认证，抓取会话 Cookie；含教务处登录
  jw.js             教务处 REST 封装与课表归一化
  aggregate.js      并发聚合课程/作业/通知/成绩，失败时降级到演示数据
  store.js          配置持久化与内存缓存
android/            Capacitor 生成的 Android 工程
  app/src/main/java/cn/tjcanvas/app/TjAuthPlugin.java
                    自写插件：隐藏 WebView 跑 IAM、AndroidKeyStore 存密码、读教务处 sessionid
scripts/            Playwright 截图脚本（开发自检用）
```

**桌面端为什么需要后端**：Canvas API 不返回 CORS 头，浏览器无法直接请求；后端同时负责 Cookie 会话与令牌两种鉴权。

**App 为什么不需要后端**：Capacitor 的原生 HTTP 层（`CapacitorHttp`）不受 CORS 限制，可以直连 Canvas 与教务处，所以打包成 APK 后不再依赖任何本地服务。

**登录为什么用隐藏 WebView**：`iam.tongji.edu.cn` 的登录是「先 AJAX 到 ActionAuthChain、再原生 submit 表单」的多跳流程，还可能有验证码与二次认证（OTP / 短信 / 人脸等十余种）。用纯 HTTP 硬拼会在风控变化时直接失效，用真实 WebView 跑完整个流程最稳。登录成功后 Cookie 留在原生 CookieStore 里，而 `CapacitorHttp` 与它共用同一个 `CookieHandler`，所以三个站点一次登录即可。

## 自己构建 APK

**这一节是给想改代码的人看的**，普通用户不需要——直接从 Releases 下 `Jike.apk` 装上就行。自己构建的意思是：把仓库源码拉到电脑上，用 Android 编译工具链在你自己的机器上生成一个 APK 安装包，而不是下载别人编译好的。好处是可以改界面、改功能，或者在你信不过别人的安装包时，自己从头编译一份，确认代码和安装包对得上。

需要 JDK 21 与 Android SDK（platform 34 / build-tools 34.0.0）。

```bash
npm install
npm run build                 # 产出 dist/
npx cap sync android          # 把 dist 同步进 Android 工程
cd android && ./gradlew assembleDebug
```

产物在 `android/app/build/outputs/apk/debug/app-debug.apk`。

注意自己编译出来的包是 **debug 签名**，和 Releases 里的正式签名包签名不同，两者不能互相覆盖安装，装之前要先卸载对方那个。

仓库自带 GitHub Actions 工作流（`.github/workflows/android.yml`）：推送到 `main` 会自动构建并更新一个固定的 `latest` Release，下载地址始终是

```
https://github.com/liq-f/TJCanvas/releases/latest
```

直链（点开即下载）：

```
https://github.com/liq-f/TJCanvas/releases/latest/download/Jike.apk
```

打 `v*` 标签则会生成正式 Release。想发布签名版，在仓库 Settings → Secrets 里加 `TJCANVAS_KEYSTORE_BASE64`（`base64 -w0 keystore/tjcanvas.jks` 的结果）以及三个密码相关的 secret 即可。

**关于录课回看**：look 平台没有公开 API，只能内嵌或跳转。它的 `X-Frame-Options: ALLOW-FROM` 是已废弃指令，浏览器会忽略，因此 iframe 能正常加载；未登录时显示的是平台自己的登录页。

## 已知限制

- 考试、讨论、公告的完整同步尚未接入，当前以 DDL、课表、成绩为主线。
- 教务处不是公开 API，接口路径来自官方前端 bundle 的逆向；学校改版后可能失效，届时需要更新 `jw.js` / `jwApi.ts`。
- 统一身份认证的验证码与二次认证是风控开关，学校随时可能对某些账号或异常 IP 触发。App 内遇到验证码会明确提示，需要改用访问令牌或手动登录。
- `sessionid` 的有效期未验证，过期后需重新连接教务处。
- look 平台没有公开 API，录课列表暂不自动同步。桌面端内嵌 iframe，App 里则用 `WebShellActivity` 这个独立 WebView 打开：它和登录用的隐藏 WebView 共享 CookieStore，所以进去就是已登录状态。
- 成绩单图片识别用的是 ML Kit 中文离线模型（打包进 APK，约 +18 MB），识别完全在本机，不上传图片。OCR 难免认错字，导入前会在弹窗里列出来让你确认。
- 演示数据用于首次打开时的界面预览，登录后自动切换为真实数据。
- App 目前只有 debug 签名可用，自签名证书首次安装会被系统提示「未知来源」，属于正常现象。
