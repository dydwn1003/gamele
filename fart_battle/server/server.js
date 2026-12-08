// 방귀 대결 온라인 서버
//  - HTTP: 게임 페이지(web/fart_battle.html)를 그대로 내려준다 → 주소 하나로 접속
//  - WebSocket(/ws): 로비(접속자 수·공개방 목록), 방 만들기(공개/비밀 코드), 코드 입장, 랜덤 매칭,
//    경기 중 메시지 중계. 게임 규칙 계산은 방장(host) 브라우저가 하고 서버는 중계만 한다.
// 실행: npm install && npm start   (PORT 환경변수, 기본 8080)
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = Number(process.env.PORT) || 8080;
const PAGE = process.env.GAME_PAGE || path.join(__dirname, "..", "web", "fart_battle.html");
const MAX_MSG = 16 * 1024;
const RELAY_DELAY_MS = Number(process.env.RELAY_DELAY_MS) || 0; // 테스트용: 네트워크 지연 흉내
const FIGHTERS = ["puang", "kid", "grandma", "muscle", "pig", "doctor", "king", "penguin", "ninja", "polar", "lava_boar", "fire_bear", "legend"];

const MANIFEST = JSON.stringify({
  id: "/", name: "방귀 대결", short_name: "방귀 대결", description: "방귀 빔으로 밀어내는 대결 게임", start_url: "/?app=1", scope: "/", display: "standalone", orientation: "portrait",
  background_color: "#2A2138", theme_color: "#2A2138", lang: "ko",
  icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
});
// 앱 설치용: 서비스 워커(네트워크 우선, 끊기면 마지막으로 받은 게임 페이지) + PNG 아이콘
const SW = `const C = "fart-v1";
self.addEventListener("install", e => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET" || new URL(r.url).origin !== location.origin || r.url.includes("/api/")) return;
  if (r.mode === "navigate") e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(C).then(c => c.put("/", cp)); return res; }).catch(() => caches.match("/")));
});`;
const PNG = {}; for (const n of [192, 512]) { try { PNG[n] = fs.readFileSync(path.join(__dirname, "icons", "icon-" + n + ".png")); } catch (e) {} }
let OG = null; try { OG = fs.readFileSync(path.join(__dirname, "icons", "og.png")); } catch (e) {}

// 검색 노출(SEO): 대표 주소·설명·미리보기 이미지·구조화 데이터. 소유 확인 코드는 Render 환경변수로 넣는다.
const SITE = (process.env.SITE_URL || "https://fart-battle.onrender.com").replace(/\/+$/, "");
const SEO_TITLE = "방귀 대결 - 친구랑 방귀로 싸우는 웃긴 무료 웹게임";
const SEO_DESC = "방귀 대결! 연타로 방귀 빔을 쏴서 상대를 밀어내는 무료 웹게임. 설치 없이 바로, 친구와 온라인 대결·방귀 로켓 랭킹까지. 모바일·PC 모두 가능.";
const attr = (t) => String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
// 소유 확인 태그: <head> 바로 다음 맨 앞에 둔다 (검사기가 앞부분만 본다)
const VERIFY_HEAD = [
  `<meta name="google-site-verification" content="${attr(process.env.GOOGLE_SITE_VERIFICATION || "eYix3gAtNm6Aw6spnfUZEeNXQvyZ-SeTHaM1LJcDGv0")}">`,
  `<meta name="naver-site-verification" content="${attr(process.env.NAVER_SITE_VERIFICATION || "6e0c008dbb0a138a363cfd9b5d612e96a6352dcf")}">`,
].filter(Boolean).join("\n");
const SEO_HEAD = [
  `<meta name="description" content="${attr(SEO_DESC)}">`,
  `<meta name="keywords" content="방귀 대결, 방귀대결, 방귀 게임, 방구 대결, 방구 게임, 웃긴 게임, 무료 웹게임, 친구랑 하는 게임, 2인 게임, 온라인 대결">`,
  `<meta name="robots" content="index, follow">`,
  `<link rel="canonical" href="${SITE}/">`,
  `<meta property="og:type" content="website">`,
  `<meta property="og:site_name" content="방귀 대결">`,
  `<meta property="og:locale" content="ko_KR">`,
  `<meta property="og:title" content="${attr(SEO_TITLE)}">`,
  `<meta property="og:description" content="${attr(SEO_DESC)}">`,
  `<meta property="og:url" content="${SITE}/">`,
  `<meta property="og:image" content="${SITE}/og.png">`,
  `<meta property="og:image:width" content="1200">`,
  `<meta property="og:image:height" content="630">`,
  `<meta name="twitter:card" content="summary_large_image">`,
  `<meta name="twitter:title" content="${attr(SEO_TITLE)}">`,
  `<meta name="twitter:description" content="${attr(SEO_DESC)}">`,
  `<meta name="twitter:image" content="${SITE}/og.png">`,
  `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "VideoGame", name: "방귀 대결", alternateName: ["방귀대결", "방구 대결"], url: SITE + "/", image: SITE + "/og.png", description: SEO_DESC, inLanguage: "ko", genre: ["캐주얼", "대전", "파티 게임"], gamePlatform: ["웹 브라우저", "모바일", "PC"], applicationCategory: "Game", playMode: ["SinglePlayer", "MultiPlayer"], offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" } }).replace(/</g, "\\u003c")}</script>`,
].filter(Boolean).join("\n");
const ROBOTS = `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`;
const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n`;
const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="#2A2138"/><circle cx="54" cy="70" r="30" fill="#6B5A70"/><circle cx="80" cy="66" r="22" fill="#7A6A80"/><circle cx="104" cy="60" r="14" fill="#C8F07A"/><circle cx="114" cy="48" r="9" fill="#C8F07A"/><circle cx="40" cy="64" r="4" fill="#1A1A1A"/><circle cx="26" cy="74" r="7" fill="#FF8FB8"/></svg>`;

// ───── HTTP ─────
const server = http.createServer((req, res) => {
  const url = (req.url || "/").split("?")[0];
  if (url === "/" || url === "/index.html") {
    fs.readFile(PAGE, (err, buf) => {
      if (err) { res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }); res.end("게임 페이지를 찾을 수 없어요: " + PAGE); return; }
      // 홈 화면에 추가했을 때 앱처럼 열리도록 manifest 연결
      const html = "<!doctype html>\n<html lang=\"ko\">\n<head>\n" + buf.toString("utf8").replace("<meta charset=\"utf-8\">", "<meta charset=\"utf-8\">\n" + VERIFY_HEAD + "\n<link rel=\"manifest\" href=\"/manifest.webmanifest\">\n<link rel=\"icon\" href=\"/icon.svg\">\n<link rel=\"apple-touch-icon\" href=\"/icon-192.png\">\n<meta name=\"apple-mobile-web-app-title\" content=\"방귀 대결\">\n<meta name=\"mobile-web-app-capable\" content=\"yes\">\n<meta name=\"theme-color\" content=\"#2A2138\">\n<meta name=\"apple-mobile-web-app-capable\" content=\"yes\">\n" + SEO_HEAD).replace(/<title>[^<]*<\/title>/, "<title>" + SEO_TITLE + "</title>").replace("</style>\n", "</style>\n</head>\n<body>\n");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" }); res.end(html);
    });
  } else if (url === "/manifest.webmanifest") { res.writeHead(200, { "content-type": "application/manifest+json" }); res.end(MANIFEST); }
  else if (url === "/sw.js") { res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" }); res.end(SW); }
  else if ((url === "/icon-192.png" || url === "/icon-512.png") && PNG[url.match(/\d+/)[0]]) { res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400" }); res.end(PNG[url.match(/\d+/)[0]]); }
  else if (url === "/apple-touch-icon.png" && PNG[192]) { res.writeHead(200, { "content-type": "image/png" }); res.end(PNG[192]); }
  else if (/^\/google[0-9a-z]+\.html$/.test(url)) { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end("google-site-verification: " + url.slice(1)); } // 구글 서치 콘솔 HTML 파일 확인
  else if (url === "/robots.txt") { res.writeHead(200, { "content-type": "text/plain; charset=utf-8" }); res.end(ROBOTS); }
  else if (url === "/sitemap.xml") { res.writeHead(200, { "content-type": "application/xml; charset=utf-8" }); res.end(SITEMAP); }
  else if (url === "/og.png" && OG) { res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400" }); res.end(OG); }
  else if (url === "/icon.svg") { res.writeHead(200, { "content-type": "image/svg+xml" }); res.end(ICON); }
  else if (url === "/api/fly/top" && req.method === "GET") flyTop(req, res);
  else if (url === "/api/fly" && req.method === "POST") flyPost(req, res);
  else if (url === "/health") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ ok: true, online: clients.size, rooms: rooms.size, rank: UP_URL && UP_TOKEN ? "upstash" : "memory" })); }
  else { res.writeHead(404); res.end(); }
});

// ───── 방귀 로켓 랭킹 ─────
// 저장: UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN 이 있으면 Upstash Redis(무료, 영구 저장)에,
//       없으면 서버 메모리 + 파일(FLY_FILE). 무료 Render 는 잠들거나 재배포하면 파일이 지워져 랭킹이 초기화됨.
const FLY_MAX_M = 5000, FLY_TOP = 50;
const FLY_FILE = process.env.FLY_FILE || path.join(__dirname, "fly_rank.json");
const UP_URL = (process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/$/, ""), UP_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || "";
const flyMem = new Map(); // id → { n: 이름, m: 거리 }
try { for (const [id, v] of Object.entries(JSON.parse(fs.readFileSync(FLY_FILE, "utf8")))) flyMem.set(id, v); } catch (e) {}
let flySaveT = null;
function flySaveSoon() { if (flySaveT) return; flySaveT = setTimeout(() => { flySaveT = null; fs.writeFile(FLY_FILE, JSON.stringify(Object.fromEntries(flyMem)), () => {}); }, 2000); }
async function redis(cmds) { // Upstash REST pipeline
  const r = await fetch(UP_URL + "/pipeline", { method: "POST", headers: { authorization: "Bearer " + UP_TOKEN, "content-type": "application/json" }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error("redis " + r.status); return (await r.json()).map(x => x.result);
}
async function flySubmit(id, name, m) {
  if (UP_URL && UP_TOKEN) { await redis([["ZADD", "fly", "GT", String(m), id], ["HSET", "fly:name", id, name]]); return; }
  const cur = flyMem.get(id); if (!cur || m > cur.m || cur.n !== name) { flyMem.set(id, { n: name, m: Math.max(m, cur ? cur.m : 0) }); flySaveSoon(); }
}
async function flyBoard(id) {
  if (UP_URL && UP_TOKEN) {
    const [top, total, rank, mine] = await redis([["ZREVRANGE", "fly", "0", String(FLY_TOP - 1), "WITHSCORES"], ["ZCARD", "fly"], ["ZREVRANK", "fly", id || "-"], ["ZSCORE", "fly", id || "-"]]);
    const ids = []; for (let i = 0; i < top.length; i += 2) ids.push(top[i]);
    const names = ids.length ? (await redis([["HMGET", "fly:name", ...ids]]))[0] : [];
    return { top: ids.map((x, i) => ({ n: names[i] || "?", m: Number(top[i * 2 + 1]), me: x === id })), total, rank: rank == null ? null : rank + 1, best: mine == null ? null : Number(mine) };
  }
  const all = [...flyMem.entries()].sort((a, b) => b[1].m - a[1].m), i = all.findIndex(e => e[0] === id);
  return { top: all.slice(0, FLY_TOP).map(([x, v]) => ({ n: v.n, m: v.m, me: x === id })), total: all.length, rank: i < 0 ? null : i + 1, best: i < 0 ? null : all[i][1].m };
}
const flyLast = new Map(); // 같은 기기에서 너무 자주 올리기 방지
function json(res, code, obj) { res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(obj)); }
function flyTop(req, res) {
  const id = new URL(req.url, "http://x").searchParams.get("id") || "";
  flyBoard(/^[a-z0-9]{8,24}$/.test(id) ? id : "").then(b => json(res, 200, b), e => json(res, 500, { error: String(e.message || e) }));
}
function flyPost(req, res) {
  let body = ""; req.on("data", d => { body += d; if (body.length > 2048) req.destroy(); });
  req.on("end", () => {
    let d; try { d = JSON.parse(body); } catch (e) { return json(res, 400, { error: "bad json" }); }
    const id = String(d.id || ""), m = Math.round(Number(d.m) * 10) / 10, name = cleanName(d.name);
    if (!/^[a-z0-9]{8,24}$/.test(id) || !(m > 0 && m <= FLY_MAX_M)) return json(res, 400, { error: "bad score" });
    const now = Date.now(); if (now - (flyLast.get(id) || 0) < 1500) return json(res, 429, { error: "too fast" }); flyLast.set(id, now);
    flySubmit(id, name, m).then(() => flyBoard(id)).then(b => json(res, 200, b), e => json(res, 500, { error: String(e.message || e) }));
  });
}

// ───── 로비 상태 ─────
const clients = new Map(); // id → client { id, ws, name, fighter, room, queued, match }
const rooms = new Map();   // code → { code, public, host, created }
let queue = [];            // 랜덤 매칭 대기 (client id)
let nextId = 1;

function send(c, msg) { if (c && c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); }
function cleanName(s) { s = String(s || "").replace(/[\u0000-\u001f<>&"'`]/g, "").trim().slice(0, 12); return s || "뿡뿡이"; }
function cleanTitle(s, fallback) { s = String(s || "").replace(/[\u0000-\u001f<>&"'`]/g, "").replace(/\s+/g, " ").trim().slice(0, 20); return s || fallback; }
function cleanPw(s) { return String(s || "").replace(/\s/g, "").slice(0, 8); }
function newKey() { let k = ""; for (let i = 0; i < 10; i++) k += "abcdefghijkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 32)]; return k; }
function cosId(v) { v = String(v || ""); return /^[a-z_]{0,12}$/.test(v) ? v : ""; }
function newCode() { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; for (;;) { let c = ""; for (let i = 0; i < 4; i++) c += A[Math.floor(Math.random() * A.length)]; if (!rooms.has(c)) return c; } }
function roomList() {
  return [...rooms.values()].filter(r => r.public).sort((a, b) => a.created - b.created).slice(0, 30)
    .map(r => { const h = clients.get(r.host); return { code: r.code, title: r.title, locked: !!r.pw, name: h ? h.name : "?", fighter: h ? h.fighter : "puang", age: Math.floor((Date.now() - r.created) / 1000) }; });
}
let lobbyDirty = false;
function markLobby() { lobbyDirty = true; }
setInterval(() => { if (rooms.size) lobbyDirty = true; }, 5000); // 대기 시간 표시 갱신
setInterval(() => {
  if (!lobbyDirty) return; lobbyDirty = false;
  const msg = { t: "lobby", online: clients.size, rooms: roomList(), waiting: queue.length };
  for (const c of clients.values()) if (!c.match) send(c, msg);
}, 300);

function leaveWaiting(c) {
  if (c.room) { rooms.delete(c.room); c.room = null; markLobby(); }
  if (c.queued) { queue = queue.filter(id => id !== c.id); c.queued = false; markLobby(); }
}
function startMatch(host, guest) {
  const room = host.room && rooms.get(host.room), title = room ? room.title : "";
  leaveWaiting(host); leaveWaiting(guest);
  host.match = guest.id; guest.match = host.id;
  const seed = Math.floor(Math.random() * 1e9);
  send(host, { t: "start", role: "host", title, opp: { name: guest.name, fighter: guest.fighter, beam: guest.beam || "", hat: guest.hat || "" }, seed });
  send(guest, { t: "start", role: "guest", title, opp: { name: host.name, fighter: host.fighter, beam: host.beam || "", hat: host.hat || "" }, seed });
  markLobby();
}
function endMatch(c, why) {
  const o = clients.get(c.match); c.match = null;
  if (o && o.match === c.id) { o.match = null; send(o, { t: "opp_left", why }); }
  markLobby();
}

// ───── WebSocket ─────
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: MAX_MSG });
wss.on("connection", ws => {
  const c = { id: nextId++, ws, name: "뿡뿡이", fighter: "puang", room: null, queued: false, match: null, alive: true };
  clients.set(c.id, c);
  ws.on("pong", () => { c.alive = true; });
  ws.on("message", raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.t !== "string") return;
    switch (m.t) {
      case "hello":
        c.name = cleanName(m.name); c.fighter = FIGHTERS.includes(m.fighter) ? m.fighter : "puang";
        c.beam = cosId(m.beam); c.hat = cosId(m.hat); // 꾸미기 (빔 색·모자): 짧은 영문 id 만
        send(c, { t: "welcome", id: c.id }); markLobby(); break;
      case "ping": send(c, { t: "pong", at: m.at }); break;
      case "create": { // 방 만들기: public=true 면 목록에 공개, false 면 코드로만 입장
        if (c.match) return; leaveWaiting(c);
        // public=true: 로비 목록에 방 제목으로 뜸. pw 가 있으면 🔒 비밀방(비밀번호 입장). 초대 링크(key)는 비밀번호 없이 입장
        const code = newCode(), title = cleanTitle(m.title, c.name + "의 방"), pw = m.public ? cleanPw(m.pw) : "", key = newKey();
        rooms.set(code, { code, public: !!m.public, title, pw, key, host: c.id, created: Date.now() }); c.room = code;
        send(c, { t: "room", code, public: !!m.public, title, pw, key }); markLobby(); break;
      }
      case "join": { // 코드 입장 / 목록에서 입장 (방 제목은 start 메시지로 양쪽에 전달)
        if (c.match) return;
        const code = String(m.code || "").toUpperCase().trim(), r = rooms.get(code), h = r && clients.get(r.host);
        if (!r || !h || h === c) { send(c, { t: "error", msg: "방을 찾을 수 없어요 (이미 시작했거나 닫힌 방)" }); return; }
        if (r.pw && String(m.key || "") !== r.key && cleanPw(m.pw) !== r.pw) { send(c, { t: "need_pw", code, title: r.title, wrong: m.pw != null }); return; }
        startMatch(h, c); break;
      }
      case "quick": { // 랜덤 매칭: 대기열 상대 → 공개방 → 없으면 대기
        if (c.match) return; leaveWaiting(c);
        const other = queue.map(id => clients.get(id)).find(o => o && o !== c && !o.match);
        if (other) { startMatch(other, c); return; }
        const open = [...rooms.values()].filter(r => r.public && !r.pw).sort((a, b) => a.created - b.created)[0];
        if (open && clients.get(open.host)) { startMatch(clients.get(open.host), c); return; }
        queue.push(c.id); c.queued = true; send(c, { t: "queued" }); markLobby(); break;
      }
      case "cancel": leaveWaiting(c); send(c, { t: "cancelled" }); break;
      case "relay": { // 경기 중 메시지 중계 (방장 ↔ 손님)
        const o = clients.get(c.match); if (!o || o.match !== c.id) break;
        if (RELAY_DELAY_MS) setTimeout(() => send(o, { t: "relay", d: m.d }), RELAY_DELAY_MS); else send(o, { t: "relay", d: m.d });
        break;
      }
      case "leave": if (c.match) endMatch(c, "left"); break;
    }
  });
  ws.on("close", () => { leaveWaiting(c); if (c.match) endMatch(c, "disconnected"); clients.delete(c.id); markLobby(); });
  markLobby();
});
// 끊긴 연결 정리
setInterval(() => { for (const c of clients.values()) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; try { c.ws.ping(); } catch (e) {} } }, 15000);

server.listen(PORT, () => console.log(`방귀 대결 서버: http://localhost:${PORT}  (게임 페이지: ${PAGE})`));
