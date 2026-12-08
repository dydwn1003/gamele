// 사용: node tools/make_shorts.js file:///절대경로/web/fart_battle.html  → raw.webm (1080x1920, 게임 소리 포함)
// 그다음: ffmpeg -i raw.webm -vf "fps=30,format=yuv420p" -c:v libx264 -crf 18 -c:a aac -b:a 192k -af "loudnorm=I=-14:TP=-1.5" -movflags +faststart shorts.mp4
// 방귀 대결 쇼츠 녹화: 게임 캔버스 + 자막을 1080x1920 합성 캔버스에 그리고, 게임 소리와 함께 MediaRecorder 로 녹화
const { chromium } = require('playwright'); const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => {
    localStorage.setItem('fart_battle_save', JSON.stringify({ tutorial: 3, seenGuide: 1, sound: true, nick: '나', char: 'puang', unlocked: 13 }));
    const AC = window.AudioContext;
    window.AudioContext = window.webkitAudioContext = class extends AC {
      constructor(...a) { super(...a); this.__out = this.createGain(); this.__rec = this.createMediaStreamDestination(); this.__out.connect(super.destination); this.__out.connect(this.__rec); window.__actx = this; }
      get destination() { return this.__out; }
    };
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(process.argv[2]); await sleep(1500);
  await p.evaluate(async () => {
    await document.fonts.load('90px Jua'); await document.fonts.load('900 40px "Noto Sans KR"');
    audioInit(); { const fb = document.getElementById('footer-banner'); fb.style.cssText += ';aspect-ratio:auto;height:0;padding:0;overflow:hidden'; } resize();
    const W = 1080, H = 1920, comp = document.createElement('canvas'); comp.width = W; comp.height = H; const cx = comp.getContext('2d');
    window.__cap = null; window.__end = 0;
    const game = document.getElementById('game');
    function capText(t, y, size, fill, t0) {
      const age = (performance.now() - t0) / 1000, s = age < 0.18 ? 0.6 + 0.4 * (age / 0.18) * 1.15 : age < 0.3 ? 1.15 - 0.15 * ((age - 0.18) / 0.12) : 1;
      cx.save(); cx.translate(W / 2, y); cx.scale(s, s); cx.font = `${size}px Jua`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
      const lines = t.split('\n'); lines.forEach((ln, i) => { const yy = (i - (lines.length - 1) / 2) * size * 1.15; cx.lineWidth = size * 0.22; cx.strokeStyle = '#1A0F24'; cx.strokeText(ln, 0, yy); cx.fillStyle = fill; cx.fillText(ln, 0, yy); });
      cx.restore();
    }
    function loop() {
      cx.fillStyle = '#2A2138'; cx.fillRect(0, 0, W, H);
      if (!window.__end) { const gw = game.width, gh = game.height, sc = Math.max(W / gw, H / gh); cx.drawImage(game, (W - gw * sc) / 2, (H - gh * sc) / 2, gw * sc, gh * sc); }
      else { // 엔딩 카드
        const t = (performance.now() - window.__end) / 1000;
        const g = cx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, H * 0.7); g.addColorStop(0, '#4A3A72'); g.addColorStop(1, '#1C1428'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
        const k = document.createElement('canvas'); k.width = 320; k.height = 236; miniCritter(k, PLAYER, 1.4); cx.save(); cx.translate(W / 2, H * 0.36 + Math.sin(t * 6) * 12); cx.rotate(Math.sin(t * 9) * 0.04); cx.drawImage(k, -360, -265, 720, 530); cx.restore();
        cx.fillStyle = '#C8F07A'; for (let i = 0; i < 6; i++) { const a = t * 2 + i; cx.globalAlpha = 0.85; cx.beginPath(); cx.arc(W / 2 - 330 - (t * 120 + i * 40) % 260, H * 0.34 + Math.sin(a) * 60, 40 + i * 6, 0, 7); cx.fill(); } cx.globalAlpha = 1;
        capText('방귀 대결!', H * 0.62, 190, '#FFD25F', window.__end);
        capText('친구한테 보내서\n한 판 붙자 💨', H * 0.75, 86, '#FFFFFF', window.__end + 300);
        if (t > 0.8) { cx.font = '900 46px "Noto Sans KR"'; cx.textAlign = 'center'; cx.fillStyle = '#FFE98A'; cx.fillText('fart-battle.onrender.com', W / 2, H * 0.88); }
      }
      if (window.__cap) { const c = window.__cap; capText(c.t, c.y || 230, c.size || 104, c.fill || '#FFFFFF', c.t0); if (c.sub) capText(c.sub, (c.y || 230) + (c.size || 104) * 0.75 + 50, 60, '#FFE98A', c.t0 + 150); }
      requestAnimationFrame(loop);
    }
    loop();
    const stream = new MediaStream([...comp.captureStream(30).getVideoTracks(), ...window.__actx.__rec.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 10e6 }); window.__chunks = []; rec.ondataavailable = e => e.data.size && window.__chunks.push(e.data); window.__rec = rec;
    window.cap = (t, o = {}) => { window.__cap = t ? { t, t0: performance.now(), ...o } : null; };
  });
  const E = f => p.evaluate(f);
  // ── 촬영 ──
  await E(() => { window.__game.startBattle('league', 5); window.__rec.start(250); cap('친구랑 방귀로\n싸워봄 ㅋㅋㅋㅋ', { size: 120, y: 300 }); });
  await sleep(4300);
  await E(() => { const g = window.__game.G; g.ai = null; const l = g.logic; l.f[0].gas = 100; l.press(0); cap('꾹… 참는 중…', { y: 300 }); });
  await sleep(1000);
  await E(() => { const l = window.__game.G.logic; l.f[0].pressure = Math.min(l.maxP(0), 0.8); l.release(0); cap('완벽한 뿡!!! 🌈', { fill: '#C8F07A', size: 118 }); });
  await sleep(2200);
  await E(() => { const l = window.__game.G.logic; l.f[1].gas = 100; l.f[1].stunT = 0; l.press(1); cap('친구가 크게 모음…', { sub: '냄새 미리 맡아짐' }); });
  await sleep(1100);
  await E(() => { const l = window.__game.G.logic; l.f[0].blockCd = 0; l.f[0].stunT = 0; l.block(0); l.f[1].pressure = Math.min(l.maxP(1), 0.85); l.release(1); cap('코 막고 튕겨냄 ㅋㅋㅋㅋ', { fill: '#7FE0FF' }); });
  await sleep(2400);
  await E(() => { const l = window.__game.G.logic; l.cloud = -0.75; l.vel = 0; });
  await E(() => { const l = window.__game.G.logic; for (const f of l.f) { f.stunT = 0; f.blockT = 0; } l.f[0].special = 100; l.f[0].gas = 100; l.press(0); l.f[0].pressure = 0.8; l.release(0); cap('필살 방귀', { size: 150, fill: '#FF7BD8', sub: '이건 반칙 아니냐고 💀' }); });
  await sleep(3600);
  await E(() => { const l = window.__game.G.logic; l.cloud = 0.35; l.vel = 0; });
  await E(() => { const l = window.__game.G.logic; l.clashCd = 0; for (const f of l.f) { f.gas = 100; f.stunT = 0; f.blockT = 0; } l.press(0); l.f[0].pressure = 0.8; l.release(0); l.press(1); l.f[1].pressure = 0.8; l.release(1); cap('방귀끼리 정면충돌 💥', { sub: '이게 되네' }); });
  // 힘겨루기 탭: 타이밍 맞춰 누르기
  for (let beat = 0; beat < 3; beat++) {
    for (let i = 0; i < 400; i++) { const st = await E(() => { const l = window.__game.G.logic; return l.clash ? { bt: l.clash.bt, tg: l.clashTarget(), beat: l.clash.beat, tapped: !!l.clash.taps[0] } : null; }); if (!st) break; if (st.beat === beat && !st.tapped && st.bt >= st.tg - 0.02) break; await sleep(10); }
    await E(() => { const g = window.__game.G; if (g.logic.clash) act(g, 0, 'press'); }); await sleep(60); await E(() => { const g = window.__game.G; act(g, 0, 'release'); });
  }
  await sleep(1600);
  await sleep(1400);
  await E(() => { const l = window.__game.G.logic; l.cloud = 0.93; l.vel = 1.5; l.f[0].gas = 100; l.press(0); l.f[0].pressure = 0.8; l.release(0); });
  await sleep(500);
  await E(() => cap('이김 ㅋ', { size: 150, fill: '#FFD25F', sub: '친구 표정 실화냐' }));
  await sleep(2200);
  await E(() => cap(null)); await sleep(500);
  const st = await E(() => ({ state: window.__game.G.state, over: window.__game.G.logic.roundOver, cloud: window.__game.G.logic.cloud }));
  console.log('state', JSON.stringify(st));
  await E(() => { window.__end = performance.now(); cap(null); play('mega'); });
  await sleep(3800);
  const data = await E(() => new Promise(res => { window.__rec.onstop = async () => { const blob = new Blob(window.__chunks, { type: 'video/webm' }); const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); res(btoa(s)); }; window.__rec.stop(); }));
  fs.writeFileSync('raw.webm', Buffer.from(data, 'base64'));
  console.log('errors', errs.slice(0, 5)); await b.close();
})();
