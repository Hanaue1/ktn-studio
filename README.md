# KTN Studio —— BOSS KATANA-AIR 效果器板

基于 BLE MIDI 协议逆向（Model ID `00000050`）的 KATANA-AIR 直控调音软件。
对标 Hotone / BOSS Tone Studio 的**效果器单块（pedalboard）**编辑体验，深色主题，本地运行，无需安装。

## 启动

**方式一（推荐）：独立软件**
双击 `dist\KTNStudio.exe`（或桌面快捷方式「KTN Studio」）——自动打开浏览器 `http://127.0.0.1:8230`，后台自动搜索并连接音箱，系统托盘留有图标（打开界面 / 退出），无需安装 Python。语法库等可写数据保存在 exe 同目录。用 PyInstaller 重新打包：`pyinstaller --noconfirm --onefile --noconsole --name KTNStudio --icon ktn-icon.ico --collect-all bleak --collect-all winrt --hidden-import pystray._win32 --add-data "static;static" --add-data "address_map.json;." --add-data "effects_db.json;." ktn_studio.py`

**方式二：源码运行**
```
python D:\Coding\katana-air\ktn_studio\ktn_studio.py
```

失败就稍等再试（首次扫描约 10-30 秒），Windows 蓝牙栈偶发抽风。

> 依赖：`pip install bleak`（源码方式需要；独立 exe 已内置）
> 音箱须开机、且手机 BTS App 未占用蓝牙连接。

## 功能

### 1. 效果器板（主界面）
多行 pedalboard 布局，放不下一行自动换行（行尾有转行箭头指示）：

```
IN → [BOOSTER] → [FX1] → ［8 块全部可拖动排序］→ OUT
```

- **拖动单块改变顺序**：全部 8 块（BOOSTER/FX1/AMP/NS/FV/DLY/FX2/REV）自由排序；拖到插入点（连线或目标单块上）松手；引擎**回读验证**，不接受的排列自动回弹
  - ⚡ 实验性：BOOSTER/FX1/REV 的移动已在引擎数据层验证通过，音效路由请用耳朵确认
- **脚踏开关**：每个可开关单块的圆形按钮（点亮=开启）
- **旋钮**：单块上弧形旋钮上下拖动调参；拖动排序与调参互不干扰
- **类型下拉（胶囊形）**：点击展开列表，**鼠标悬停任意效果名可查看复刻原型单块的矢量肖像、复刻信息、风格提示与参数清单**
- **AMP 单块**：GAIN/VOLUME/BASS/MIDDLE/TREBLE/PRESENCE 面板旋钮（实时控制，实验性）；BASS 地址被引擎单字节保护，只读显示
- **FV**：表情踏板为实时数据，无参数地址（官方 BTS 同样不可调），常开显示
- **AMP 并行分支**：顶部勾选后 AMP 段走 div 支路
- 新排列被引擎验证通过会记入 `grammar_kb.json` 语法库

### 2. FX1 / FX2 按类型参数（本轮新逆向）
从 BTS APK 地址表逆向了全部 FX 类型的参数地址（每类型 1-33 个参数），随类型切换自动出现对应旋钮：
- 26 个常规类型 + 6 个 WAH 变体（CRY/VO/FAT/LIGHT/7STRING/RESO 复用 SUBWAH 段）各有完整参数
- PHASER 90E（SCRIPT/SPEED）与 FLANGER 117E（MANUAL/WIDTH/SPEED/REGEN）已从 EVH 段精确拆分
- 4 个隐藏效果（33-36）参数地址未知，仅类型切换
- 高级面板内显示当前类型全参数滑杆 + 枚举参数的中文下拉（如压缩类型/相位级数/元音）

### 3. 四档出厂链型（高级面板内一键切换）
默认链 / 延迟后置 / 并行分支 / Q1 变体；另附「原始 blob 直写」（20 字节 hex）供拓扑实验。

### 4. 效果总表（8 段）
| 段 | 可装效果 |
|---|---|
| BOOSTER | 23 种失真/过载 + 3 种 WAH（含 HM-2、MT-2、T-SCREAM、CENTA OD 复刻） |
| FX1 / FX2 | 各 37 种（33 常规 + **4 个隐藏效果**：33 TONE MODIFY / 34 SUB DELAY / 35 OVERTONE / 36 FEEDBACKER） |
| DELAY / DELAY2 | 7+12 种延迟（含 SDE-3000、TAPE ECHO、混响混装） |
| REVERB | 5 种混响 |
| AMP / EQ / NS | 音箱面板 / 均衡 / 降噪 |

### 5. 预设音色（8 个）
玻璃清音·泛音海 / 布鲁斯酒吧 / 英伦独立·合唱墙 / 瑞典死亡·链锯 / 后摇音海·双延迟 / 独奏英雄·和声啸叫 / Funk 鸡叫 / 氛围神器·慢起音墙。

## 安全须知

- 链序、效果参数写入**临时（编辑中）音色**——与官方 BTS 拖滑块同一通道，**断电/重连 BTS 即还原**
- AMP 面板旋钮写的是 System 区实时状态（等同转动面板旋钮）；转动实体旋钮后会被旋钮本身覆盖，断电恢复通道预设
- 全程不碰固件，零砖机风险

## 文件

| 文件 | 说明 |
|---|---|
| `ktn_studio.py` | 后端：HTTP + BLE 协议层 + 链序编码器 v2（8 块，`encode_order`/`decode_blob` 独立可引用） |
| `static/` | 前端：多行 pedalboard UI（SVG 旋钮 / 脚踏开关 / 自定义下拉 / 悬停卡片） |
| `static/art.js` | 原块矢量肖像库（90+ 型号，外形/配色/铭牌手绘风格化） |
| `effects_db.json` | 效果资料库（复刻原型/风格/提示，可自行扩充） |
| `address_map.json` | BTS APK 参数地址表结构化解析（FX1/FX2 按类型参数真源） |
| `grammar_kb.json` | 链序语法库：引擎验证通过的排列自动累积 |

## 技术备忘

- 协议：`F0 41 00 00000050 [11查询/12写入] 地址×4 数据… 校验 F7`，校验=`(128-Σ)&0x7F`
- 两个地址空间：**System**（基址 `0x00000000`，AMP 面板 GAIN=0x421… 含 KATANA 实时旋钮）与 **Patch/Temporary**（`0x60000000`，FX/EQ/NS/链序）；用户音色槽 `0x10000000` 起
- 链序：`0x60000720` 直写 20 字节；语法 `11 [0f 05] 头块 A(至FV) [04 01] B TAIL`，块字节 booster=0f/fx1=05/amp=02/ns=0d/fv=0c/dly=07/fx2=06/rev=09；REV 移动时从 TAIL 去除 09 进链中（引擎已验证）
- 坑：System 区 0x423(BASS) 单字节读写均被引擎拒绝，区域读 0x420×10 正常
- 逆向过程与完整证据链：`D:\Coding\katana-air\研究报告-可行性评估.md`
