# 16+8 苹果手机 0 元免费安装指南（无需新 Mac / 无需 Xcode / 无需 \$99 开发者账号）

本指南通过 **GitHub Actions 云端免费 macOS** 编译真机无签名 `.ipa` 安装包，再在 **Windows 电脑**（或你的 2016 版老 Mac）上使用免费工具 **Sideloadly**，用普通免费 Apple ID 签名并安装到 iPhone 桌面。

---

## 第一步：把项目上传到你的 GitHub 仓库

> **省钱提示**：GitHub 对 **公开仓库（Public）** 的 macOS Actions 构建免费开放；私有仓库（Private）免费账号每月额度较少（macOS 按 10 倍分钟数扣费，大约只能免费跑 10–15 次）。如果项目里没有隐私密钥（本项目为纯本地离线 App，无任何 API Key），建议建为 **Public 公开仓库**，以后随时免费重新打包。

1. 在浏览器打开 [https://github.com/new](https://github.com/new)，新建一个仓库（例如命名为 `16-plus-8-app`，选 **Public**，不要勾选 README / .gitignore）。
2. 在本机 PowerShell 中进入项目目录并推送代码（把下面命令里的 `<你的GitHub用户名>` 换成你自己的）：

```powershell
cd d:\16+8APP
git add -A
git commit -m "chore: add iOS unsigned IPA GitHub Actions workflow"
git branch -M main
git remote add origin https://github.com/<你的GitHub用户名>/16-plus-8-app.git
git push -u origin main
```

---

## 第二步：云端一键编译生成 `.ipa`

1. 打开你在 GitHub 上刚刚创建的仓库网页，点击顶部菜单栏的 **Actions**。
2. 在左侧列表中点击 **Build Unsigned iOS IPA (Free Sideload)**。
3. 点击右侧的 **Run workflow** 下拉按钮，保持默认的 `xcode-27`，再点击绿色按钮 **Run workflow**。
4. 等待约 **10～15 分钟** 出现绿色对勾后，点进这次运行记录，拉到最底部 **Artifacts** 区域。
5. 点击下载 **`16plus8-ios-unsigned-ipa`**，解压后即可得到 **`16plus8-ios-unsigned.ipa`**。

---

## 第三步：在 Windows（或 2016 老 Mac）上用 Sideloadly 安装到 iPhone

### 1. 安装准备（Windows 电脑）
1. 前往 Sideloadly 官网下载安装 Windows 版：[https://sideloadly.io/](https://sideloadly.io/)
2. Windows 需要安装 **非微软商店版的 iTunes** 和 **iCloud**（Sideloadly 官网下载页下方直接提供了 Apple 官方直链，安装后无需登录 iCloud，只提供驱动即可）。
   > 如果你用 **2016 版老 Mac（macOS 12.6.7）** 来安装：直接下载 Sideloadly macOS 版即可，不需要额外装 iTunes / iCloud，也不需要 Xcode！

### 2. 签名并安装到 iPhone
1. 用数据线把 iPhone 连接到电脑，在 iPhone 弹窗上点击 **信任此电脑** 并输入锁屏密码。
2. 打开 **Sideloadly**：
   - **iDevice** 一栏会自动识别出你的 iPhone；
   - 把解压出来的 **`16plus8-ios-unsigned.ipa`** 拖进左侧的 IPA 图标框里；
   - **Apple ID** 填入你的普通免费 Apple ID 邮箱（无需付费开发者账号）；
   - 勾选下方的 **Anisette / Wi-Fi 自动刷新（可选，推荐勾选）**，方便以后 7 天自动续签；
   - 点击 **Start**，按提示输入 Apple ID 密码和双重认证 6 位验证码。
3. 等待约 30 秒显示 **`Done`**，**`16+8`** 图标就会出现在你的 iPhone 桌面上！

### 3. iPhone 首次打开前必须做的两步授权
1. **信任开发者证书**：打开 iPhone `设置 → 通用 → VPN与设备管理`，点进你的 Apple ID 邮箱，点击 **信任**。
2. **开启开发者模式**（iOS 16 及以上必需）：打开 iPhone `设置 → 隐私与安全性 → 开发者模式`（拉到最底部），打开开关并按提示重启一次手机即可。

---

## 第四步：关于免费 Apple ID 的 7 天续签说明

* **为什么 7 天会失效？** 这是苹果对免费个人 Apple ID 的硬性规定（非付费 \$99/年账号签名的 App 有效期为 7 天，且每台手机最多同时装 3 个自签 App）。
* **怎么无感自动续签？**
  * 只要电脑开着 **Sideloadly 后台托盘图标**，且电脑和 iPhone 连在同一个 Wi-Fi 下，Sideloadly 会在到期前自动帮你续签，桌面 App 数据**完全不会丢失**。
  * 如果过期打不开了，也**千万不要卸载 App**，直接用 Sideloadly 重新装一遍覆盖即可，本地打卡记录和设置会完整保留。
* **免费签名对功能有影响吗？**
  * 拍照、相册保存、系统日历同步、本地 16+8 提醒通知、历史数据存储等**全部核心功能均正常可用**；
  * Sideloadly 在签名时会自动跳过免费账号不支持的 APNs 远程云推送权限（本 App 为纯本地离线应用，不依赖远程推送，完全不受影响）。
