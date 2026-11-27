# 16+8 双端上架实操指南（Apple App Store & Google Play）

## 一、应用定位与命名优势

当前应用名称已定为全球通用的纯数字极简名 **`16+8`**，搭配纯黑白极简图标与启动图：
- **无敏感词与医疗疗效争议**：不会触发 Apple Guideline 1.1 或健康医疗命名审查；
- **全球四语零障碍**：简体中文、美式英语、日语、韩语市场天然识别，无需额外翻译品牌名。

---

## 二、Windows 电脑无 Mac 打包 iOS & Android（使用 Expo EAS Build）

本项目基于 **React Native + Expo SDK 58**，无需购买 Mac，即可在 Windows 命令行使用云构建生成双端正式安装包：

```powershell
# 1. 登录或注册免费 Expo 账号
npx.cmd eas-cli@latest login

# 2. 初始化 EAS 构建配置（自动生成 eas.json）
npx.cmd eas-cli@latest build:configure

# 3. 云端构建 Android 正式上架包 (.aab)
npx.cmd eas-cli@latest build --platform android --profile production

# 4. 云端构建 iOS 正式上架包 (.ipa，引导登录 Apple 开发者账号自动签名)
npx.cmd eas-cli@latest build --platform ios --profile production

# 5. 一键提交至 Apple App Store Connect / Google Play Console
npx.cmd eas-cli@latest submit --platform ios
npx.cmd eas-cli@latest submit --platform android
```

---

## 三、双端审核填写要点（最大化一次过审率）

### 1. Apple App Store（\$99/年）
* **主分类**：选择 **`Lifestyle`（生活）** 或 **`Productivity`（效率）**，切勿选择 `Medical` 或 `Health & Fitness`。
* **隐私营养标签（App Privacy）**：勾选 **「不从本 App 收集任何数据（Data Not Collected）」**。
* **隐私政策链接**：将本项目 `docs/PRIVACY_POLICY_4LANG.md` 托管到免费 GitHub Pages / Cloudflare Pages 填入。
* **关于 iOS 闹钟权限说明**：由于苹果禁止第三方 App 直接写入系统“时钟”闹钟，本项目在 iOS 上采用合规的 `Time-Sensitive`（时效性强提醒通知）+ 可选系统日历响铃警报实现，完全符合 Apple 审核规范，不会触发私有 API 拒审。
* **中国大陆区注意**：若勾选在中国大陆区上架，需先通过阿里云/腾讯云等国内云厂商完成 **移动应用 App ICP 备案**（个人大陆身份证或大陆企业营业执照均可，需准备一台国内云服务器，审核周期约 1–3 周）；如仅上架海外区（美/日/韩/港澳台/欧洲等）则无需 ICP 备案。

### 2. Google Play（\$25 一次性）
* **应用分类**：`Lifestyle`（生活方式）或 `Productivity`（效率工具）。
* **数据安全表单（Data Safety）**：全部声明 **不收集、不共享用户数据**。
* **个人新号 12 人 14 天封闭测试**：2023 年 11 月后注册的谷歌个人开发者账号，必须先上传 `.aab` 到 **封闭测试轨道（Closed Testing）**，邀请至少 **12 名安卓测试者连续 14 天保持加入并打开使用** 后，才可解锁“申请发布正式版”按钮（建议拉 15–18 人防中途卸载掉线；公司开发者账号免除此限制）。
* **Android 闹钟权限**：已在 `app.json` 声明 `com.android.alarm.permission.SET_ALARM` 与 `android.permission.SCHEDULE_EXACT_ALARM`，应用内点击“同步结束时间到系统闹钟”会直接调起手机原生系统闹钟写入每日重复封口闹钟。
