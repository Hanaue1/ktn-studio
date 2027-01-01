#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
KTN Studio —— BOSS KATANA-AIR 调音台 (深色 Web UI)
====================================================
启动:  python ktn_studio.py     → 自动打开 http://127.0.0.1:8230
说明:  BLE 参数层直控, 不碰固件, 断电即还原官方状态
       需要 bleak:  pip install bleak
"""
import sys, io, os, json, asyncio, threading, time, webbrowser
try:
    _old_stdout = sys.stdout
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
except Exception:
    pass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# ---------------- BLE 协议层 ----------------
MODEL = bytes([0x00, 0x00, 0x00, 0x50]); DEV = 0x00
CH_MIDI = '7772e5db-3868-4112-a1a9-f2669d106bf3'
try:
    from bleak import BleakClient, BleakScanner
    HAS_BLEAK = True
except ImportError:
    HAS_BLEAK = False

def checksum(p): return (128 - sum(p)) & 0x7F

def rol(cmd, addr, payload):
    a = bytes(addr); d = bytes(payload)
    return bytes([0xF0, 0x41, DEV]) + MODEL + bytes([cmd]) + a + d + bytes([checksum(a + d)]) + bytes([0xF7])

def midi_wrap(msg):
    t = int(time.time() * 1000) & 0x7F
    payload = msg[1:-1]
    if not payload:
        return [bytes([0x80 | t, 0x80 | t, 0xF0, 0x80 | t, 0xF7])]
    out, first, i, chunk = [], True, 0, 17
    while True:
        part = payload[i:i+chunk]; i += chunk
        last = i >= len(payload)
        pkt = bytearray([0x80 | t, 0x80 | t])
        if first: pkt.append(0xF0); first = False
        pkt += part
        if last: pkt += bytes([0x80 | t, 0xF7])
        out.append(bytes(pkt))
        if last: return out

class FrameAsm:
    def __init__(self): self.buf = bytearray(); self.in_syx = False
    def feed(self, d):
        frames = []
        i = 1 if (d and d[0] & 0x80) else 0
        while i < len(d):
            b = d[i]; nxt = d[i+1] if i+1 < len(d) else None
            if self.in_syx:
                if b == 0xF7:
                    frames.append(bytes([0xF0]) + bytes(self.buf)); self.buf = bytearray(); self.in_syx = False; i += 1; continue
                if b < 0x80:
                    while i < len(d) and d[i] < 0x80: self.buf.append(d[i]); i += 1
                    continue
                if nxt is not None and (nxt & 0x80): i += 1; continue
                i += 1; continue
            if (b & 0x80) and nxt is not None and (nxt & 0x80) and b != 0xF7: i += 1; continue
            if b == 0xF0: self.in_syx = True; i += 1; continue
            if b >= 0x80: i += 1; i += 2 if (b < 0xC0 or b >= 0xE0) else 1; continue
            i += 1
        return frames

def parse(frame):
    if frame and frame[-1] == 0xF7: frame = frame[:-1]
    if len(frame) < 12 or frame[1] != 0x41: return None
    return {'cmd': frame[7], 'addr': frame[8:12], 'data': frame[12:-1], 'ok': checksum(frame[8:-1]) == frame[-1]}

# ---------------- 设备会话 ----------------
def midi_addr(addr):
    """32位地址 → 4 字节 SysEx (大端, 各字节 ≤0x7F)。
    v3.0 起旧版曾硬编码首字节 0x60 (Patch 基址), 对 System 0x0000xxxx 与命令区 0x7Fxxxxxx 全部错位——
    调音器 RUNNING_MODE(0x7F000002) 实写进 Patch 0x60000002, 调音模式从未开启 (v3.21 修复)"""
    return [(addr >> 24) & 0x7F, (addr >> 16) & 0x7F, (addr >> 8) & 0x7F, addr & 0x7F]

class Device:
    def __init__(self):
        self.loop = None; self.client = None; self.fq = None
        self.connected = False; self.status = '未连接'; self.mac = None
        self.hb_task = None   # 保活心跳任务 (设备 ~30-60s 无主机活动会结束编辑器会话)
        self.tuner = None   # 调音器实时数据 {note, pitch(0~10000, 5000=准), just}

    async def connect(self, mac=None):
        if not HAS_BLEAK:
            self.status = '缺少 bleak 库: pip install bleak'; return False
        try:
            if mac is None:
                mac = None
                await asyncio.sleep(0.3)  # WinRT 栈冷却
                # 持续扫描 + 回调实时匹配: KATANA-AIR 的 BLE-MIDI 广播常不进 discover 缓存
                found = asyncio.Event()
                hit = {}
                def _on_dev(d, _adv=None):
                    n = (d.name or '') if hasattr(d, 'name') else (getattr(_adv, 'local_name', None) or '')
                    nu = (n or '').upper()
                    if mac is None and n and 'KATANA' in nu and 'MIDI' in nu:
                        hit['mac'] = d.address; found.set()
                import warnings
                scanner = BleakScanner(detection_callback=_on_dev)
                await scanner.start()
                try:
                    for _ in range(80):   # 最多等 16s
                        await asyncio.sleep(0.2)
                        if found.is_set(): break
                    await scanner.stop()
                finally:
                    try: await scanner.stop()
                    except Exception: pass
                # 回退: 扫描结果里再找一遍 (含不带 MIDI 后缀的); 同时记录周边设备供前端诊断
                if 'mac' not in hit:
                    devs = await BleakScanner.discover(timeout=6)
                    seen = []
                    for d in devs:
                        if d.name:
                            seen.append(d.name[:24])
                            if 'KATANA' in d.name.upper() and 'MIDI' in d.name.upper() and 'mac' not in hit:
                                hit['mac'] = d.address
                    self.scan_seen = seen[:14]
                    if 'mac' not in hit:
                        for d in devs:
                            if d.name and 'KATANA' in d.name.upper():
                                hit['mac'] = d.address; break
                if 'mac' not in hit:
                    n = len(getattr(self, 'scan_seen', []))
                    self.status = ('未找到 KATANA-AIR 广播 (周边可见 %d 个蓝牙设备)。'
                                   '看音箱面板 BLUETOOTH 指示灯: 亮=已被手机 BTS 占用(请在手机断开再等几秒); 灭=蓝牙待机(按面板 BLUETOOTH 键唤醒)' % n) if n else \
                                  '未找到 KATANA-AIR: 蓝牙几乎扫不到任何设备, 请检查电脑蓝牙已开启'
                    return False
                mac = hit['mac']
            self.mac = mac
            # 连接重试 (WinRT 偶发 E_ABORT)
            last = None
            for attempt in range(3):
                try:
                    self.client = BleakClient(mac, timeout=15.0)
                    await self.client.connect()
                    break
                except Exception as e:
                    last = e
                    await asyncio.sleep(1.2)
            else:
                raise last or RuntimeError('connect failed')
            self.asm = FrameAsm()
            self.fq = asyncio.Queue()
            await self.client.start_notify(CH_MIDI, self._on_rx)
            await self._send(rol(0x12, [0x7F, 0, 0, 1], [0x01]))
            await asyncio.sleep(0.3)
            ok = await self.rq(0x60000000, 0x10, wait=0.5)
            if ok is None:
                await self._send(rol(0x12, [0x7F, 0, 0, 1], [0x01]))
                await asyncio.sleep(0.5)
                ok = await self.rq(0x60000000, 0x10, wait=0.6)
                if ok is None:
                    self.status = '已连接但设备无应答'; return False
            self.connected = True
            self.status = '已连接 %s' % mac
            if self.hb_task: self.hb_task.cancel()
            self.hb_task = asyncio.ensure_future(self._heartbeat())
            return True
        except Exception as e:
            self.connected = False
            self.status = '连接失败: %s' % str(e)[:80]
            return False

    async def _heartbeat(self):
        """主机保活心跳: 设备端约 30~60s 无主机活动会静默结束编辑器会话 (TUNER 推送断流,
        实测开启调音后 ~40s 推送停止)。BTS App connection_monitor 每 10s 发 Identity Request, 照抄"""
        while True:
            await asyncio.sleep(10)
            try:
                if not self.client or not self.client.is_connected:
                    break
                await self._send(bytes([0xF0, 0x7E, 0x7F, 0x06, 0x01, 0xF7]))   # Universal Device Inquiry
            except Exception:
                pass   # 心跳失败不伤主流程, 下轮再试 (设备会回 Identity Reply 进 fq, 会被后续 rq 清掉)

    def _on_rx(self, s, d):
        for f in self.asm.feed(bytes(d)):
            # 调音器实时推动帧: addr 0x7F000300, 6 字节 [note, pitch4(nibble), just] (BTS tuner_controller 逆向)
            try:
                if len(f) >= 18 and f[1] == 0x41 and bytes(f[8:12]) == bytes([0x7F, 0x00, 0x03, 0x00]):
                    dd = bytes(f[12:-1])
                    if len(dd) >= 6:
                        self.tuner = {'note': dd[0], 'just': dd[5] == 1,
                                      'pitch': ((dd[1] & 0x0F) << 12) | ((dd[2] & 0x0F) << 8) | ((dd[3] & 0x0F) << 4) | (dd[4] & 0x0F),
                                      'ts': time.time()}
                    continue
            except Exception:
                pass
            self.fq.put_nowait(f)

    async def _send(self, msg):
        if not self.client or not self.client.is_connected:
            self.connected = False
            self.status = '连接已断开'
            raise RuntimeError('设备未连接')
        for p in midi_wrap(msg):
            try:
                await self.client.write_gatt_char(CH_MIDI, p, response=False)
            except Exception:
                await asyncio.sleep(0.06)
                await self.client.write_gatt_char(CH_MIDI, p, response=True)

    async def rq(self, addr, size, wait=0.4, tries=3):
        if self.fq is None or not self.client or not self.client.is_connected:
            raise RuntimeError('设备未连接')
        a = midi_addr(addr)
        sz = [0, 0, (size >> 8) & 0x7F, size & 0x7F]
        for _ in range(tries):
            while not self.fq.empty():
                try: self.fq.get_nowait()
                except asyncio.QueueEmpty: break
            await self._send(rol(0x11, a, sz))
            t0 = time.time()
            while time.time() - t0 < wait:
                try:
                    f = await asyncio.wait_for(self.fq.get(), timeout=0.05)
                    r = parse(f)
                    if r and r['cmd'] == 0x12 and bytes(r['addr']) == bytes(a):
                        return r['data']
                except asyncio.TimeoutError:
                    pass
        return None

    async def wr(self, addr, data):
        await self._send(rol(0x12, midi_addr(addr), list(data)))

DEV_ = Device()
CONNECT_LOCK = asyncio.Lock()   # 连接/扫描串行化: WinRT 下双扫描互扰会导致一直找不到设备

# ---------------- 参数模型 (raw = 显示值 - min) ----------------
CHAIN_BLOBS = {
    'default': ('出厂默认: 延迟在音箱前(重复音染色)', bytes([0x11,0x0f,0x05,0x07,0x06,0x02,0x0d,0x0c,0x04,0x01,0x08,0x09,0x0e,0x12,0x00,0x03,0x0b,0x0a,0x13,0x10])),
    'late':    ('延迟后置: 重复音干净(Loop 接法)',     bytes([0x11,0x0f,0x05,0x02,0x0d,0x0c,0x04,0x01,0x07,0x06,0x08,0x09,0x0e,0x12,0x00,0x03,0x0b,0x0a,0x13,0x10])),
    'div':     ('并行分支: 音箱段走支路',               bytes([0x11,0x0f,0x05,0x04,0x02,0x0d,0x0c,0x01,0x07,0x06,0x08,0x09,0x0e,0x12,0x00,0x03,0x0b,0x0a,0x13,0x10])),
    'q1':      ('出厂 Q1 槽链型(另类排序)',             bytes([0x05,0x00,0x0b,0x0f,0x01,0x11,0x02,0x0d,0x12,0x03,0x0e,0x13,0x04,0x0c,0x06,0x07,0x08,0x0a,0x09,0x10])),
}

P = lambda n, a, mn, mx, tag=None: {'name': n, 'addr': a, 'min': mn, 'max': mx, 'tag': tag}
BASE_PATCH = 0x60000000
BASE_SYS = 0x00000000
SECTIONS = {
    'booster': {'title': 'BOOSTER · 前级过载', 'sw': 0x030, 'type': 0x031, 'types': 'booster', 'params': [
        P('DRIVE', 0x032, 0, 120), P('BOTTOM', 0x033, -50, 50), P('TONE', 0x034, -50, 50),
        P('SOLO', 0x035, 0, 1), P('SOLO LEVEL', 0x036, 0, 100),
        P('EFFECT LEVEL', 0x037, 0, 100), P('DIRECT MIX', 0x038, 0, 100)]},
    'fx1': {'title': 'FX1 · MOD 效果', 'sw': 0x140, 'type': 0x141, 'types': 'fx', 'params': [], 'dynamic': True},
    'fx2': {'title': 'FX2 · 第二 MOD 效果', 'sw': 0x34C, 'type': 0x34D, 'types': 'fx', 'params': [], 'dynamic': True},
    'amp': {'title': 'AMP · 音箱面板(实时)', 'sw': None, 'type': None, 'types': None, 'base': BASE_SYS, 'sys': True, 'params': [
        P('GAIN', 0x421, 0, 100), P('VOLUME', 0x422, 0, 100), P('BASS', 0x423, 0, 100),
        P('MIDDLE', 0x424, 0, 100), P('TREBLE', 0x425, 0, 100), P('PRESENCE', 0x426, 0, 100)]},
    'delay': {'title': 'DELAY · 延迟', 'sw': 0x560, 'type': 0x561, 'types': 'delay', 'params': [
        P('TIME', 0x562, 0, 2000, 'two7'), P('FEEDBACK', 0x564, 0, 100), P('HIGH CUT', 0x565, 0, 14),
        P('EFFECT LEVEL', 0x566, 0, 120), P('DIRECT MIX', 0x567, 0, 100)]},
    'reverb': {'title': 'REVERB · 混响', 'sw': 0x610, 'type': 0x611, 'types': 'reverb', 'params': [
        P('TIME', 0x612, 0, 100), P('DENSITY', 0x617, 0, 10),
        P('EFFECT LEVEL', 0x618, 0, 100), P('DIRECT MIX', 0x619, 0, 100)]},
    'delay2': {'title': 'DELAY2 · 第二延迟(可装混响)', 'sw': 0x104E, 'type': 0x104F, 'types': 'dly2', 'params': [
        P('TIME', 0x1050, 0, 2000, 'two7'), P('FEEDBACK', 0x1052, 0, 100),
        P('EFFECT LEVEL', 0x1054, 0, 120), P('DIRECT MIX', 0x1055, 0, 100)]},
    'eq': {'title': 'EQ · 均衡', 'sw': 0x130, 'type': None, 'types': None, 'params': [
        P('LOW GAIN', 0x132, -20, 20), P('LOW-MID GAIN', 0x135, -20, 20),
        P('HIGH-MID GAIN', 0x138, -20, 20), P('HIGH GAIN', 0x139, -20, 20), P('LEVEL', 0x13B, -20, 20)]},
    'ns': {'title': 'NS · 降噪', 'sw': 0x663, 'type': None, 'types': None, 'params': [
        P('THRESHOLD', 0x664, 0, 100), P('RELEASE', 0x665, 0, 100)]},
}

def sec_base(sec):
    return sec.get('base', BASE_PATCH)

# AMP 面板 0x420-0x426 实测定性: 该区是物理旋钮位置回显(手转旋钮回读即变, BLE 写入回读虽跟随但音色不变化,
# 且官方 BTS for KATANA-AIR 不提供 AMP 面板编辑; AIR 的 AMP 为物理旋钮直控), 全段只读不误导致虚假可控
SECTIONS['amp']['region'] = (0x420, 10)
SECTIONS['amp']['params'] = [dict(p, ro=True) for p in SECTIONS['amp']['params']]

# ---- FX 按类型参数表 (从 BTS address_map 解析) ----
# 类型 id → 参数段 token; 33-36 隐藏效果参数地址未知
TYPE_TOKEN = {i: t for i, t in enumerate(
    ['TWAH', 'AWAH', 'SUBWAH', 'ADCOMP', 'LIMITER', 'GEQ', 'PEQ', 'GTRSIM', 'SLOWGEAR', 'WAVESYN',
     'OCTAVE', 'PITCHSHIFT', 'HARMONIST', 'ACPROCESS', 'PHASER', 'FLANGER', 'TREMOLO', 'ROTARY', 'UNI',
     'SLICER', 'VIBRATO', 'RINGMOD', 'HUMANIZER', '2x2CHORUS', 'ACSIM', 'PH90E', 'FL117E'])}
for _i in range(27, 33):
    TYPE_TOKEN[_i] = 'SUBWAH'   # CRY/VO/FAT/LIGHT/7STRING/RESO WAH 复用 SUBWAH 段
HIDDEN_FX = {33: 'TONE MODIFY', 34: 'SUB DELAY', 35: 'OVERTONE', 36: 'FEEDBACKER'}

# ---- 路径: 开发模式用源码目录; PyInstaller 打包后资源在 _MEIPASS, 可写数据在 exe 旁 ----
IS_FROZEN = bool(getattr(sys, 'frozen', False))
ROOT = os.path.dirname(sys.executable) if IS_FROZEN else os.path.dirname(os.path.abspath(__file__))
RES = getattr(sys, '_MEIPASS', None) or ROOT

def _build_fx_tables():
    am = json.load(open(os.path.join(RES, 'address_map.json'), encoding='utf-8'))
    tables = {}
    for sid in ('fx1', 'fx2'):
        per = {}
        for it in am[sid.upper()]:
            parts = it['key'].split('_')
            tok, nm = parts[2], it['name']
            if tok in ('SW', 'FXTYPE') or not nm:
                continue
            per.setdefault(tok, []).append({'name': nm, 'addr': it['addr'], 'min': it['min'], 'max': it['max'],
                                            'big': it['size'] == 'INTEGER2x7'})
        tables[sid] = per
    # EVH 段按地址拆成 PH90E (SCRIPT+SPEED) 与 FL117E (MANUAL/WIDTH/SPEED/REGEN)
    for sid in ('fx1', 'fx2'):
        evh = tables[sid].pop('EVH', [])
        evh.sort(key=lambda x: x['addr'])
        tables[sid]['PH90E'] = evh[:2]
        tables[sid]['FL117E'] = evh[2:]
    return tables

FX_TABLES = _build_fx_tables()

def fx_params(sid, type_idx):
    tok = TYPE_TOKEN.get(type_idx)
    if tok is None:
        return []
    return FX_TABLES[sid].get(tok, [])

ENUM_OPTS = {
    'TWAH': {'MODE': ['DOWN', 'UP']},
    'AWAH': {'MODE': ['DOWN', 'UP']},
    'SUBWAH': {'TYPE': ['CRY WAH', 'VO WAH', 'FAT WAH', 'LIGHT WAH', '7STRING WAH', 'RESO WAH']},
    'ADCOMP': {'TYPE': ['BOSS COMP', 'HI-BAND', 'LIGHT', 'D-COMP', 'ORANGE', 'FAT', 'MILD']},
    'LIMITER': {'TYPE': ['BOSS LIMITER', 'RACK 160D', 'VTG RACK U']},
    'GTRSIM': {'TYPE': ['S→H', 'H→S', 'H→半音', 'S→HOLLOW', 'H→HOLLOW', 'S→AC', 'H→AC', 'PIEZO→AC']},
    'WAVESYN': {'WAVE': ['SAW', 'SQUARE']},
    'PITCHSHIFT': {'VOICE': ['1VOICE', '2VOICE']},
    'HARMONIST': {'VOICE': ['1VOICE', '2VOICE']},
    'ACPROCESS': {'TYPE': ['SMALL', 'MEDIUM', 'BRIGHT', 'POWER']},
    'PHASER': {'TYPE': ['4STAGE', '8STAGE', '12STAGE', 'BiPHASE']},
    'RINGMOD': {'MODE': ['NORMAL', 'INTELLIGENT']},
    'HUMANIZER': {'MODE': ['PICKING', 'AUTO'], 'VOWEL1': ['A', 'E', 'I', 'O', 'U'], 'VOWEL2': ['A', 'E', 'I', 'O', 'U']},
    'PH90E': {'SCRIPT': ['BLOCK', 'SCRIPT']},
}
CHAIN_ADDR = 0x60000720
NAME_ADDR = 0x60000000

# ---- 链序编码器 v2 (8 块全部可动; 20字节blob, 引擎回读验证) ----
# blob = 11 [0f 05] HEAD… A(至FV) [04|01] B TAIL(含rev = 固定尾; rev被移动时从TAIL去除)
BLOCK_BYTE = {'booster': 0x0F, 'fx1': 0x05, 'amp': 0x02, 'ns': 0x0D, 'fv': 0x0C, 'dly': 0x07, 'fx2': 0x06, 'rev': 0x09}
BLOCK_NAME = {v: k for k, v in BLOCK_BYTE.items()}
ALL8 = sorted(BLOCK_BYTE)
TAILNODES = [0x08, 0x09, 0x0E, 0x12, 0x00, 0x03, 0x0B, 0x0A, 0x13, 0x10]
KB_PATH = os.path.join(ROOT, 'grammar_kb.json')

def encode_order(order, branch=False):
    """order: 8 块完整排列 [booster,fx1,amp,ns,fv,dly,fx2,rev]"""
    if sorted(order) != ALL8:
        return None
    head = [0x11]
    seq = list(order)
    if seq[0] == 'booster' and seq[1] == 'fx1':
        head += [0x0F, 0x05]
        seq = seq[2:]
    rev_in_tail = seq[-1] == 'rev'
    if rev_in_tail:
        seq = seq[:-1]
    L = [BLOCK_BYTE[x] for x in seq]
    cut = L.index(0x0C) + 1 if 0x0C in L else len(L)
    A, B = L[:cut], L[cut:]
    if branch:
        blob = head + [0x04] + A + [0x01] + B
    else:
        blob = head + A + [0x04, 0x01] + B
    tail = [t for t in TAILNODES if not (t == 0x09 and not rev_in_tail)]
    blob += tail
    return blob if len(blob) == 20 else None

def decode_blob(blob20):
    """20字节 blob → (order8, branch); 无法解析返回 (None, None)"""
    b = list(blob20)
    if len(b) < 20 or b[0] != 0x11:
        return None, None
    i, head = 1, []
    while i < 20 and b[i] in (0x0F, 0x05):
        head.append(BLOCK_NAME[b[i]])
        i += 1
    if i >= 20:
        return None, None
    if b[i] == 0x04:
        branch = True
        try:
            j = b.index(0x01, i)
        except ValueError:
            return None, None
        A, rest = b[i + 1:j], b[j + 1:]
    else:
        branch = False
        k = i
        while k < 20 and not (b[k] == 0x04 and k + 1 < 20 and b[k + 1] == 0x01):
            k += 1
        if k >= 20:
            return None, None
        A, rest = b[i:k], b[k + 2:]
    seq = head + [BLOCK_NAME[x] for x in A if x in BLOCK_NAME]
    for x in rest:
        if x in BLOCK_NAME:
            seq.append(BLOCK_NAME[x])
        else:
            break
    if 'rev' not in seq:
        seq.append('rev')
    if sorted(seq) != ALL8:
        return None, None
    return seq, branch

def kb_load():
    try: return json.load(open(KB_PATH, encoding='utf-8'))
    except Exception: return {'verified': []}

def kb_save(e):
    kb = kb_load()
    entry = {'order': e['order'], 'branch': e.get('branch', False), 'blob': e['blob'], 'ts': time.strftime('%Y-%m-%d %H:%M:%S')}
    kb['verified'] = [v for v in kb['verified'] if not (v['order'] == entry['order'] and v['branch'] == entry['branch'])]
    kb['verified'].append(entry)
    json.dump(kb, open(KB_PATH, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---------------- 预设 (音乐人 → 歌曲 两级结构) ----------------
def _PB(chain, booster=None, fx1=None, fx2=None, delay=None, delay2=None, reverb=None, ns=None, eq=None):
    p = {'chain': chain}
    for k, v in dict(booster=booster, fx1=fx1, fx2=fx2, delay=delay, delay2=delay2, reverb=reverb, ns=ns, eq=eq).items():
        if v is not None:
            p[k] = v
    return p

PRESETS = {  # {音乐人: {歌曲: preset}}
'经典音色': {
    '玻璃清音 · 泛音海': _PB('late', fx1={'sw': 1, 'type': 33},
        delay={'sw': 1, 'type': 5, 'p': {'TIME': 480, 'FEEDBACK': 35, 'EFFECT LEVEL': 45}},
        reverb={'sw': 1, 'type': 4, 'p': {'TIME': 60, 'EFFECT LEVEL': 40}}, ns={'sw': 0}),
    '布鲁斯酒吧': _PB('default', booster={'sw': 1, 'type': 10, 'p': {'DRIVE': 45, 'TONE': 10, 'EFFECT LEVEL': 55}},
        fx1={'sw': 1, 'type': 3}, delay={'sw': 1, 'type': 1, 'p': {'TIME': 350, 'FEEDBACK': 20, 'EFFECT LEVEL': 25}},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 30, 'EFFECT LEVEL': 30}}, ns={'sw': 0}),
    '英伦独立 · 合唱墙': _PB('late', booster={'sw': 1, 'type': 14, 'p': {'DRIVE': 60, 'TONE': 5, 'EFFECT LEVEL': 60}},
        fx1={'sw': 1, 'type': 23}, delay={'sw': 1, 'type': 5, 'p': {'TIME': 420, 'FEEDBACK': 40, 'EFFECT LEVEL': 40}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 55, 'EFFECT LEVEL': 45}}),
    '瑞典死亡 · 链锯': _PB('default', booster={'sw': 1, 'type': 20, 'p': {'DRIVE': 100, 'TONE': 45, 'EFFECT LEVEL': 70}},
        fx1={'sw': 0}, delay={'sw': 0}, reverb={'sw': 0}, ns={'sw': 1, 'p': {'THRESHOLD': 55, 'RELEASE': 30}}),
    '后摇音海 · 双延迟': _PB('late', fx1={'sw': 1, 'type': 25},
        delay={'sw': 1, 'type': 5, 'p': {'TIME': 560, 'FEEDBACK': 55, 'EFFECT LEVEL': 55}},
        delay2={'sw': 1, 'type': 6, 'p': {'TIME': 840, 'FEEDBACK': 40, 'EFFECT LEVEL': 40}},
        reverb={'sw': 1, 'type': 4, 'p': {'TIME': 85, 'DENSITY': 8, 'EFFECT LEVEL': 50}}),
    '独奏英雄 · 和声啸叫': _PB('late', booster={'sw': 1, 'type': 11, 'p': {'DRIVE': 70, 'TONE': 15, 'EFFECT LEVEL': 65}},
        fx1={'sw': 1, 'type': 12}, delay={'sw': 1, 'type': 5, 'p': {'TIME': 450, 'FEEDBACK': 30, 'EFFECT LEVEL': 35}},
        reverb={'sw': 1, 'type': 2, 'p': {'TIME': 35, 'EFFECT LEVEL': 30}}),
    'Funk 鸡叫': _PB('default', fx1={'sw': 1, 'type': 1}, delay={'sw': 0},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 20, 'EFFECT LEVEL': 20}}),
    '氛围神器 · 慢起音墙': _PB('late', fx1={'sw': 1, 'type': 8},
        delay={'sw': 1, 'type': 4, 'p': {'TIME': 700, 'FEEDBACK': 60, 'EFFECT LEVEL': 50}},
        reverb={'sw': 1, 'type': 4, 'p': {'TIME': 90, 'DENSITY': 9, 'EFFECT LEVEL': 55}}),
},
'ヨルシカ (夜鹿)': {
    'だから僕は音楽を辞めた': _PB('late', booster={'sw': 1, 'type': 4, 'p': {'DRIVE': 45, 'TONE': 10, 'EFFECT LEVEL': 60}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW RATE': 45, 'LOW DEPTH': 12, 'HIGH DEPTH': 14, 'HIGH LEVEL': 42}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 400, 'FEEDBACK': 15, 'EFFECT LEVEL': 20}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 55, 'EFFECT LEVEL': 32}}, ns={'sw': 1, 'p': {'THRESHOLD': 30, 'RELEASE': 18}}),
    '言って。': _PB('late', booster={'sw': 1, 'type': 5, 'p': {'DRIVE': 32, 'TONE': 5, 'EFFECT LEVEL': 58}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 10, 'HIGH DEPTH': 12, 'HIGH LEVEL': 38}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 480, 'FEEDBACK': 18, 'EFFECT LEVEL': 24}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 70, 'EFFECT LEVEL': 38}}, ns={'sw': 1, 'p': {'THRESHOLD': 28, 'RELEASE': 18}}),
    '春泥棒': _PB('late', booster={'sw': 1, 'type': 4, 'p': {'DRIVE': 44, 'TONE': 12, 'EFFECT LEVEL': 60}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW RATE': 42, 'LOW DEPTH': 13, 'HIGH DEPTH': 15, 'HIGH LEVEL': 42}},
        delay={'sw': 1, 'type': 5, 'p': {'TIME': 430, 'FEEDBACK': 22, 'EFFECT LEVEL': 26}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 60, 'EFFECT LEVEL': 32}}, ns={'sw': 1, 'p': {'THRESHOLD': 30, 'RELEASE': 18}}),
    'ただ君に晴れ': _PB('late', booster={'sw': 1, 'type': 5, 'p': {'DRIVE': 28, 'TONE': 8, 'EFFECT LEVEL': 55}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 10, 'HIGH DEPTH': 12, 'HIGH LEVEL': 38}},
        delay={'sw': 1, 'type': 1, 'p': {'TIME': 320, 'FEEDBACK': 12, 'EFFECT LEVEL': 18}},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 28, 'EFFECT LEVEL': 24}}, ns={'sw': 1, 'p': {'THRESHOLD': 28, 'RELEASE': 18}}),
    '夜行': _PB('late', booster={'sw': 1, 'type': 4, 'p': {'DRIVE': 40, 'TONE': 6, 'EFFECT LEVEL': 58}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 10, 'HIGH DEPTH': 12, 'HIGH LEVEL': 40}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 450, 'FEEDBACK': 20, 'EFFECT LEVEL': 24}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 55, 'EFFECT LEVEL': 30}}, ns={'sw': 1, 'p': {'THRESHOLD': 28, 'RELEASE': 18}}),
    '花に亡霊': _PB('late', booster={'sw': 1, 'type': 5, 'p': {'DRIVE': 30, 'TONE': 5, 'EFFECT LEVEL': 56}},
        fx1={'sw': 1, 'type': 8, 'p': {'SENS': 40, 'RISE TIME': 32, 'LEVEL': 42}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 600, 'FEEDBACK': 22, 'EFFECT LEVEL': 30}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 70, 'EFFECT LEVEL': 38}}, ns={'sw': 1, 'p': {'THRESHOLD': 28, 'RELEASE': 18}}),
    '雨とカプチーノ': _PB('late', booster={'sw': 1, 'type': 5, 'p': {'DRIVE': 25, 'TONE': 0, 'EFFECT LEVEL': 55}},
        fx1={'sw': 1, 'type': 3, 'p': {'SUSTAIN': 38, 'ATTACK': 55, 'TONE': 8, 'LEVEL': 60}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 280, 'FEEDBACK': 10, 'EFFECT LEVEL': 15}},
        reverb={'sw': 1, 'type': 2, 'p': {'TIME': 35, 'EFFECT LEVEL': 28}}, ns={'sw': 0}),
    '晴る': _PB('late', booster={'sw': 1, 'type': 4, 'p': {'DRIVE': 38, 'TONE': 15, 'EFFECT LEVEL': 58}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 10, 'HIGH DEPTH': 11, 'HIGH LEVEL': 38}},
        delay={'sw': 1, 'type': 2, 'p': {'TIME': 350, 'FEEDBACK': 14, 'EFFECT LEVEL': 18}},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 30, 'EFFECT LEVEL': 24}}, ns={'sw': 1, 'p': {'THRESHOLD': 28, 'RELEASE': 18}}),
    '心予報': _PB('late', booster={'sw': 1, 'type': 5, 'p': {'DRIVE': 30, 'TONE': 6, 'EFFECT LEVEL': 55}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 10, 'HIGH LEVEL': 36}},
        delay={'sw': 1, 'type': 1, 'p': {'TIME': 300, 'FEEDBACK': 10, 'EFFECT LEVEL': 16}},
        reverb={'sw': 1, 'type': 2, 'p': {'TIME': 40, 'EFFECT LEVEL': 26}}, ns={'sw': 0}),
    '左右盲': _PB('late', booster={'sw': 1, 'type': 5, 'p': {'DRIVE': 26, 'TONE': 0, 'EFFECT LEVEL': 55}},
        fx1={'sw': 1, 'type': 8, 'p': {'SENS': 38, 'RISE TIME': 28, 'LEVEL': 40}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 550, 'FEEDBACK': 22, 'EFFECT LEVEL': 28}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 65, 'EFFECT LEVEL': 36}}, ns={'sw': 1, 'p': {'THRESHOLD': 28, 'RELEASE': 18}}),
    '準透明少年': _PB('default', booster={'sw': 1, 'type': 9, 'p': {'DRIVE': 55, 'TONE': 8, 'EFFECT LEVEL': 60}},
        fx1={'sw': 1, 'type': 15, 'p': {'RATE': 30, 'DEPTH': 15, 'EFFECT LEVEL': 28}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 300, 'FEEDBACK': 12, 'EFFECT LEVEL': 16}},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 22, 'EFFECT LEVEL': 20}}, ns={'sw': 1, 'p': {'THRESHOLD': 35, 'RELEASE': 20}}),
    '451': _PB('default', booster={'sw': 1, 'type': 10, 'p': {'DRIVE': 50, 'TONE': 10, 'EFFECT LEVEL': 60}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 8, 'HIGH LEVEL': 34}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 350, 'FEEDBACK': 15, 'EFFECT LEVEL': 18}},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 25, 'EFFECT LEVEL': 22}}, ns={'sw': 1, 'p': {'THRESHOLD': 35, 'RELEASE': 20}}),
    'ブループラネット': _PB('default', booster={'sw': 1, 'type': 3, 'p': {'DRIVE': 55, 'TONE': 12, 'EFFECT LEVEL': 62}},
        fx1={'sw': 1, 'type': 15, 'p': {'RATE': 40, 'DEPTH': 18, 'EFFECT LEVEL': 30}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 380, 'FEEDBACK': 16, 'EFFECT LEVEL': 20}},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 25, 'EFFECT LEVEL': 22}}, ns={'sw': 1, 'p': {'THRESHOLD': 35, 'RELEASE': 20}}),
    '犬猿': _PB('default', booster={'sw': 1, 'type': 12, 'p': {'DRIVE': 68, 'TONE': 15, 'EFFECT LEVEL': 65}},
        fx1={'sw': 0}, delay={'sw': 0},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 18, 'EFFECT LEVEL': 15}},
        ns={'sw': 1, 'p': {'THRESHOLD': 50, 'RELEASE': 25}}),
    '輪廻': _PB('late', booster={'sw': 1, 'type': 4, 'p': {'DRIVE': 40, 'TONE': 8, 'EFFECT LEVEL': 58}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 10, 'HIGH LEVEL': 38}},
        delay={'sw': 1, 'type': 5, 'p': {'TIME': 500, 'FEEDBACK': 22, 'EFFECT LEVEL': 26}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 60, 'EFFECT LEVEL': 32}}, ns={'sw': 1, 'p': {'THRESHOLD': 28, 'RELEASE': 18}}),
    '六等星の夜': _PB('late', booster={'sw': 1, 'type': 5, 'p': {'DRIVE': 25, 'TONE': 0, 'EFFECT LEVEL': 55}},
        fx1={'sw': 1, 'type': 8, 'p': {'SENS': 42, 'RISE TIME': 35, 'LEVEL': 44}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 650, 'FEEDBACK': 28, 'EFFECT LEVEL': 32}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 80, 'EFFECT LEVEL': 38}}, ns={'sw': 1, 'p': {'THRESHOLD': 28, 'RELEASE': 18}}),
},
'ずっと真夜中でいいのに。': {
    '秒針を噛む': _PB('default', booster={'sw': 1, 'type': 3, 'p': {'DRIVE': 55, 'TONE': 5, 'EFFECT LEVEL': 60}},
        fx1={'sw': 1, 'type': 20, 'p': {'RATE': 42, 'DEPTH': 22, 'LEVEL': 35}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 300, 'FEEDBACK': 18, 'EFFECT LEVEL': 22}},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 25, 'EFFECT LEVEL': 25}}, ns={'sw': 1, 'p': {'THRESHOLD': 35, 'RELEASE': 20}}),
    'あいつら全員同窓会': _PB('late', booster={'sw': 1, 'type': 11, 'p': {'DRIVE': 48, 'TONE': 8, 'EFFECT LEVEL': 58}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 20, 'HIGH LEVEL': 55}},
        delay={'sw': 1, 'type': 1, 'p': {'TIME': 350, 'FEEDBACK': 20, 'EFFECT LEVEL': 25}},
        reverb={'sw': 1, 'type': 2, 'p': {'TIME': 45, 'EFFECT LEVEL': 38}}),
},
'Ado': {
    'うっせぇわ': _PB('default', booster={'sw': 1, 'type': 17, 'p': {'DRIVE': 85, 'TONE': 30, 'BOTTOM': 10, 'EFFECT LEVEL': 65}},
        fx1={'sw': 1, 'type': 4, 'p': {'THRESHOLD': 60, 'LEVEL': 70}},
        delay={'sw': 0}, reverb={'sw': 1, 'type': 0, 'p': {'TIME': 15, 'EFFECT LEVEL': 15}},
        ns={'sw': 1, 'p': {'THRESHOLD': 60, 'RELEASE': 25}}),
    '新時代': _PB('default', booster={'sw': 1, 'type': 11, 'p': {'DRIVE': 65, 'TONE': 12, 'EFFECT LEVEL': 62}},
        fx1={'sw': 1, 'type': 14, 'p': {'RATE': 35, 'DEPTH': 40, 'EFFECT LEVEL': 50}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 380, 'FEEDBACK': 30, 'EFFECT LEVEL': 28}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 50, 'EFFECT LEVEL': 40}}),
},
'King Gnu': {
    '白日': _PB('late', booster={'sw': 0}, fx1={'sw': 1, 'type': 3, 'p': {'SUSTAIN': 40, 'ATTACK': 50, 'TONE': 5, 'LEVEL': 60}},
        delay={'sw': 0}, reverb={'sw': 1, 'type': 1, 'p': {'TIME': 50, 'EFFECT LEVEL': 40}}, ns={'sw': 0}),
    '一途': _PB('late', booster={'sw': 1, 'type': 10, 'p': {'DRIVE': 60, 'TONE': 10, 'EFFECT LEVEL': 62}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 20, 'HIGH LEVEL': 50}},
        delay={'sw': 1, 'type': 5, 'p': {'TIME': 420, 'FEEDBACK': 35, 'EFFECT LEVEL': 30}},
        reverb={'sw': 1, 'type': 2, 'p': {'TIME': 40, 'EFFECT LEVEL': 35}}),
},
'米津玄師': {
    'KICK BACK': _PB('default', booster={'sw': 1, 'type': 18, 'p': {'DRIVE': 75, 'TONE': 20, 'EFFECT LEVEL': 70}},
        fx1={'sw': 1, 'type': 10, 'p': {'EFFECT LEVEL': 45}},
        delay={'sw': 0}, reverb={'sw': 0}, ns={'sw': 1, 'p': {'THRESHOLD': 50, 'RELEASE': 25}}),
    'Lemon': _PB('late', booster={'sw': 0}, fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 18, 'HIGH DEPTH': 25, 'HIGH LEVEL': 55}},
        delay={'sw': 1, 'type': 1, 'p': {'TIME': 320, 'FEEDBACK': 15, 'EFFECT LEVEL': 20}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 40, 'EFFECT LEVEL': 35}}, ns={'sw': 0}),
},
'Official髭男dism': {
    'Pretender': _PB('late', booster={'sw': 0}, fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 20, 'HIGH LEVEL': 58}},
        delay={'sw': 1, 'type': 1, 'p': {'TIME': 380, 'FEEDBACK': 25, 'EFFECT LEVEL': 28}},
        reverb={'sw': 1, 'type': 2, 'p': {'TIME': 45, 'EFFECT LEVEL': 40}}, ns={'sw': 0}),
    'Subtitle': _PB('late', booster={'sw': 0}, fx1={'sw': 1, 'type': 8, 'p': {'SENS': 45, 'RISE TIME': 35, 'LEVEL': 55}},
        delay={'sw': 1, 'type': 4, 'p': {'TIME': 500, 'FEEDBACK': 30, 'EFFECT LEVEL': 35}},
        reverb={'sw': 1, 'type': 4, 'p': {'TIME': 60, 'EFFECT LEVEL': 45}}),
},
'サカナクション': {
    '新宝島': _PB('default', booster={'sw': 1, 'type': 9, 'p': {'DRIVE': 50, 'TONE': 10, 'EFFECT LEVEL': 60}},
        fx1={'sw': 1, 'type': 15, 'p': {'RATE': 30, 'DEPTH': 35, 'RESONANCE': 30, 'EFFECT LEVEL': 45}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 330, 'FEEDBACK': 20, 'EFFECT LEVEL': 25}},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 25, 'EFFECT LEVEL': 25}}),
    'ミュージック': _PB('late', booster={'sw': 1, 'type': 10, 'p': {'DRIVE': 42, 'TONE': 5, 'EFFECT LEVEL': 58}},
        fx1={'sw': 1, 'type': 15, 'p': {'RATE': 45, 'DEPTH': 30, 'EFFECT LEVEL': 40}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 450, 'FEEDBACK': 35, 'EFFECT LEVEL': 35}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 45, 'EFFECT LEVEL': 35}}),
},
'ONE OK ROCK': {
    'Wherever you are': _PB('late', booster={'sw': 1, 'type': 11, 'p': {'DRIVE': 55, 'TONE': 0, 'EFFECT LEVEL': 65}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 450, 'FEEDBACK': 30, 'EFFECT LEVEL': 32}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 45, 'EFFECT LEVEL': 40}}),
    'The Beginning': _PB('default', booster={'sw': 1, 'type': 13, 'p': {'DRIVE': 70, 'TONE': 25, 'EFFECT LEVEL': 68}},
        delay={'sw': 0}, reverb={'sw': 1, 'type': 0, 'p': {'TIME': 20, 'EFFECT LEVEL': 20}},
        ns={'sw': 1, 'p': {'THRESHOLD': 45, 'RELEASE': 20}}),
},
'ASIAN KUNG-FU GENERATION': {
    'リライト': _PB('default', booster={'sw': 1, 'type': 3, 'p': {'DRIVE': 65, 'TONE': 12, 'EFFECT LEVEL': 65}},
        fx1={'sw': 0}, delay={'sw': 0},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 20, 'EFFECT LEVEL': 25}}, ns={'sw': 0}),
    '君という花': _PB('late', booster={'sw': 1, 'type': 9, 'p': {'DRIVE': 50, 'TONE': 8, 'EFFECT LEVEL': 60}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 22, 'HIGH LEVEL': 52}},
        delay={'sw': 0}, reverb={'sw': 1, 'type': 1, 'p': {'TIME': 45, 'EFFECT LEVEL': 40}}),
},
'the pillows': {
    'Ride on shooting star': _PB('default', booster={'sw': 1, 'type': 18, 'p': {'DRIVE': 80, 'TONE': 10, 'EFFECT LEVEL': 68}},
        fx1={'sw': 0}, delay={'sw': 0},
        reverb={'sw': 1, 'type': 0, 'p': {'TIME': 30, 'EFFECT LEVEL': 30}},
        ns={'sw': 1, 'p': {'THRESHOLD': 45, 'RELEASE': 25}}),
},
'Vaundy': {
    '怪獣の花唄': _PB('late', booster={'sw': 1, 'type': 5, 'p': {'DRIVE': 40, 'TONE': 5, 'EFFECT LEVEL': 58}},
        fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 20, 'HIGH LEVEL': 55}},
        delay={'sw': 1, 'type': 0, 'p': {'TIME': 400, 'FEEDBACK': 25, 'EFFECT LEVEL': 28}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 50, 'EFFECT LEVEL': 40}}),
},
'羊文学': {
    'more than words': _PB('late', booster={'sw': 0}, fx1={'sw': 1, 'type': 8, 'p': {'SENS': 40, 'RISE TIME': 30, 'LEVEL': 55}},
        delay={'sw': 1, 'type': 4, 'p': {'TIME': 600, 'FEEDBACK': 40, 'EFFECT LEVEL': 45}},
        reverb={'sw': 1, 'type': 4, 'p': {'TIME': 80, 'DENSITY': 8, 'EFFECT LEVEL': 50}}),
},
'back number': {
    '高嶺の花子さん': _PB('late', booster={'sw': 0}, fx1={'sw': 1, 'type': 23, 'p': {'LOW DEPTH': 18, 'HIGH LEVEL': 55}},
        delay={'sw': 1, 'type': 1, 'p': {'TIME': 350, 'FEEDBACK': 20, 'EFFECT LEVEL': 28}},
        reverb={'sw': 1, 'type': 1, 'p': {'TIME': 45, 'EFFECT LEVEL': 40}}, ns={'sw': 0}),
},
}
# 每首歌的一句话描述
PRESET_DESCS = {
'经典音色': {'玻璃清音 · 泛音海': 'TONE MODIFY + 调制延迟 + 混响 (后置链)', '布鲁斯酒吧': 'OD-1 过载 + 模拟延迟 + 房间混响',
    '英伦独立 · 合唱墙': 'DS-1 + CE-2 合唱 + 长延迟 (后置)', '瑞典死亡 · 链锯': 'HM-2 全开 + 强降噪',
    '后摇音海 · 双延迟': '调制延迟×2 交错 + 大混响', '独奏英雄 · 和声啸叫': 'T-SCREAM + HARMONIST 和声',
    'Funk 鸡叫': 'AUTO WAH 快速率', '氛围神器 · 慢起音墙': 'SLOW GEAR + 倒放延迟'},
'ヨルシカ (夜鹿)': {'だから僕は音楽を辞めた': 'NATURAL OD 中增益 + CE-2 合唱 + 大厅 (n-buna 基准音)', '言って。': 'WARM OD 轻驱动 + 合唱 + 调制延迟 + 调制混响',
    '春泥棒': 'NATURAL OD 明亮琶音 + 合唱 + SDE-3000 长延迟', 'ただ君に晴れ': 'WARM OD 轻破音 + 模拟短延迟',
    '夜行': 'NATURAL OD 叙事 + 湿合唱 + 大厅', '花に亡霊': 'WARM OD 柔和驱动 + 慢起音 + 调制音海', '雨とカプチーノ': 'WARM OD 极轻 + 压缩爵士清音 + 板混响',
    '晴る': 'NATURAL OD 透明亮音 + 磁带延迟', '心予報': 'WARM OD 轻驱动 + 清爽拨弦 + 模拟延迟', '左右盲': 'WARM OD 沉思 + 慢起音 + 调制延迟',
    '準透明少年': 'BD-2 驱动 riff + 法兰轻扫', '451': 'OD-1 中增益 + 轻合唱', 'ブループラネット': 'CRUNCH 律动 + 法兰 + 房间',
    '犬猿': 'TURBO OD 硬摇滚 riff + 强降噪', '輪廻': 'NATURAL OD + 合唱 + SDE-3000', '六等星の夜': 'WARM OD 轻 + 慢起音 + 调制双延迟音海'},
'ずっと真夜中でいいのに。': {'秒針を噛む': 'CRUNCH 破音 + ビブラート + 干燥短延迟', 'あいつら全員同窓会': 'TS-9 破音 + 湿合唱 + 板混响'},
'Ado': {'うっせぇわ': 'METAL ZONE 高增益 + 限幅器压实 + 强降噪', '新時代': 'TS-9 + 相位器 + 大厅'},
'King Gnu': {'白日': '压缩加持的爵士清音 + 大厅', '一途': 'OD-1 破音 + 合唱 + SDE-3000'},
'米津玄師': {'KICK BACK': '\'60s FUZZ + 降八度加厚 riff', 'Lemon': '干净清音 + 轻合唱 + 模拟短延迟'},
'Official髭男dism': {'Pretender': '清音合唱 + 模拟延迟 + 板混响', 'Subtitle': 'SLOW GEAR 弦乐慢起音 + 调制混响'},
'サカナクション': {'新宝島': 'OD 过载 + 法兰扫频 + 紧凑延迟', 'ミュージック': '轻过载 + 法兰 + 长延迟新潮墙'},
'ONE OK ROCK': {'Wherever you are': 'TS-9 中增益旋律独奏 + 长延迟', 'The Beginning': 'DS-1 高增益节奏 + 降噪'},
'ASIAN KUNG-FU GENERATION': {'リライト': 'CRUNCH 紧凑 riff · 干燥直接', '君という花': 'BD-2 轻破音 + 合唱 + 大厅'},
'the pillows': {'Ride on shooting star': '复古 FUZZ 咆哮 + 房间混响'},
'Vaundy': {'怪獣の花唄': 'WARM OD 温暖轻破音 + 合唱 + 大厅'},
'羊文学': {'more than words': '梦游慢起音 + 调制双延迟音海'},
'back number': {'高嶺の花子さん': '情感清音 + 轻合唱 + 模拟延迟'},
}

async def apply_preset(artist, song):
    pr = (PRESETS.get(artist) or {}).get(song)
    if not pr: return {'ok': False, 'err': 'no preset'}
    if 'chain' in pr:
        await DEV_.wr(CHAIN_ADDR, list(CHAIN_BLOBS[pr['chain']][1]))
        await asyncio.sleep(0.15)
    for sid, cfg in pr.items():
        if sid == 'chain' or sid not in SECTIONS: continue
        sec = SECTIONS[sid]
        base = sec_base(sec)
        if sid == 'amp': continue  # AMP 面板是实时区, 预设不动
        if 'sw' in cfg and sec['sw'] is not None: await DEV_.wr(BASE_PATCH + sec['sw'], [cfg['sw']])
        if 'type' in cfg and sec['type'] is not None: await DEV_.wr(BASE_PATCH + sec['type'], [cfg['type']])
        params = sec['params']
        if sec.get('dynamic') and 'type' in cfg:
            params = fx_params(sid, cfg['type'])
        for pn, pv in cfg.get('p', {}).items():
            for pd in params:
                if pd['name'] == pn:
                    if pd.get('tag') == 'two7' or pd.get('big'):
                        await DEV_.wr(base + pd['addr'], [(pv >> 7) & 0x7F, pv & 0x7F])
                    else:
                        await DEV_.wr(base + pd['addr'], [(pv - pd['min']) & 0x7F])
                    break
        await asyncio.sleep(0.04)
    return {'ok': True, 'applied': '%s · %s' % (artist, song)}

# ---------------- 用户自定义预设 (user_presets.json: menus=自建菜单 / overrides=内建覆盖) ----------------
USER_PRESETS = {'overrides': {}, 'menus': {}}

def _up_path():
    return os.path.join(ROOT, 'user_presets.json')

def up_load():
    global USER_PRESETS
    try:
        with open(_up_path(), encoding='utf-8') as f:
            d = json.load(f)
        USER_PRESETS = {'overrides': d.get('overrides') or {}, 'menus': d.get('menus') or {}}
    except Exception:
        USER_PRESETS = {'overrides': {}, 'menus': {}}

def up_save():
    try:
        with open(_up_path(), 'w', encoding='utf-8') as f:
            json.dump(USER_PRESETS, f, ensure_ascii=False, indent=1)
    except Exception as e:
        return str(e)
    return None

async def capture_preset():
    """从设备临时区抓取当前全部单块参数+链序为预设 dict"""
    st = await read_state()
    if not st or st.get('error'):
        return None, str((st or {}).get('error') or '设备未连接')
    pr = {'ts': time.strftime('%Y-%m-%d %H:%M')}
    if st.get('order'):
        pr['order'] = st['order']
        pr['branch'] = bool(st.get('branch'))
    for sid, d in (st.get('sections') or {}).items():
        sec = SECTIONS.get(sid)
        if not sec: continue
        cfg = {}
        if d.get('sw') is not None and sec.get('sw') is not None: cfg['sw'] = d['sw']
        if d.get('type') is not None and sec.get('type') is not None: cfg['type'] = d['type']
        params = sec['params']
        if sec.get('dynamic') and d.get('type') is not None:
            params = fx_params(sid, d['type'])
        valid = {pd['name'] for pd in params if not pd.get('ro')}  # 只读参数不入预设
        pp = {k: v for k, v in (d.get('p') or {}).items() if v is not None and k in valid}
        if pp: cfg['p'] = pp
        if cfg: pr[sid] = cfg
    return pr, None

async def apply_user_preset(pr, artist, song):
    """应用用户预设 (含链序与 AMP 面板)"""
    try:
        if pr.get('order'):
            blob = encode_order(pr['order'], bool(pr.get('branch')))
            await DEV_.wr(CHAIN_ADDR, list(blob))
            await asyncio.sleep(0.25)
        for sid, cfg in pr.items():
            if sid in ('order', 'branch', 'ts') or sid not in SECTIONS: continue
            sec = SECTIONS[sid]
            base = sec_base(sec)
            if 'sw' in cfg and sec.get('sw') is not None:
                await DEV_.wr(base + sec['sw'], [cfg['sw']])
            if 'type' in cfg and sec.get('type') is not None:
                await DEV_.wr(base + sec['type'], [cfg['type']])
            params = sec['params']
            if sec.get('dynamic') and 'type' in cfg: params = fx_params(sid, cfg['type'])
            for pn, pv in cfg.get('p', {}).items():
                for pd in params:
                    if pd['name'] != pn or pd.get('ro'): continue
                    if pd.get('tag') == 'two7' or pd.get('big'):
                        await DEV_.wr(base + pd['addr'], [(pv >> 7) & 0x7F, pv & 0x7F])
                    else:
                        await DEV_.wr(base + pd['addr'], [(pv - pd['min']) & 0x7F])
                    break
            await asyncio.sleep(0.04)
        return {'ok': True, 'applied': '%s · %s' % (artist, song)}
    except Exception as e:
        return {'ok': False, 'err': str(e)[:120]}

up_load()

# ---------------- HTTP ----------------
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def _json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _file(self, path, ctype):
        try: b = open(path, 'rb').read()
        except OSError: self.send_error(404); return
        self.send_response(200)
        self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(b)))
        self.send_header('Cache-Control', 'no-cache, must-revalidate')  # 防浏览器缓存旧版 JS/CSS: exe 更新后页面永远拿最新
        self.end_headers(); self.wfile.write(b)

    def do_GET(self):
        try:
            if self.path in ('/', '/index.html'): self._file(os.path.join(RES, 'static', 'index.html'), 'text/html; charset=utf-8')
            elif self.path == '/app.js': self._file(os.path.join(RES, 'static', 'app.js'), 'text/javascript; charset=utf-8')
            elif self.path == '/art.js': self._file(os.path.join(RES, 'static', 'art.js'), 'text/javascript; charset=utf-8')
            elif self.path == '/style.css': self._file(os.path.join(RES, 'static', 'style.css'), 'text/css; charset=utf-8')
            elif self.path == '/api/db': self._file(os.path.join(RES, 'effects_db.json'), 'application/json; charset=utf-8')
            elif self.path == '/api/meta':
                self._json({'sections': {k: {'title': v['title'], 'has_type': v['types'], 'has_sw': v['sw'] is not None, 'params': v['params'], 'dynamic': bool(v.get('dynamic')), 'sys': bool(v.get('sys'))} for k, v in SECTIONS.items()},
                            'chains': {k: v[0] for k, v in CHAIN_BLOBS.items()},
                            'presets': {a: {s: PRESET_DESCS.get(a, {}).get(s, '') for s in songs} for a, songs in PRESETS.items()}})
            elif self.path == '/api/fxparams':
                types = {}
                for i in range(37):
                    tok = TYPE_TOKEN.get(i)
                    types[str(i)] = {'token': tok, 'hidden': HIDDEN_FX.get(i),
                                     'params': [{'n': p['name'], 'min': p['min'], 'max': p['max'], 'big': p['big']} for p in FX_TABLES['fx1'].get(tok, [])] if tok else []}
                self._json({'types': types, 'enums': ENUM_OPTS})
            elif self.path == '/api/status':
                self._json({'connected': DEV_.connected, 'status': DEV_.status, 'mac': DEV_.mac, 'bleak': HAS_BLEAK,
                            'scan_seen': getattr(DEV_, 'scan_seen', None)})
            elif self.path == '/api/grammar':
                self._json(kb_load())
            elif self.path == '/api/user_presets':
                self._json({'menus': {m: {s: '自定义 · ' + (p.get('ts') or '') for s, p in songs.items()}
                                       for m, songs in USER_PRESETS['menus'].items()},
                            'overrides': {m: {s: '自定义覆盖 · ' + (p.get('ts') or '') for s, p in songs.items()}
                                          for m, songs in USER_PRESETS['overrides'].items()}})
            elif self.path == '/api/tuner_state':
                self._json(DEV_.tuner or {})
            elif self.path == '/api/state':
                if not DEV_.connected:
                    self._json({'error': '设备未连接'}, 200)
                else:
                    self._json(run_async(read_state()))
            else: self.send_error(404)
        except Exception as e:
            try: self._json({'error': str(e)[:120]}, 200)
            except Exception: pass

    def do_POST(self):
        ln = int(self.headers.get('Content-Length') or 0)
        try: body = json.loads(self.rfile.read(ln) or b'{}')
        except Exception: body = {}
        try: r = run_async(self._post(self.path, body)); self._json(r)
        except Exception as e: self._json({'ok': False, 'err': str(e)[:200]}, 200)

    async def _post(self, path, body):
        if path == '/api/rawread':
            addr, ln = int(body['addr'], 16) if isinstance(body.get('addr'), str) else int(body.get('addr', 0)), int(body.get('len', 1))
            d = await DEV_.rq(addr, ln, wait=0.45, tries=2)
            return {'ok': d is not None, 'addr': '%08X' % addr, 'data': bytes(d).hex() if d else ''}
        if path == '/api/rawwrite':
            addr = int(body['addr'], 16) if isinstance(body.get('addr'), str) else int(body.get('addr', 0))
            data = bytes.fromhex(body.get('data', ''))
            if not data: return {'ok': False, 'err': 'no data'}
            await DEV_.wr(addr, list(data))
            await asyncio.sleep(0.3)
            back = await DEV_.rq(addr, len(data), wait=0.4, tries=2)
            return {'ok': back is not None and bytes(back[:len(data)]) == data, 'back': bytes(back).hex() if back else ''}
        if path == '/api/connect':
            async with CONNECT_LOCK:   # 与后台自动连接串行, 防并发双扫描互扰 (WinRT)
                ok = await DEV_.connect(body.get('mac'))
            return {'ok': ok, 'status': DEV_.status}
        if path == '/api/tuner':
            # RUNNING_MODE 0x7F000002: 0=PLAY 1=TUNER (BTS running_mode_controller 逆向); 设备激活后从 0x7F000300 推送实时音分
            if not DEV_.connected: return {'ok': False, 'err': '设备未连接'}
            on = 1 if body.get('on') else 0
            try:
                if on:
                    # 实测设备行为: TUNER 开启后仅在有输入信号时推送 0x7F000300 (静音环境仅开启瞬间一帧乃至零帧,
                    # 音箱待机时整段无响应); RUNNING_MODE 写后读回恒 0 不能用作校验 → 写两遍 + 短暂缓冲, 不以帧到达作为成败判据
                    DEV_.tuner = None
                    await DEV_.wr(0x7F000002, [1])
                    await asyncio.sleep(0.15)
                    await DEV_.wr(0x7F000002, [1])
                    await asyncio.sleep(0.15)
                    return {'ok': True, 'on': True}
                else:
                    await DEV_.wr(0x7F000002, [0])
                    return {'ok': True, 'on': False}
            except Exception as e:
                return {'ok': False, 'err': str(e)[:120]}
        if path == '/api/tone_export':
            pr, err = await capture_preset()
            if err: return {'ok': False, 'err': '读取当前音色失败: ' + err}
            return {'ok': True, 'tone': pr}
        if path == '/api/tone_apply':
            tone = body.get('tone')
            if not isinstance(tone, dict) or not any(k for k in tone if k not in ('ts',)):
                return {'ok': False, 'err': '分享码内容无效'}
            return await apply_user_preset(tone, '分享导入', '音色')
        if path == '/api/chain_order':
            order = list(body.get('order') or [])
            branch = bool(body.get('branch', False))
            if len(order) == 5:   # 旧版 5 块 API 兼容
                order = ['booster', 'fx1'] + order + ['rev']
            if sorted(order) != ALL8:
                return {'ok': False, 'err': 'order 须为 8 块完整排列'}
            prev = await DEV_.rq(CHAIN_ADDR, 0x15, wait=0.45, tries=2)
            prev20 = bytes(prev[:20]) if prev else None
            blob = encode_order(order, branch)
            await DEV_.wr(CHAIN_ADDR, blob)
            await asyncio.sleep(0.45)
            back = await DEV_.rq(CHAIN_ADDR, 0x15, wait=0.5, tries=2)
            if back and bytes(back[:20]) == bytes(blob):
                kb = kb_load()
                first = not any(v['order'] == order and v['branch'] == branch for v in kb['verified'])
                kb_save({'order': order, 'branch': branch, 'blob': bytes(blob).hex()})
                return {'ok': True, 'order': order, 'branch': branch, 'blob': bytes(blob).hex(),
                        'first_verified': first}
            # 引擎拒绝: 回滚
            if prev20:
                await DEV_.wr(CHAIN_ADDR, list(prev20))
                await asyncio.sleep(0.3)
            return {'ok': False, 'err': '引擎未接受该顺序(已回滚)', 'back': back.hex() if back else ''}
        if path == '/api/chain':
            name = body.get('chain')
            blob = CHAIN_BLOBS.get(name, (None, bytes.fromhex(body.get('raw', '')) if body.get('raw') else None))[1] if name else (bytes.fromhex(body['raw']) if body.get('raw') else None)
            if not blob or len(blob) != 20: return {'ok': False, 'err': 'bad chain'}
            await DEV_.wr(CHAIN_ADDR, list(blob))
            await asyncio.sleep(0.4)
            back = await DEV_.rq(CHAIN_ADDR, 0x15, wait=0.5)
            return {'ok': back is not None and bytes(back[:20]) == blob[:20], 'back': back.hex() if back else ''}
        if path == '/api/param':
            sid, pname, val = body['section'], body['param'], body['val']
            sec = SECTIONS.get(sid)
            if not sec: return {'ok': False}
            params = sec['params']
            if sec.get('dynamic'):
                ty = await DEV_.rq(BASE_PATCH + sec['type'], 1, wait=0.35, tries=2)
                params = fx_params(sid, ty[0]) if ty else []
            base = sec_base(sec)
            for pd in params:
                if pd['name'] != pname:
                    continue
                if pd.get('ro'):
                    return {'ok': False, 'err': '%s 地址只读' % pname}
                if pd.get('tag') == 'two7' or pd.get('big'):
                    await DEV_.wr(base + pd['addr'], [(val >> 7) & 0x7F, val & 0x7F])
                else:
                    await DEV_.wr(base + pd['addr'], [(val - pd['min']) & 0x7F])
                return {'ok': True}
            return {'ok': False, 'err': 'param not found: %s' % pname}
        if path == '/api/section':
            sid, key, val = body['section'], body['key'], body['val']
            sec = SECTIONS.get(sid)
            if not sec: return {'ok': False}
            if not DEV_.connected: return {'ok': False, 'err': '设备未连接'}
            if key == 'sw' and sec['sw'] is not None: await DEV_.wr(sec_base(sec) + sec['sw'], [val])
            elif key == 'type' and sec['type'] is not None: await DEV_.wr(sec_base(sec) + sec['type'], [val])
            return {'ok': True}
        if path == '/api/preset':
            artist, song = body.get('artist'), body.get('song')
            if not artist and body.get('name'):  # 兼容旧单级接口
                name = body['name']
                for a, songs in PRESETS.items():
                    if name in songs:
                        artist, song = a, name
                        break
            if not artist or not song:
                return {'ok': False, 'err': 'no preset'}
            ov = ((USER_PRESETS.get('overrides') or {}).get(artist) or {}).get(song)
            if ov: return await apply_user_preset(ov, artist, song)
            if (PRESETS.get(artist) or {}).get(song): return await apply_preset(artist, song)
            up = ((USER_PRESETS.get('menus') or {}).get(artist) or {}).get(song)
            if up: return await apply_user_preset(up, artist, song)
            return {'ok': False, 'err': 'no preset'}
        if path == '/api/preset_save':
            mode = body.get('mode') or 'new'
            pr, err = await capture_preset()
            if err: return {'ok': False, 'err': '读取当前音色失败: ' + err}
            menu = (body.get('menu') or '').strip()
            name = (body.get('name') or '').strip()
            if not menu or not name:
                return {'ok': False, 'err': '菜单与预设名必填'}
            bucket = USER_PRESETS['overrides' if menu in PRESETS else 'menus'].setdefault(menu, {})
            if mode == 'new' and name in bucket:
                return {'ok': False, 'exists': True}
            bucket[name] = pr
            e = up_save()
            if e: return {'ok': False, 'err': '写入文件失败: ' + e}
            return {'ok': True, 'menu': menu, 'name': name}
        return {'ok': False, 'err': 'unknown'}

async def read_state():
    out = {'sections': {}}
    nm = await DEV_.rq(NAME_ADDR, 0x10, wait=0.45, tries=2)
    out['name'] = nm.decode('ascii', 'replace').strip() if nm else '?'
    blob = await DEV_.rq(CHAIN_ADDR, 0x15, wait=0.45, tries=2)
    if blob:
        b20 = bytes(blob[:20])
        out['chain'] = b20.hex()
        out['chain_name'] = next((k for k, v in CHAIN_BLOBS.items() if b20 == v[1]), 'custom')
        order, branch = decode_blob(b20)
        if order:
            out['order'] = order; out['branch'] = branch
        kb = kb_load()
        out['verified_orders'] = ['|'.join(v['order']) + ('|div' if v['branch'] else '') for v in kb['verified']]
    for sid, sec in SECTIONS.items():
        d = {}
        base = sec_base(sec)
        if sec['sw'] is not None:
            sw = await DEV_.rq(base + sec['sw'], 1, wait=0.3)
            d['sw'] = sw[0] if sw else None
        if sec['type'] is not None:
            ty = await DEV_.rq(base + sec['type'], 1, wait=0.3)
            d['type'] = ty[0] if ty else None
        params = sec['params']
        if sec.get('dynamic') and d.get('type') is not None:
            params = fx_params(sid, d['type'])
        pv = {}
        if sec.get('region'):
            ra, rl = sec['region']
            data = await DEV_.rq(base + ra, rl, wait=0.4, tries=2)
            if data:
                for pd in params:
                    off = pd['addr'] - ra
                    if 0 <= off < len(data):
                        pv[pd['name']] = data[off] + pd['min']
        else:
            for pd in params:
                if pd.get('tag') == 'two7' or pd.get('big'):
                    raw = await DEV_.rq(base + pd['addr'], 2, wait=0.3)
                    if raw and len(raw) >= 2: pv[pd['name']] = (raw[0] << 7) | raw[1]
                else:
                    raw = await DEV_.rq(base + pd['addr'], 1, wait=0.3)
                    if raw: pv[pd['name']] = raw[0] + pd['min']
        d['p'] = pv
        out['sections'][sid] = d
    return out

def run_async(coro):
    if DEV_.loop is None:
        DEV_.loop = asyncio.new_event_loop()
        threading.Thread(target=DEV_.loop.run_forever, daemon=True).start()
    return asyncio.run_coroutine_threadsafe(coro, DEV_.loop).result(timeout=40)

def _autoconnect_worker():
    """后台自动搜索并连接音箱; 断线后自动重连"""
    import time as _t
    _t.sleep(2.5)
    while True:
        try:
            if not DEV_.connected:
                DEV_.status = '正在搜索 KATANA-AIR…'
                run_async(_autoconnect_once())
        except Exception:
            DEV_.status = '自动连接等待中…'
        _t.sleep(10 if DEV_.connected else 6)

async def _autoconnect_once():
    async with CONNECT_LOCK:
        if DEV_.connected: return   # 已被手动连接抢先
        await DEV_.connect(None)

def _make_tray_icon_image():
    from PIL import Image, ImageDraw
    img = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([2, 2, 62, 62], radius=12, fill=(232, 163, 61, 255))
    d.ellipse([14, 14, 50, 50], fill=(14, 16, 19, 255))
    d.ellipse([26, 26, 38, 38], fill=(232, 163, 61, 255))
    return img

def _run_tray(url):
    """系统托盘: 打开界面 / 退出"""
    try:
        import pystray
        from pystray import Menu, MenuItem

        def open_ui(*_):
            webbrowser.open(url)

        def quit_app(*_):
            icon.stop()
            import os as _os
            _os._exit(0)

        icon = pystray.Icon('KTN Studio', _make_tray_icon_image(), 'KTN Studio · %s' % url,
                            Menu(MenuItem('打开界面', open_ui, default=True),
                                 MenuItem('退出', quit_app)))
        icon.run()
    except Exception:
        pass  # 无托盘环境 (SSH/精简系统) 时静默

def main():
    # 通用性: 8230 被占则自动顺延到 8231-8240 (避免与旧实例/他人软件冲突)
    port = None
    for p in range(8230, 8241):
        try:
            httpd = ThreadingHTTPServer(('127.0.0.1', p), Handler)
            port = p
            break
        except OSError:
            continue
    if port is None:
        print('端口 8230-8240 均被占用, 无法启动'); return
    url = 'http://127.0.0.1:%d' % port
    print('=' * 52)
    print('  KTN Studio  ·  KATANA-AIR 调音台')
    print('  %s   (Ctrl+C 退出)' % url)
    print('=' * 52)
    threading.Thread(target=_autoconnect_worker, daemon=True).start()
    if IS_FROZEN:
        # 打包模式: 日志落盘 + 托盘 + 延迟开页 (等服务就绪)
        try:
            sys.stdout = open(os.path.join(ROOT, 'ktn-studio.log'), 'a', buffering=1, encoding='utf-8')
            sys.stderr = sys.stdout
        except Exception:
            pass
        threading.Thread(target=_run_tray, args=(url,), daemon=True).start()
        threading.Thread(target=lambda: (time.sleep(1.2), webbrowser.open(url)), daemon=True).start()
    else:
        webbrowser.open(url)
    try: httpd.serve_forever()
    except KeyboardInterrupt: pass

if __name__ == '__main__':
    main()
