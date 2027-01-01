# KTN Studio —— BOSS KATANA-AIR 效果器板

基于 BLE MIDI 协议逆向（Model ID `00000050`）的 KATANA-AIR 直控调音软件。
对标 Hotone / BOSS Tone Studio 的**效果器单块（pedalboard）**编辑体验，深色主题，本地运行，无需安装。

![KTN Studio](ktn-icon.ico)

## 启动

**方式一（推荐·下载即用）：独立软件**
到 [Releases](https://github.com/Hanaue1/ktn-studio/releases) 下载 `KTNStudio.exe`（Windows 10/11 64 位，免安装，~36MB），双击即可——自动打开浏览器 `http://127.0.0.1:823x`（端口被占时自动顺延），后台自动搜索并连接音箱，系统托盘留有图标（打开界面 / 退出）。无需 Python；语法库/用户预设等可写数据保存在 exe 同目录，可随 exe 一起备份迁移。 defender SmartScreen 提示时选「仍要运行」（未签名的个人项目）。

**方式二：源码运行**
```
python ktn_studio.py
```

> 依赖：`pip install bleak pystray`（源码方式需要；独立 exe 已内置）
> 蓝牙要求：电脑需支持 BLE（蓝牙 4.0+）；音箱须开机且**未连接手机 BTS App**（连着手机时音箱停止广播，电脑永远扫不到）；若一直搜索不到，先在手机 BTS 里断开连接，或在音箱上重新进入蓝牙模式。

## 适用范围与限制

- 硬件：BOSS KATANA-AIR（一代）；协议对 KATANA-AIR EX / GEN 2 未验证，不保证兼容
- AMP 面板与 FV 音量踏板为物理旋钮/实时踏板，蓝牙不可控（板上是只读回显）；其余 7 个链上单块 + DLY2/EQ 全部可遥控
- 全部写入仅进入临时（编辑中）音色，断电/重连 BTS 即还原，零砖机风险
- Windows 专用（WinRT 蓝牙栈）；macOS/Linux 理论可跑源码（bleak 跨平台），未测试

## 功能

### 1. 效果器板（主界面）
多行 pedalboard 布局，放不下一行自动换行（行尾有转行箭头指示）：

```
IN → [BOOSTER] → [FX1] → ［8 块全部可拖动排序］→ OUT
```

- **拖动单块改变顺序**：7 块（BOOSTER/FX1/AMP/NS/DLY/FX2/REV）自由排序；拖到插入点或目标单块上松手；引擎**回读验证**，不接受的排列自动回弹（FV 因无远程参数不再上板，拖拽时保持其原链位）
  - ⚡ 实验性：BOOSTER/FX1/REV 的移动已在引擎数据层验证通过，音效路由请用耳朵确认
- **脚踏开关**：单块圆形按钮点亮/熄灭（板面与高级面板双向同步）
- **单块悬停介绍**：鼠标停在单块头部（☰/名称/副标）显示该效果器的用途讲解与摆放建议；勾选框「AMP段并行分支(div)」同样悬停有原理说明
- **旋钮**：弧形旋钮上下拖动调参，写设备与面板实时同步；**悬停旋钮显示中文用途说明卡**（作用讲解、范围与当前值、只读原因），60+ 参数有专属讲解
- **类型下拉（胶囊形）**：悬停任意效果名可看**复刻原块矢量肖像、复刻信息、风格提示、参数清单**
- **AMP 单块**：GAIN/VOLUME/BASS/MIDDLE/TREBLE/PRESENCE 为面板旋钮位置的**实时只读回显**——KATANA-AIR 的 AMP 为物理旋钮直控（实测定性：BLE 写入不驱动 DSP，官方 BTS 同样不提供 AMP 面板编辑），请在音箱上调整，板上显示会实时跟随
- **FV**：音量踏板无远程参数（EV-1-WL 无线踏板专属，官方 App 同样不可调），已固定链位不再上板；调总音量用 AMP-VOLUME；双旋钮单块（如 NS）自动左右对称拉开
- **右侧固定串联立架（DLY2 / EQ）**：两单元在引擎链 blob 中无链序块（固定链位），不可拖拽；开关/类型(DLY2)/旋钮全部可正常遥控
- **参数 ≤6 的效果类型板面全显**（与高级面板一致，如 OCTAVE 三旋钮）；7–12 参数自动切换"大方块"样式（270px 宽、旋钮放大与面板一致）；>12（HARMONIST 33 个）保持精选 6 旋钮
- **AMP 并行分支**：顶部勾选后 AMP 段走 div 支路
- 新排列被引擎验证通过自动记入 `grammar_kb.json` 语法库

### 2. 预设音色：音色菜单 → 歌曲（两级，支持自定义保存）
内建 **14 组 44 首**，日系音乐人按其真实设备与音色风格手工捏制：

| 音乐人 | 曲目 |
|---|---|
| ヨルシカ (夜鹿) | **16 首**（だから僕は音楽を辞めた / 言って。/ 春泥棒 / ただ君に晴れ / 夜行 / 花に亡霊 / 雨とカプチーノ / 晴る / 心予報 / 左右盲 / 準透明少年 / 451 / ブループラネット / 犬猿 / 輪廻 / 六等星の夜）——按 n-buna 真实设备（Vemuram Galea / Walrus Mayflower / MP Sweet Honey 类轻中度过载常开）捏制 |
| ずっと真夜中でいいのに。 | 秒針を噛む / あいつら全員同窓会 |
| Ado | うっせぇわ / 新時代 |
| King Gnu | 白日 / 一途 |
| 米津玄師 | KICK BACK / Lemon |
| Official髭男dism | Pretender / Subtitle |
| サカナクション | 新宝島 / ミュージック |
| ONE OK ROCK | Wherever you are / The Beginning |
| ASIAN KUNG-FU GENERATION / the pillows / Vaundy / 羊文学 / back number | 各 1-2 首热门曲 |
| 经典音色 | 玻璃清音等 8 个万能基础音色 |

预设含链序、各段开关/类型/参数（含 FX 按类型动态参数）；切换歌曲自动关停上一首残留段。全部 421 参数点经离线校验（参数名存在 + 值在引擎范围内）。

**自定义预设**（v3.6 新增）：
- 「＋ 另存为预设…」→ 选择音色菜单（内建菜单如经典音色，或「＋ 新建菜单…」自建）→ 命名 → 保存当前单块全部参数/开关/类型与链序
- 使用中预设的卡片会高亮，可直接「⟳ 更新预设」把当前调好的参数覆盖回该预设
- 同名保存会弹窗确认后覆盖；对内建预设的保存属于你的自定义覆盖版（应用时优先你的版本，原内建不变）
- 用户预设存于 `user_presets.json`（与 exe 同目录），可备份/分享
- 保存/应用是同一套参数抓取通道，抓取失败（如设备断连）会明确报错

### 3. FX1 / FX2 按类型参数
从 BTS APK 地址表逆向全部 FX 类型参数地址（384 条）：26 常规类型 + 6 个 WAH 变体 + PHASER 90E / FLANGER 117E 精确拆分。类型切换自动换旋钮与高级面板参数表（枚举参数显示中文下拉）。

### 4. 四档出厂链型 + blob 直写
默认链 / 延迟后置 / 并行分支 / Q1 变体一键切换；高级面板内可 20 字节 hex 直写链序做拓扑实验。

### 5. 效果总表（8 段）
BOOSTER 23 失真 + 3 WAH（含 HM-2 / MT-2 / T-SCREAM / CENTA OD 复刻）· FX1/FX2 各 37（含 4 个隐藏效果：TONE MODIFY / SUB DELAY / OVERTONE / FEEDBACKER）· DELAY 7 + DELAY2 12 · REVERB 5 · AMP / EQ / NS。

## 安全须知

- 所有音色参数写入**临时（编辑中）音色**——与官方 BTS 同一通道，**断电/重连 BTS 即还原**
- AMP 面板旋钮位置只读回显（System 区 0x420 段），不写入；BLE 不影响 AMP 音色（物理旋钮直控）
- 全程不碰固件，零砖机风险

## 文件

| 文件 | 说明 |
|---|---|
| `ktn_studio.py` | 后端：HTTP + BLE 协议层 + 链序编码器 v2 + 两级预设库 + 用户预设存取（`encode_order`/`decode_blob`/`PRESETS`/`capture_preset` 独立可引用） |
| `static/` | 前端：多行 pedalboard UI（SVG 旋钮 / 脚踏开关 / 自定义下拉 / 悬停卡片 / 双向同步） |
| `static/art.js` | 原块矢量肖像库（90+ 型号，外形/配色/铭牌手绘风格化） |
| `effects_db.json` | 效果资料库（复刻原型/风格/提示，可自行扩充） |
| `address_map.json` | BTS APK 参数地址表结构化解析（FX 按类型参数真源） |
| `grammar_kb.json` | 链序语法库：引擎验证排列自动累积 |
| `user_presets.json` | 用户自定义预设（自建菜单 + 内建覆盖版），可备份分享 |

## 技术备忘

- 从源码打包 exe：`pyinstaller --noconfirm --onefile --noconsole --name KTNStudio --icon ktn-icon.ico --collect-all bleak --collect-all winrt --hidden-import pystray._win32 --hidden-import PIL --add-data "static;static" --add-data "address_map.json;." --add-data "effects_db.json;." ktn_studio.py`

- 协议：`F0 41 00 00000050 [11查询/12写入] 地址×4 数据… 校验 F7`，校验=`(128-Σ)&0x7F`
- 两个地址空间：**System**（基址 `0x00000000`，AMP 面板 GAIN=0x421…）与 **Patch/Temporary**（`0x60000000`）；用户音色槽 `0x10000000` 起
- 链序：`0x60000720` 直写 20 字节 blob；块字节 booster=0f/fx1=05/amp=02/ns=0d/fv=0c/dly=07/fx2=06/rev=09；REV 可移入链中
- 坑：System 区 0x423(BASS) 单字节读写被拒，区域读 0x420×10 正常
- 逆向档案：`D:\Coding\katana-air\研究报告-可行性评估.md`（未随仓库发布）
