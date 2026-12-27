# 每日存钱罐（Android）

一个本机记账打卡 App：每天记一笔，页面是本地打包的 HTML，数据只存在手机本机（WebView localStorage），不需要账号。**只有「检查更新」会联网**，存钱数据始终不出本机。

## 下载安装

在手机浏览器打开本仓库的 Releases 页面，下载最新 `.apk` 安装即可（首次安装需允许「安装未知来源应用」）。装好 v1.0.6 之后，一般不再需要手动下载 APK。

- 包名：`com.junxiaoyang.dailysavings`
- 最低系统：Android 7.0（API 24）
- 目标系统：Android 14（API 34）
- 安装后首次打开会申请通知权限（用于自定义时间的每日存钱提醒）

## 功能

- **存入 / 取出**双类型切换：同一天存入与取出各记一笔，互不覆盖；同类型再保存覆盖当天金额，不重复累加
- 快捷金额（5 / 10 / 20 / 50 / 100）+ 备注
- 首页显示「存钱罐余额」（累计存入 − 累计取出）及累计存入/取出明细，KPI 含本月净存、存钱天数、连续打卡、最长连续
- 近 14 天金额打卡图：柱高按当日净额变化，净取出显示砖红，今天高亮，点任一柱可看当天明细
- 存钱统计柱状图：按天 / 按月 / 按年切换，存入（金）与取出（砖红）双柱并列，横向滑动可查全部历史；显示存入/取出/净存与月均，点击柱子直接筛选该周期明细
- 历史记录支持按年 / 按月筛选，筛选后一次列出该期间全部记录；单条删除（带确认）
- 导出备份：写到系统「下载」目录 `存钱记录-yyyy-mm-dd.json`（含存入/取出类型，兼容旧版备份）
- 导入备份：调用系统文件选择器，按「天 + 类型」合并（同一天同类型取更新时间较新的一条）
- 底部四模块导航：主界面 / 统计 / 存取记录 / 设置
- 每日自定义时间本地通知提醒（默认 21:00，设置页可开关与改时刻，重启手机后自动恢复）
- 界面主题自定义：森绿 / 暖杏 / 静谧蓝 / 墨夜四套预设 + 自定义主色，自动记住；应用图标（图案 + 配色，App 内标志、桌面图标）与状态栏一并跟随主题
- 图标图案随主题变化：森绿=硬币、暖杏=钱袋、静谧蓝=柱状图、墨夜=月牙；通过 activity-alias 切换桌面图标，各有一套自适应图标
- 卡通风格主题（纯页面）：糖果乐园（波点背景 + 大圆角气泡卡片 + 胶囊按钮）、漫画波普（网点背景 + 粗黑描边 + 方角硬阴影）、泡泡海洋（气泡背景 + 虚线边框 + 超大圆角）；会同时改变界面配色、背景图案、图标图案与方框圆角/边框/阴影形状
- 表单草稿自动保存，杀掉 App 再开还在
- **应用内更新**：启动时静默检查，页面功能更新自动热更生效；更新完成后弹窗 + 通知栏总结本次改动内容；壳层新版本在「设置 → 版本更新」点「安装新版本」一键下载安装

## 目录结构

```
android/
  AndroidManifest.xml                 清单（minSdk 24 / targetSdk 34）
  java/com/junxiaoyang/dailysavings/  原生代码（MainActivity / ReminderReceiver / BootReceiver / NotificationHelper）
  res/                                资源（values + mipmap-anydpi-v26 自适应图标）
  res-b64/                            各密度 PNG 图标的 base64 文本（构建脚本会解码到 res/）
  www/                                前端页面源码（index.html + app.js，打包进 assets/www）
signing/keystore.jks.b64              发布签名密钥（base64）
tools/build_apk.sh                    手工打包脚本：aapt2 → javac → d8 → zipalign → apksigner
update.json                           应用内更新清单（版本号 / APK 地址）
dist/                                 已构建 APK
```

## 应用内更新怎么运作

`update.json` 是唯一的版本源：

| 字段 | 作用 |
| --- | --- |
| `wwwVersion` | 页面版本。改大后 App 会把 `android/www/index.html`、`app.js` 下载到本机并自动刷新；**改页面功能不用发新 APK** |
| `apkVersionCode` | 壳版本。大于 App 内 `APK_VERSION_CODE` 时，页面出现「更新」按钮 |
| `apkTag` / `apkAsset` | 新 APK 在 Release 里的 tag 与文件名，App 用系统下载器拉取并弹出安装界面 |
| `notes` | 本次更新内容摘要（支持换行分条）。热更完成后 App 弹窗展示，并发一条系统通知栏通知（同一页面版本只通知一次） |

- 更新源优先 `api.github.com`（contents API + raw 媒体类型），失败回退 `raw.githubusercontent.com`，请求带时间戳破 CDN 缓存。
- 下载的新页面放在 `filesDir/www/`，`shouldInterceptRequest` 优先读它，来源仍是 `https://ds.local/`，localStorage 数据不变。
- Android 不允许普通应用静默安装，所以壳更新仍需用户在系统安装界面点一次「安装」。

## 自己重新打包

需要 JDK 17+、Android SDK（build-tools 36.0.0、platforms;android-34）。

```bash
bash tools/build_apk.sh
```

脚本会解码图标与密钥、编译资源与 Java、生成 dex、对齐并签名，产物输出到 `dist/每日存钱罐-1.0.6.apk`（仓库内放了一份改名为 `dist/daily-savings-1.0.6.apk` 的副本）。

> 签名密钥与口令在 `signing/` 与脚本里，仅用于个人自用分发；不要拿去上架应用商店。

## 数据说明

- 记录保存在 WebView 的 `localStorage`（key `daily-savings-records-v1`），卸载 App 会清空
- 换手机 / 卸载前请先在 App 内「导出备份」，新设备装好后再「导入备份」
- 存钱数据纯本地，不上传；仅「检查更新」访问 GitHub（`usesCleartextTraffic` 未开启，页面通过本地拦截地址 `https://ds.local/` 提供）
