# 每日存钱罐（Android）

一个完全离线的记账打卡 App：每天记一笔，页面是本地打包的 HTML，数据只存在手机本机（WebView localStorage），不联网、不需要账号。

## 下载安装

在手机浏览器打开本仓库的 Releases 页面，下载最新 `.apk` 安装即可（首次安装需允许「安装未知来源应用」）。

- 包名：`com.junxiaoyang.dailysavings`
- 最低系统：Android 7.0（API 24）
- 目标系统：Android 14（API 34）
- 安装后首次打开会申请通知权限（用于每天 21:00 的存钱提醒）

## 功能

- 一天记账一笔；同一天再次保存会覆盖当天金额，不重复累加
- 快捷金额（5 / 10 / 20 / 50 / 100）+ 备注
- 累计存入、本月已存、存钱天数、连续打卡、最长连续、近 14 天打卡条
- 记录按天倒序、分页加载「查看更多」、单条删除（带确认）
- 导出备份：写到系统「下载」目录 `存钱记录-yyyy-mm-dd.json`
- 导入备份：调用系统文件选择器，按天合并（同一天取更新时间较新的一条）
- 每日 21:00 本地通知提醒（重启手机后自动恢复）
- 表单草稿自动保存，杀掉 App 再开还在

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
```

## 自己重新打包

需要 JDK 17+、Android SDK（build-tools 36.0.0、platforms;android-34）。

```bash
bash tools/build_apk.sh
```

脚本会解码图标与密钥、编译资源与 Java、生成 dex、对齐并签名，产物输出到 `dist/每日存钱罐-1.0.0.apk`（仓库内放了一份改名为 `dist/daily-savings-1.0.0.apk` 的副本）。

> 签名密钥与口令在 `signing/` 与脚本里，仅用于个人自用分发；不要拿去上架应用商店。

## 数据说明

- 记录保存在 WebView 的 `localStorage`（key `daily-savings-records-v1`），卸载 App 会清空
- 换手机 / 卸载前请先在 App 内「导出备份」，新设备装好后再「导入备份」
- 纯本地存储，无任何网络请求（`usesCleartextTraffic` 未开启，页面通过本地拦截地址 `https://ds.local/` 提供）
