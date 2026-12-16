# 秒开文本 KuaiKai

一个用 [Pake](https://github.com/tw93/Pake)（Tauri + 系统 WebView）打包的轻量本地文本 / 日志查看器，打开大文件几乎不用等待。

界面参考 Notepad++，但只保留看日志最常用的能力：多编码识别、十六进制查看、查找替换、文件比较、编码转换。

## 功能

- **秒开大文件**：分块并发读取 + 位并行扫描建立行索引，配合虚拟滚动，100MB 级日志也能立刻打开并定位
- **加载有提示**：读盘、解码、建立索引、计算折行布局期间，视口中央显示转圈动画和当前进度，不会再出现"一片空白不知道在干嘛"
- **多编码支持**：UTF-8、GBK / GB2312、GB18030、Big5、Shift_JIS、EUC-JP、EUC-KR、KOI8-R、UTF-16 LE / BE、Windows-1252、US-ASCII，可自定义
- **文本 / 十六进制 / 二进制**三种视图
- **查找与替换**、**跳转到行**
- **文件比较**（Ctrl+M）与**编码转换**（Ctrl+T）
- **内置计算器**（F8，支持进制与位运算）
- 支持**拖拽文件**打开、多标签页、Notepad++ 风格菜单

## 目录结构

```
.github/
  workflows/
    build.yml            # GitHub Actions：Windows MSI + macOS DMG 自动打包
    VERSION              # 版本号唯一来源（打包时注入页面并传给 --app-version）
    assets/              # 应用图标（放在 app 之外，避免被打进应用静态资源）
      icon-win.png      # Windows：蓝色圆角方块 + 闪电
      icon-mac.png      # macOS：满幅方块，交给 Pake 套用系统圆角遮罩
    app/                 # 打包源目录
      index.html         # 打包入口（与源文件一致）
      fast-log-viewer.html   # 页面源文件
      build-mac.command  # Mac 本地打包脚本
      bench-fast-log-viewer.mjs  # 分块建行索引的性能基准
打包说明.md                # 各种打包方式的详细说明
```

## 获取安装包

### 直接下载（Release）

- [Windows · kuaikai-v1.3.0-windows.msi](https://github.com/Shaksper/kuaikai/releases/download/v1.3.0/kuaikai-v1.3.0-windows.msi)
- [macOS · kuaikai-v1.3.0-macos.dmg](https://github.com/Shaksper/kuaikai/releases/download/v1.3.0/kuaikai-v1.3.0-macos.dmg)

全部版本见 [Releases 页面](https://github.com/Shaksper/kuaikai/releases)。

### 从 Actions 构建

1. 打开仓库的 **Actions** 页面，选择 **打包秒开文本 (Windows + macOS)**，点 **Run workflow**（推送到 `main` 也会自动触发）。
2. 构建完成后，在该次运行页面底部 **Artifacts** 下载：
   - `秒开文本-Windows` → 解压得到 `.msi`
   - `秒开文本-macOS` → 解压得到 `.dmg`
3. 双击安装即可。Windows 提示「未知发布者」时选「仍要运行」（没有代码签名证书的正常现象）。

## 本地打包

```bash
npm install -g pake-cli
cd .github/workflows/app

# 版本号取自 ../VERSION，同时注入页面并传给 --app-version
VER=$(cat ../VERSION | tr -d '[:space:]')
sed -i.bak "s/__APP_VERSION__/$VER/g" index.html fast-log-viewer.html && rm -f *.bak

# Windows（中文应用名需指定安装语言，否则 WiX 代码页报错）
pake . --name 秒开文本 --use-local-file --targets msi --installer-language zh-CN \
  --app-version "$VER" --icon ../assets/icon-win.png

# macOS
pake . --name 秒开文本 --use-local-file --targets dmg \
  --app-version "$VER" --icon ../assets/icon-mac.png
```

macOS 也可直接双击 `build-mac.command`，脚本会自动装好 Node / Rust / pake-cli 并生成 `.dmg`。

改了 `fast-log-viewer.html` 后，记得同步更新 `index.html`（两者内容需一致）再打包。

## 更新记录

- **v1.3.0**：修掉「快速下拉时页面一片空白」。**载入提示**：读盘 + 解码 + 建索引 + 算折行布局期间，视口中央显示转圈动画和进度文字（延迟 120ms 出现，够快的渲染不会闪），空白不再意味着"卡死了"。**根因修复**：行数多到需要「比例映射」时（超过约 2000 万行），渲染块的真实高度和量到的高度会差几十像素，文档总高因此超出浏览器上限，滚动位置在文件底部来回抖动、内容被反复重排并一度被清空；现在渲染块按视口高度取整，总高严格等于上限，比例映射和滚动范围始终对得上（实测连续快速下拉 90 帧，旧版有 22 帧空白，新版 0 帧）。**视口读取合并**：快速滚动时每一帧的读取请求只保留最新的一个，陈旧的直接作废，不再把磁盘排满；画完后顺手预读下一段，连续下拉更跟手；后台索引扫描在界面等数据时会让出磁盘（最多 60ms）。
- **v1.2.0**：大文件索引的健壮性重做。**换行扫描改为 SWAR 位并行**（一次读 4 字节、用位技巧同时定位换行），速度与行长彻底解耦——此前按"每行调一次 `indexOf`"的方案在短行文件上会退化：2GB / 1.36 亿行的文件索引要 6.5 秒，现在 3.5 秒；2GB / 2.88 亿行的从 8.0 秒降到 4.4 秒。**行索引改为分块存储**：此前是一整块数组，上亿行时一次性申请会直接失败（异常被吞掉，界面停在"索引中 XX%"看起来像卡死），翻倍扩容还要把整张表复制一遍；现在每 100 万行一块、扩容只加新块，且文件小于 4GB 时用 32 位偏移存储，**索引内存直接减半**（2GB 文件从 188MB 降到 92MB，2.88 亿行的从 2.3GB 降到 1.08GB）。**任何索引/换行布局异常都会显示明确错误信息**，不会再默默停住。自动换行在超过 2000 万行时退化为等高行显示，避免高度表申请失败。**窗口标题和工具栏新增版本号**，一眼就能确认跑的是哪个版本。
- **v1.1.0**：大文件打开性能优化。行索引扫描改用 `Uint8Array.indexOf`（浏览器原生 memchr）定位换行，替代逐字节 JS 循环；文件读取改为 **4 路并发预取**（Chromium 顺序读完 2GB 要 6.9 秒，并发只要 1.3 秒，这是最大的提速来源）；行索引按比例一次性预分配。真实桌面版打开 2GB 文本的索引耗时从 8.74 秒降到 **2.34 秒**，全程无 >100ms 卡顿。开启「自动换行」时，大文件不再把整个文件重新读一遍解码，改为多点采样标定后按行字节长度估算折行高度（2GB 文件的换行布局从数十秒降到 0.6 秒），并继续由渲染时的实测高度逐帧校准。查找也改为并发预取。
- **v1.0.3**：版本号改为构建时从 `.github/workflows/VERSION` 注入，「关于」对话框显示的版本与安装包版本始终一致（此前一直固定显示「版本 1.0」）。
- **v1.0.2**：程序图标改为应用自己的闪电 logo（此前打包未指定图标，用的是 Pake 默认的母婴头像图标）；安装包版本号同步为 1.0.2。
- **v1.0.1**：修复开启「自动换行」后打开 Markdown 等长行文档时页面错乱（空白、行被裁切、错行）。折行高度改用真实字体度量计算，折行块渲染由「绝对定位 + transform」改为「占位 + 正常流」，高度表按实测逐帧收敛；行索引未完成时勾选自动换行，索引结束后自动生效。
- **v1.0.0**：首个公开版本。

## 已知限制

- 拖拽文件尚未在打包后的桌面环境实测。
- 未做代码签名，系统可能提示未知发布者。
- 行数超过约 80 万行时，浏览器的元素高度上限会让滚动条改为「比例映射」，此时滚动定位到具体行会有轻微跳跃；「跳转到行」仍然精确。
- 单文件行数超过约 1 亿行时，行索引本身会占用可观内存（每行 4 字节，1 亿行约 400MB）。
- 自动换行在超过 2000 万行时不再逐行折行，按等高行显示（避免高度表申请失败）。
