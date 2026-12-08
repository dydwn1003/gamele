// 쇼츠/릴스 영상 만들기 (프레임 단위 렌더라 끊김 없음). 작업 폴더에서:
//   node fart_battle/tools/make_shorts.js file:///절대경로/fart_battle/web/fart_battle.html   → video_only.mp4 + audio.wav
//   ffmpeg -i video_only.mp4 -i audio.wav -c:v copy -c:a aac -b:a 192k -af "loudnorm=I=-14:TP=-1.5" -shortest -movflags +faststart shorts.mp4
// 방귀 대결 쇼츠 — 프레임 단위 렌더(가상 시간) + 오프라인 오디오. 실시간 녹화가 아니라 끊김 없음.
// 사용: node make_shorts.js file:///.../fart_battle.html out.mp4
const { chromium } = require('playwright'); const fs = require('fs'); const { spawn } = require('child_process');
const FPS = 30, SUB = 2, DUR = 40; // 게임은 60fps 로 진행, 2프레임마다 1장 저장
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(([DUR]) => {
    localStorage.setItem('fart_battle_save', JSON.stringify({ tutorial: 3, seenGuide: 1, sound: true, nick: '나', char: 'puang', unlocked: 13 }));
    // 가상 시간
    window.__vt = 0; const t0 = Date.now();
    Object.defineProperty(performance, 'now', { value: () => 1000 + window.__vt * 1000 });
    Date.now = () => t0 + window.__vt * 1000;
    let q = []; window.requestAnimationFrame = cb => { q.push(cb); return q.length; }; window.cancelAnimationFrame = () => {};
    window.__raf = () => { const cbs = q; q = []; const ts = performance.now(); for (const cb of cbs) try { cb(ts); } catch (e) { console.error(e && e.stack || e); } };
    // 오프라인 오디오: 모든 예약 시각에 현재 가상 시간을 더함
    window.AudioContext = window.webkitAudioContext = function () { const c = new OfflineAudioContext(2, 48000 * DUR, 48000); c.resume = () => Promise.resolve(); c.suspend = () => Promise.resolve(); window.__actx = c; return c; };
    const off = t => (t || 0) + window.__vt;
    for (const S of [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype, OscillatorNode.prototype, ConstantSourceNode.prototype]) {
      if (Object.prototype.hasOwnProperty.call(S, 'start')) { const st = S.start; S.start = function (w, ...r) { return st.call(this, off(w), ...r); }; }
      if (Object.prototype.hasOwnProperty.call(S, 'stop')) { const sp = S.stop; S.stop = function (w) { return sp.call(this, off(w)); }; }
    }
    const P = AudioParam.prototype;
    for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime']) { const o = P[m]; if (o) P[m] = function (...a) { if (m.startsWith('cancel')) a[0] = off(a[0]); else a[1] = off(a[1]); return o.apply(this, a); }; }
    const sta = P.setTargetAtTime; P.setTargetAtTime = function (v, t, c) { return sta.call(this, v, off(t), c); };
    const svc = P.setValueCurveAtTime; P.setValueCurveAtTime = function (v, t, d) { return svc.call(this, v, off(t), d); };
    // value 직접 대입도 현재 가상 시각에 적용
    const desc = Object.getOwnPropertyDescriptor(P, 'value'); Object.defineProperty(P, 'value', { get() { return desc.get.call(this); }, set(v) { try { P.setValueAtTime.call(this, v, 0); } catch (e) { desc.set.call(this, v); } } });
  }, [DUR]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(process.argv[2]); await p.waitForTimeout(1500);
  await p.evaluate(async () => {
    await document.fonts.load('90px Jua'); await document.fonts.load('900 40px "Noto Sans KR"');
    { const fb = document.getElementById('footer-banner'); fb.style.cssText += ';aspect-ratio:auto;height:0;padding:0;overflow:hidden'; } resize();
    audioInit(); await new Promise(r => setTimeout(r, 1500)); // 소리 디코딩 대기
    const W = 1080, H = 1920, comp = document.createElement('canvas'); comp.width = W; comp.height = H; const cx = comp.getContext('2d'); window.__comp = comp;
    window.__cap = null; window.__end = 0; const game = document.getElementById('game');
    const now = () => performance.now();
    function capText(t, y, size, fill, t0) {
      const age = (now() - t0) / 1000; if (age < 0) return; const s = age < 0.18 ? 0.6 + 0.4 * (age / 0.18) * 1.15 : age < 0.3 ? 1.15 - 0.15 * ((age - 0.18) / 0.12) : 1;
      cx.save(); cx.translate(W / 2, y); cx.scale(s, s); cx.font = `${size}px Jua`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
      const lines = t.split('\n'); lines.forEach((ln, i) => { const yy = (i - (lines.length - 1) / 2) * size * 1.15; cx.lineWidth = size * 0.22; cx.strokeStyle = '#1A0F24'; cx.strokeText(ln, 0, yy); cx.fillStyle = fill; cx.fillText(ln, 0, yy); });
      cx.restore();
    }
    const k = document.createElement('canvas'); k.width = 320; k.height = 236; miniCritter(k, PLAYER, 1.4);
    window.__draw = () => {
      cx.fillStyle = '#2A2138'; cx.fillRect(0, 0, W, H);
      if (!window.__end) { const gw = game.width, gh = game.height, sc = Math.max(W / gw, H / gh); cx.drawImage(game, (W - gw * sc) / 2, (H - gh * sc) / 2, gw * sc, gh * sc); }
      else {
        const t = (now() - window.__end) / 1000;
        const g = cx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, H * 0.7); g.addColorStop(0, '#4A3A72'); g.addColorStop(1, '#1C1428'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
        cx.fillStyle = '#C8F07A'; for (let i = 0; i < 6; i++) { cx.globalAlpha = 0.85; cx.beginPath(); cx.arc(W / 2 - 330 - (t * 120 + i * 40) % 260, H * 0.34 + Math.sin(t * 2 + i) * 60, 40 + i * 6, 0, 7); cx.fill(); } cx.globalAlpha = 1;
        cx.save(); cx.translate(W / 2, H * 0.36 + Math.sin(t * 6) * 12); cx.rotate(Math.sin(t * 9) * 0.04); cx.drawImage(k, -360, -265, 720, 530); cx.restore();
        capText('방귀 대결!', H * 0.62, 190, '#FFD25F', window.__end);
        capText('친구한테 보내서\n한 판 붙자 💨', H * 0.75, 86, '#FFFFFF', window.__end + 300);
        if (t > 0.8) { cx.font = '900 46px "Noto Sans KR"'; cx.textAlign = 'center'; cx.fillStyle = '#FFE98A'; cx.fillText('fart-battle.onrender.com', W / 2, H * 0.88); }
      }
      if (window.__cap) { const c = window.__cap; capText(c.t, c.y || 230, c.size || 104, c.fill || '#FFFFFF', c.t0); if (c.sub) capText(c.sub, (c.y || 230) + (c.size || 104) * 0.75 + 50, 60, '#FFE98A', c.t0 + 150); }
    };
    window.cap = (t, o = {}) => { window.__cap = t ? { t, t0: now(), ...o } : null; };
    window.__frames = 0;
    // n 프레임(영상 기준) 진행, 매 프레임 JPEG 반환
    window.__run = n => { const out = []; for (let i = 0; i < n; i++) { for (let s = 0; s < 2; s++) { window.__vt += 1 / 60; VQ.q = 1; window.__raf(); } window.__draw(); out.push(window.__comp.toDataURL('image/jpeg', 0.9).slice(23)); window.__frames++; } return out; };
  });
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', 'video_only.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
  const write = buf => new Promise(r => ff.stdin.write(buf) ? r() : ff.stdin.once('drain', r));
  let shot = 0;
  const wait = async sec => { let n = Math.round(sec * FPS); while (n > 0) { const k = Math.min(10, n); const fr = await p.evaluate(k => window.__run(k), k); for (const f of fr) await write(Buffer.from(f, 'base64')); n -= k; shot += k; } };
  const E = f => p.evaluate(f);
  const step = async () => { for (let i = 0; i < 2; i++) await E(() => { window.__vt += 1 / 60; window.__raf(); }); }; // 화면 저장 없이 조금 진행 (탭 타이밍 맞추기용 - 쓰지 않음)
  // ── 촬영 (모두 가상 시간) ──
  await E(() => { window.__vt += 0.01; window.__raf(); window.__game.startBattle('league', 5); cap('친구랑 방귀로\n싸워봄 ㅋㅋㅋㅋ', { size: 120, y: 300 }); });
  await wait(4.3);
  await E(() => { const g = window.__game.G; g.ai = null; const l = g.logic; l.f[0].gas = 100; l.press(0); cap('꾹… 참는 중…', { y: 300 }); });
  await wait(1.0);
  await E(() => { const l = window.__game.G.logic; l.f[0].pressure = Math.min(l.maxP(0), 0.8); l.release(0); cap('완벽한 뿡!!! 🌈', { fill: '#C8F07A', size: 118 }); });
  await wait(2.2);
  await E(() => { const l = window.__game.G.logic; l.f[1].gas = 100; l.f[1].stunT = 0; l.press(1); cap('친구가 크게 모음…', { sub: '냄새 미리 맡아짐' }); });
  await wait(1.1);
  await E(() => { const l = window.__game.G.logic; l.f[0].blockCd = 0; l.f[0].stunT = 0; l.block(0); l.f[1].pressure = Math.min(l.maxP(1), 0.85); l.release(1); cap('코 막고 튕겨냄 ㅋㅋㅋㅋ', { fill: '#7FE0FF' }); });
  await wait(2.4);
  await E(() => { const l = window.__game.G.logic; l.cloud = -0.75; l.vel = 0; for (const f of l.f) { f.stunT = 0; f.blockT = 0; } l.f[0].special = 100; l.f[0].gas = 100; l.press(0); l.f[0].pressure = 0.8; l.release(0); cap('필살 방귀', { size: 150, fill: '#FF7BD8', sub: '이건 반칙 아니냐고 💀' }); });
  await wait(3.6);
  await E(() => { const l = window.__game.G.logic; l.cloud = 0.35; l.vel = 0; l.clashCd = 0; for (const f of l.f) { f.gas = 100; f.stunT = 0; f.blockT = 0; } l.press(0); l.f[0].pressure = 0.8; l.release(0); l.press(1); l.f[1].pressure = 0.8; l.release(1); cap('방귀끼리 정면충돌 💥', { sub: '이게 되네' }); });
  // 힘겨루기: 가상 시간이라 정확히 타이밍에 탭
  await wait(2 / FPS); await E(() => { const l = window.__game.G.logic; if (l.clash) l.clash.E[0] = l.clash.E[1] * 1.4; });
  for (let beat = 0; beat < 3; beat++) {
    for (let i = 0; i < 300; i++) { const st = await E(() => { const l = window.__game.G.logic; return l.clash ? { bt: l.clash.bt, tg: l.clashTarget(), beat: l.clash.beat, tapped: !!l.clash.taps[0] } : null; }); if (!st) break; if (st.beat === beat && !st.tapped && st.bt >= st.tg - 0.02) break; await wait(1 / FPS); }
    await E(() => { const l = window.__game.G.logic; if (l.clash && !l.clash.taps[0]) l.clashTap(0, 0); });
  }
  for (let i = 0; i < 200 && await E(() => !!window.__game.G.logic.clash); i++) await wait(1 / FPS);
  await wait(1.0);
  await E(() => { const l = window.__game.G.logic; l.cloud = 0.93; l.vel = 1.5; l.f[0].gas = 100; l.f[0].stunT = 0; l.press(0); l.f[0].pressure = 0.8; l.release(0); });
  await wait(0.5);
  await E(() => cap('이김 ㅋ', { size: 150, fill: '#FFD25F', sub: '친구 표정 실화냐' }));
  await wait(2.2);
  await E(() => { window.__end = performance.now(); cap(null); play('mega'); });
  await wait(3.8);
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  const total = shot / FPS; console.log('frames', shot, 'sec', total.toFixed(2));
  // 오디오 렌더 → WAV
  const wav = await p.evaluate(async total => {
    const buf = await window.__actx.startRendering(); const n = Math.floor(total * 48000), ch = [buf.getChannelData(0), buf.getChannelData(1)];
    const dv = new DataView(new ArrayBuffer(44 + n * 4)); const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); ws(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, 48000, true); dv.setUint32(28, 192000, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, n * 4, true);
    let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) { const v = Math.max(-1, Math.min(1, ch[c][i])); dv.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
    const u = new Uint8Array(dv.buffer); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s);
  }, total);
  fs.writeFileSync('audio.wav', Buffer.from(wav, 'base64'));
  console.log('errors', errs.slice(0, 6)); await b.close();
})();
