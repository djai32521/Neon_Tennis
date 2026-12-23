/* 네온 테니스 — Google AI Studio(Gemini API) + Three.js 3D 아케이드 테니스
 * Gemini 역할: ① 콘셉트 → 라이벌 캐릭터(능력치·스타일·색·도발 대사, 구조화 출력) → AI 상대의 실제 플레이에 반영
 *              ② 경기 기록 → AI 코치 분석(등급·강점·보완점·연습법)
 * 키가 없으면 기본 라이벌 3명, ?demo 는 사전 생성 라이벌·분석으로 모든 AI 기능 체험. 웹캠 스윙은 선택(동작 감지, 영상은 기기 밖으로 전송 안 함) */
import * as THREE from "three";
import { $, $$, DEMO, S, initCore, t, esc, applyI18n, setupChrome, toast, gemini, langName, tone, noise } from "./core.js";

initCore("neontennis");

/* ---------- 코트 규격(m) ---------- */
const HW = 4.115, HL = 11.885, SVC = 6.4, NET_H = 0.914, R = 0.1, GRAV = 11, WIN_PTS = 7;
const NEON = ["#00f0ff", "#ff3df2", "#c6ff3d", "#ffb020", "#7a5cff", "#ff4d6d", "#3dffb0", "#ffffff"];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/* ---------- 렌더러·장면 ---------- */
const canvas = $("#cv");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#07021a");
scene.fog = new THREE.Fog("#07021a", 40, 120);
const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 300);
scene.add(new THREE.HemisphereLight("#8fb8ff", "#2a0b45", 1.1));
const sun = new THREE.DirectionalLight("#ffffff", 1.4); sun.position.set(-6, 14, 10); scene.add(sun);

const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
const glowMat = (c, op = 0.28) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });

// 바닥·그리드
const floor = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), basic("#090322")); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02; scene.add(floor);
const grid = new THREE.GridHelper(200, 80, "#ff3df2", "#3a1670"); grid.position.y = -0.01; grid.material.transparent = true; grid.material.opacity = 0.45; scene.add(grid);
// 코트면
const court = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2 + 3.2, HL * 2 + 6), basic("#0d1a5e")); court.rotation.x = -Math.PI / 2; scene.add(court);
const inner = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, HL * 2), basic("#12297a")); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.002; scene.add(inner);
function line(x1, z1, x2, z2, c = "#9ffcff") {
  const w = 0.06, len = Math.hypot(x2 - x1, z2 - z1), cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, ang = Math.atan2(x2 - x1, z2 - z1);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.01, len), basic(c)); m.position.set(cx, 0.006, cz); m.rotation.y = ang; scene.add(m);
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.005, len + 0.2), glowMat(c, 0.22)); g.position.set(cx, 0.004, cz); g.rotation.y = ang; scene.add(g);
}
line(-HW, -HL, HW, -HL); line(-HW, HL, HW, HL); line(-HW, -HL, -HW, HL); line(HW, -HL, HW, HL);
line(-HW, -SVC, HW, -SVC); line(-HW, SVC, HW, SVC); line(0, -SVC, 0, SVC);
line(0, -HL, 0, -HL + 0.3); line(0, HL, 0, HL - 0.3);
// 네트
{
  const c = document.createElement("canvas"); c.width = 256; c.height = 32; const g = c.getContext("2d");
  g.strokeStyle = "rgba(160,250,255,.55)"; g.lineWidth = 1; for (let x = 0; x <= 256; x += 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 32); g.stroke(); } for (let y = 0; y <= 32; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = 3;
  const net = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2 + 1.4, NET_H), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false })); net.position.set(0, NET_H / 2, 0); scene.add(net);
  const band = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 + 1.4, 0.07, 0.04), basic("#ffffff")); band.position.set(0, NET_H, 0); scene.add(band);
  const bandG = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 + 1.6, 0.3, 0.1), glowMat("#00f0ff", 0.25)); bandG.position.copy(band.position); scene.add(bandG);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.07, 8), basic("#ff3df2")); p.position.set(s * (HW + 0.7), 0.53, 0); scene.add(p); }
}
// 네온 스카이라인 + 신스 태양
{
  const mat1 = new THREE.LineBasicMaterial({ color: "#ff3df2", transparent: true, opacity: 0.8 }), mat2 = new THREE.LineBasicMaterial({ color: "#00f0ff", transparent: true, opacity: 0.8 });
  const fill = basic("#0b0428");
  for (let i = 0; i < 70; i++) {
    const a = rand(-Math.PI * 0.95, Math.PI * 0.95) - Math.PI / 2, r = rand(38, 70), h = rand(4, 22), w = rand(3, 7);
    const x = Math.cos(a) * r * 1.2, z = Math.sin(a) * r - 10; if (z > 20 || (Math.abs(x) < 26 && z < -20)) continue;
    const geo = new THREE.BoxGeometry(w, h, w); const b = new THREE.Mesh(geo, fill); b.position.set(x, h / 2, z); scene.add(b);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), Math.random() < 0.5 ? mat1 : mat2); e.position.copy(b.position); scene.add(e);
  }
  const c = document.createElement("canvas"); c.width = 256; c.height = 256; const g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "#ffe35c"); gr.addColorStop(0.55, "#ff4fa3"); gr.addColorStop(1, "#7a2cff");
  g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 126, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = "destination-out"; for (let i = 0; i < 9; i++) g.fillRect(0, 140 + i * 13, 256, 3 + i * 0.9);
  const sunM = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, fog: false, depthWrite: false }));
  sunM.position.set(0, 14, -110); scene.add(sunM);
}

/* ---------- 선수 ---------- */
function makePlayer(color) {
  const g = new THREE.Group();
  const bodyM = new THREE.MeshStandardMaterial({ color: "#1b1446", emissive: color, emissiveIntensity: 0.35, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.8, 4, 10), bodyM); body.position.y = 0.95; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshStandardMaterial({ color: "#2a2060", emissive: color, emissiveIntensity: 0.2 })); head.position.y = 1.78; g.add(head);
  const visor = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 20, Math.PI), basic(color)); visor.position.set(0, 1.8, 0); visor.rotation.x = Math.PI / 2; g.add(visor);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.03, 6, 24), basic(color)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.45, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01; g.add(shadow);
  // 라켓(어깨 피벗)
  const pivot = new THREE.Group(); pivot.position.set(0.3, 1.25, 0); g.add(pivot);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), basic("#dddddd")); handle.rotation.z = Math.PI / 2; handle.position.x = 0.35; pivot.add(handle);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 22), basic(color)); frame.position.x = 0.78; frame.rotation.y = Math.PI / 2; frame.scale.set(1, 1.25, 1); pivot.add(frame);
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.19, 16), glowMat(color, 0.35)); strings.position.x = 0.78; strings.rotation.y = Math.PI / 2; strings.scale.set(1, 1.25, 1); pivot.add(strings);
  scene.add(g);
  return { g, pivot, bodyM, ring, visor, frame, strings, setColor(c) { bodyM.emissive.set(c); head.material.emissive.set(c); visor.material.color.set(c); ring.material.color.set(c); frame.material.color.set(c); strings.material.color.set(c); } };
}
const youM = makePlayer("#00f0ff"), oppM = makePlayer("#ff3df2");

/* ---------- 공 ---------- */
const ballM = new THREE.Mesh(new THREE.SphereGeometry(R * 1.3, 16, 12), basic("#e2ff4d")); scene.add(ballM);
const ballGlow = new THREE.Mesh(new THREE.SphereGeometry(R * 3.2, 12, 10), glowMat("#c6ff3d", 0.25)); scene.add(ballGlow);
const ballSh = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.55, depthWrite: false })); ballSh.rotation.x = -Math.PI / 2; ballSh.position.y = 0.012; scene.add(ballSh);
const TRAIL = 18, trailPos = new Float32Array(TRAIL * 3);
const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3));
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: "#c6ff3d", transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending })); scene.add(trail);
const marks = [];
function bounceMark(x, z, ok) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 20), glowMat(ok ? "#00f0ff" : "#ff4d6d", 0.9)); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.015, z); scene.add(m); marks.push({ m, t: 0 });
}

/* ---------- 상태 ---------- */
const G = {
  phase: "menu", you: 0, opp: 0, server: "you", pointNo: 0, rally: 0, wait: 0, msg: "",
  rival: null, rivals: [], aiRival: null, cam: false, assist: false, stats: null, coachDone: false,
};
const P = { x: 0, z: HL + 0.6, tx: 0, swing: 0, lob: false, aimHold: 0, ptr: false, vx: 0 };
const O = { x: 0, z: -HL - 0.6, tx: 0, tz: -HL - 0.6, swing: 0, err: false, reach: true, lob: false };
const B = { p: new THREE.Vector3(0, 1, HL), v: new THREE.Vector3(), live: false, last: null, bounces: 0, toss: null, hist: [] };
function newStats() { return { pts: 0, lost: 0, winners: 0, errors: 0, net: 0, perfect: 0, hits: 0, lobs: 0, aces: 0, longest: 0, rallies: [] }; }

/* ---------- 타구 계산: 목표 지점·비행시간으로 초기 속도 ---------- */
function launch(from, tx, tz, T, minClear = 0.3) {
  let v;
  for (let k = 0; k < 14; k++) {
    v = new THREE.Vector3((tx - from.x) / T, 0, (tz - from.z) / T);
    v.y = (R - from.y + 0.5 * GRAV * T * T) / T;
    const tn = (0 - from.z) / v.z;
    if (tn <= 0 || tn >= T) break;
    const yn = from.y + v.y * tn - 0.5 * GRAV * tn * tn;
    if (yn > NET_H + minClear) break;
    T *= 1.08;
  }
  B.p.copy(from); B.v.copy(v); B.live = true; B.bounces = 0; B.toss = null;
}
// 앞으로의 궤적을 미리 계산 → 받는 쪽이 설 x 위치
function predict(sideZ) {
  const p = B.p.clone(), v = B.v.clone(); let bounced = B.bounces, best = null;
  for (let i = 0; i < 400; i++) {
    const dt = 1 / 60; v.y -= GRAV * dt; p.addScaledVector(v, dt);
    if (p.y < R && v.y < 0) { p.y = R; v.y *= -0.72; v.x *= 0.92; v.z *= 0.92; bounced++; if (bounced >= 2) break; }
    if (bounced >= 1 && Math.sign(p.z) === Math.sign(sideZ) && Math.abs(p.z) >= Math.abs(sideZ) - 0.6) { best = { x: p.x, z: p.z, t: i / 60, y: p.y }; break; }
    if (bounced >= 1 && v.y < 0 && p.y < 1.1 && Math.sign(p.z) === Math.sign(sideZ)) best = best || { x: p.x, z: p.z, t: i / 60, y: p.y };
  }
  return best || { x: p.x, z: sideZ, t: 1, y: 1 };
}

/* ---------- 점수·진행 ---------- */
function serverFor(n) { return n === 0 ? G.first : Math.floor((n - 1) / 2) % 2 === 0 ? (G.first === "you" ? "opp" : "you") : G.first; }
function setupServe() {
  G.server = serverFor(G.pointNo); G.rally = 0; G.phase = "serve"; G.wait = G.server === "opp" ? 1.2 : 0;
  const side = G.pointNo % 2 === 0 ? 1 : -1; // 듀스/애드 코트
  P.z = HL + 0.6; O.z = -HL - 0.6; O.tz = O.z;
  if (G.server === "you") { P.x = side * 1.2; P.tx = P.x; O.x = O.tx = -side * 1.5; }
  else { O.x = O.tx = -side * 1.2; P.x = P.tx = side * 1.5; }
  B.live = false; B.last = null; B.bounces = 0;
  const sv = G.server === "you" ? P : O;
  B.toss = { t: 0, x: sv.x + (G.server === "you" ? 0.35 : -0.35), z: sv.z + (G.server === "you" ? -0.3 : 0.3) };
  B.v.set(0, 0, 0); B.p.set(B.toss.x, 1.1, B.toss.z); B.hist = [];
  hud();
  if (G.server === "you") { $("#call").textContent = ""; toast(t("serveYou"), 1600); }
  else if (G.rival) say(pick(G.rival.taunts.serve));
  if (G.cam && G.server === "you") G.wait = 1.6; // 웹캠 모드: 자동 서브
  const mp = (G.you >= WIN_PTS - 1 && G.you > G.opp) || (G.opp >= WIN_PTS - 1 && G.opp > G.you);
  if (mp) setTimeout(() => G.phase === "serve" && call(t("setPoint")), 200);
}
function serve(who) {
  const sv = who === "you" ? P : O, dir = who === "you" ? -1 : 1, side = G.pointNo % 2 === 0 ? 1 : -1;
  const from = new THREE.Vector3(B.p.x, 2.55, B.p.z);
  const tx = (who === "you" ? -side : side) * rand(0.7, 3.2), tz = dir * rand(3.6, SVC - 0.4);
  const pow = who === "you" ? 1 : 0.85 + G.rival.power * 0.03;
  launch(from, tx, tz, rand(0.82, 0.95) / pow, 0.15);
  B.last = who; sv.swing = 0.28; G.phase = "rally"; G.rally = 1;
  if (who === "you") G.stats.hits++;
  tone([[220, 0.05], [660, 0.06]], "square", 0.08); noise(0.06, 0.3, 2500);
  aiPlan();
}
function pointTo(who, kind) {
  if (G.phase !== "rally") return;
  G.phase = "point"; G.wait = 1.7; B.live = false;
  const st = G.stats;
  if (who === "you") { G.you++; st.pts++; } else { G.opp++; st.lost++; }
  if (who === "you" && B.last === "you" && (kind === "winner" || kind === "ace")) st.winners++;
  if (kind === "ace" && who === "you") st.aces++;
  if (who === "opp" && B.last === "you" && (kind === "out" || kind === "net")) { st.errors++; if (kind === "net") st.net++; }
  st.longest = Math.max(st.longest, G.rally); st.rallies.push(G.rally);
  call(kind === "out" ? t("callOut") : kind === "net" ? t("callNet") : kind === "ace" ? t("callAce") : kind === "winner" ? t("callWinner") : t("callMiss"));
  if (who === "you") { tone([[523, 0.08], [784, 0.12]], "triangle", 0.14); say(pick(G.rival.taunts.lose)); }
  else { tone([[330, 0.1], [220, 0.18]], "sawtooth", 0.07); say(pick(G.rival.taunts.win)); }
  G.pointNo++; hud();
}
function checkEnd() {
  if ((G.you >= WIN_PTS || G.opp >= WIN_PTS) && Math.abs(G.you - G.opp) >= 2) { endMatch(); return true; }
  return false;
}

/* ---------- 상대 AI ---------- */
function aiPlan() {
  if (B.last !== "you") return;
  const pr = predict(O.z);
  const r = G.rival, speed = 3.2 + r.speed * 0.55;
  O.tx = clamp(pr.x + (Math.random() - 0.5) * 0.3, -HW - 2, HW + 2);
  O.tz = clamp(pr.z, -HL - 2.4, -HL + 3);
  O.reach = Math.abs(O.tx - O.x) / speed < pr.t + 0.15 + r.speed * 0.02;
  const fast = B.v.length() > 24;
  O.err = Math.random() < 0.04 + (10 - r.accuracy) * 0.022 + (fast ? 0.08 : 0);
  O.lob = r.style === "lob" ? Math.random() < 0.55 : Math.random() < 0.12;
}
function aiHit() {
  const r = G.rival, from = B.p.clone(); from.y = Math.max(from.y, 0.9);
  let tx, tz, T;
  const away = P.x > 0.5 ? -1 : P.x < -0.5 ? 1 : pick([-1, 1]);
  const width = clamp(0.35 + r.aggression * 0.06, 0.4, 0.92);
  tx = away * HW * rand(width * 0.6, width); tz = rand(6.5, HL - 1.2);
  if (r.style === "baseline") tx = away * HW * rand(0.65, 0.92);
  if (O.lob) { tz = rand(9, HL - 0.6); T = rand(1.9, 2.3); }
  else T = Math.hypot(tx - from.x, tz - from.z) / (15 + r.power * 1.5);
  if (O.err) { if (Math.random() < 0.5) tx = Math.sign(tx || 1) * (HW + rand(0.4, 1.4)); else tz = HL + rand(0.5, 2); }
  launch(from, tx, tz, T, O.err && Math.random() < 0.4 ? -0.5 : 0.25);
  B.last = "opp"; O.swing = 0.28; G.rally++;
  tone([[180 + r.power * 20, 0.05]], "square", 0.07); noise(0.05, 0.25, 2000);
}

/* ---------- 플레이어 타격 ---------- */
function inWindow() {
  if (!B.live || B.last !== "opp") return false;
  const dx = B.p.x - P.x, dz = B.p.z - P.z;
  return Math.abs(dx) < 1.7 && dz > -2.0 && dz < 0.7 && B.p.y < 2.9 && B.p.z > 0.5;
}
function playerSwing(lob = false) {
  if (G.phase === "serve" && G.server === "you" && G.wait <= 0 && B.toss) { B.toss.go = true; return; }
  if (P.swing > 0.08) return;
  P.swing = 0.3; P.lob = lob; P.hitDone = false;
  noise(0.05, 0.08, 900);
}
function tryPlayerHit() {
  if (P.swing <= 0 || P.hitDone || !inWindow()) return;
  P.hitDone = true;
  const dz = B.p.z - P.z, q = clamp(1 - Math.abs(dz + 0.45) / 1.3, 0, 1);
  const perfect = q > 0.78;
  let aim = 0;
  const kl = keys.has("ArrowLeft") || keys.has("KeyA"), kr = keys.has("ArrowRight") || keys.has("KeyD");
  if (kl || kr) aim = kl ? -1 : 1;
  else if (P.ptr) aim = clamp(P.vx / 6, -1, 1);
  else if (G.camAim) aim = G.camAim;
  else aim = (Math.random() - 0.5) * 1.2;
  aim += (dz + 0.45) * -0.5 * (B.p.x >= P.x ? 1 : -1); aim = clamp(aim, -1, 1);
  let tx = aim * HW * 0.82 + rand(-0.4, 0.4), tz = -rand(6, 10.8), T;
  const from = B.p.clone(); from.y = Math.max(from.y, 0.8);
  if (P.lob) { tz = -rand(9.2, HL - 0.5); T = rand(1.9, 2.25); G.stats.lobs++; pop(t("lobPop")); }
  else { const sp = 16 + q * 13; T = Math.hypot(tx - from.x, tz - from.z) / sp; }
  let clear = 0.28;
  if (q < 0.22 && Math.random() < 0.55) { if (Math.random() < 0.5) { tx = Math.sign(tx || 1) * (HW + rand(0.3, 1.3)); } else clear = -0.45; }
  launch(from, tx, tz, T, clear);
  B.last = "you"; G.rally++; G.stats.hits++;
  if (perfect && !P.lob) { G.stats.perfect++; pop(t("perfect")); tone([[880, 0.05], [1320, 0.09]], "square", 0.1); }
  else tone([[440 + q * 300, 0.06]], "square", 0.09);
  noise(0.06, 0.32, 2600);
  aiPlan();
}

/* ---------- 물리 ---------- */
function physics(dt) {
  if (!B.live) return;
  const prevZ = B.p.z;
  B.v.y -= GRAV * dt; B.p.addScaledVector(B.v, dt);
  // 네트
  if (prevZ * B.p.z <= 0 && prevZ !== 0) {
    if (B.p.y < NET_H + R * 0.6) { B.p.z = prevZ > 0 ? 0.12 : -0.12; B.v.z *= -0.15; B.v.x *= 0.3; tone([[120, 0.12]], "sawtooth", 0.06); pointTo(B.last === "you" ? "opp" : "you", "net"); return; }
  }
  if (B.p.y < R && B.v.y < 0) {
    B.p.y = R; B.v.y *= -0.72; B.v.x *= 0.9; B.v.z *= 0.9;
    const side = B.p.z > 0 ? "you" : "opp", inside = Math.abs(B.p.x) <= HW + 0.04 && Math.abs(B.p.z) <= HL + 0.04;
    tone([[150, 0.04]], "sine", 0.12);
    if (B.bounces === 0) {
      bounceMark(B.p.x, B.p.z, inside && side !== B.last);
      if (side === B.last) { pointTo(B.last === "you" ? "opp" : "you", "net"); return; }
      if (!inside) { pointTo(B.last === "you" ? "opp" : "you", "out"); return; }
      B.bounces = 1;
    } else {
      // 두 번 튀면 친 쪽 득점
      const ace = G.rally <= 1; pointTo(B.last, ace ? "ace" : "winner"); return;
    }
  }
  if (Math.abs(B.p.z) > HL + 9 || Math.abs(B.p.x) > HW + 9) pointTo(B.bounces ? B.last : B.last === "you" ? "opp" : "you", B.bounces ? "winner" : "out");
}

/* ---------- 메인 루프 ---------- */
const keys = new Set(); let last = 0, tt = 0;
function loop(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; tt += dt;
  if (G.phase === "serve" || G.phase === "rally" || G.phase === "point") update(dt);
  else idle(dt);
  render();
  requestAnimationFrame(loop);
}
function update(dt) {
  // 이동
  const sp = 7.2;
  let mv = 0;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) mv -= 1; if (keys.has("ArrowRight") || keys.has("KeyD")) mv += 1;
  if (mv) { P.tx = P.x + mv * 2; P.ptr = false; }
  if (keys.has("ArrowUp") || keys.has("KeyW")) P.z = Math.max(HL - 4, P.z - 4 * dt); if (keys.has("ArrowDown") || keys.has("KeyS")) P.z = Math.min(HL + 2, P.z + 4 * dt);
  if ((G.cam || G.assist) && G.phase === "rally" && B.last === "opp") { const pr = predict(P.z); P.tx = pr.x + 0.35; }
  if (G.phase !== "serve") { const d = P.tx - P.x, m = Math.sign(d) * Math.min(Math.abs(d), sp * dt); P.x = clamp(P.x + m, -HW - 2.5, HW + 2.5); }
  P.vx *= Math.pow(0.02, dt);
  // 상대
  const osp = 3.2 + G.rival.speed * 0.55;
  if (G.phase === "rally" && B.last === "you") {
    const d = O.tx - O.x; O.x += Math.sign(d) * Math.min(Math.abs(d), osp * dt);
    const dz = O.tz - O.z; O.z += Math.sign(dz) * Math.min(Math.abs(dz), osp * 0.6 * dt);
    if (B.live && B.bounces >= 1 && B.p.z < 0 && Math.abs(B.p.x - O.x) < 1.5 && Math.abs(B.p.z - O.z) < 1.3 && B.p.y < 2.9 && O.reach) aiHit();
  } else if (G.phase === "rally") { O.x += (clamp(-P.x * 0.2, -1.5, 1.5) - O.x) * dt * 1.5; O.z += (-HL - 0.6 - O.z) * dt; }
  // 스윙 타이머
  P.swing = Math.max(0, P.swing - dt); O.swing = Math.max(0, O.swing - dt);
  // 서브
  if (G.phase === "serve") {
    G.wait -= dt;
    const tb = B.toss;
    if (tb) {
      if (G.server === "opp" && G.wait <= 0 && !tb.go) tb.go = true;
      if (G.server === "you" && G.cam && G.wait <= 0 && !tb.go) tb.go = true;
      if (tb.go) { tb.t += dt; B.p.set(tb.x, 1.1 + Math.sin(Math.min(1, tb.t / 0.55) * Math.PI / 2) * 1.5, tb.z); if (tb.t > 0.55) serve(G.server); }
      else B.p.set(tb.x, 1.1 + Math.sin(tt * 3) * 0.05, tb.z);
    }
  }
  // 공 (서브스텝)
  if (G.phase === "rally") { const n = 4; for (let i = 0; i < n && G.phase === "rally"; i++) { physics(dt / n); tryPlayerHit(); } }
  else if (G.phase === "point") { if (B.p.y > R || Math.abs(B.v.y) > 0.5) { B.v.y -= GRAV * dt; B.p.addScaledVector(B.v, dt); if (B.p.y < R) { B.p.y = R; B.v.y *= -0.5; B.v.x *= 0.8; B.v.z *= 0.8; } } G.wait -= dt; if (G.wait <= 0 && !checkEnd()) setupServe(); }
  if (G.frameHud++ % 6 === 0) hudLive();
  camMotion();
}
function idle(dt) {
  // 메뉴 배경: 자동 랠리 연출
  P.x += (Math.sin(tt * 0.9) * 2 - P.x) * dt; O.x += (Math.sin(tt * 0.8 + 2) * 2 - O.x) * dt;
  const k = (tt * 0.6) % 2, f = k < 1 ? k : 2 - k;
  B.p.set(THREE.MathUtils.lerp(P.x, O.x, f), 1 + Math.sin(f * Math.PI) * 2.2, THREE.MathUtils.lerp(P.z - 0.5, O.z + 0.5, f));
  if (Math.abs(f - 0.02) < 0.02) P.swing = 0.25; if (Math.abs(f - 0.98) < 0.02) O.swing = 0.25;
  P.swing = Math.max(0, P.swing - dt); O.swing = Math.max(0, O.swing - dt);
}
function render() {
  youM.g.position.set(P.x, 0, P.z); oppM.g.position.set(O.x, 0, O.z); oppM.g.rotation.y = Math.PI;
  for (const [m, s] of [[youM, P.swing], [oppM, O.swing]]) { const k = s > 0 ? 1 - s / 0.3 : 0; m.pivot.rotation.y = s > 0 ? THREE.MathUtils.lerp(1.4, -1.6, k) : 0.9; m.pivot.rotation.z = s > 0 ? Math.sin(k * Math.PI) * 0.4 : -0.3; m.g.position.y = Math.abs(Math.sin(tt * 9)) * 0.03; }
  ballM.position.copy(B.p); ballGlow.position.copy(B.p); ballSh.position.set(B.p.x, 0.012, B.p.z); ballSh.scale.setScalar(1 + B.p.y * 0.25); ballSh.material.opacity = 0.55 / (1 + B.p.y * 0.5);
  B.hist.unshift(B.p.clone()); if (B.hist.length > TRAIL) B.hist.length = TRAIL;
  for (let i = 0; i < TRAIL; i++) { const h = B.hist[Math.min(i, B.hist.length - 1)] || B.p; trailPos.set([h.x, h.y, h.z], i * 3); }
  trailGeo.attributes.position.needsUpdate = true;
  for (let i = marks.length - 1; i >= 0; i--) { const mk = marks[i]; mk.t += 1 / 60; mk.m.scale.setScalar(1 + mk.t * 3); mk.m.material.opacity = Math.max(0, 0.9 - mk.t); if (mk.t > 1) { scene.remove(mk.m); marks.splice(i, 1); } }
  // 카메라: 플레이어 뒤
  const port = innerWidth < innerHeight;
  const cx = P.x * 0.4, cy = port ? 7.6 : 5.3, cz = P.z + (port ? 11 : 9.2);
  camera.position.x += (cx - camera.position.x) * 0.08; camera.position.y += (cy - camera.position.y) * 0.08; camera.position.z += (cz - camera.position.z) * 0.08;
  camera.lookAt(P.x * 0.2, 0.2, port ? -3 : -4.5);
  renderer.render(scene, camera);
  placeBubble();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 72 : 52; camera.updateProjectionMatrix();
}
addEventListener("resize", resize);

/* ---------- HUD ---------- */
function hud() {
  $("#sYou").textContent = G.you; $("#sOpp").textContent = G.opp;
  $("#srvYou").classList.toggle("on", G.server === "you"); $("#srvOpp").classList.toggle("on", G.server === "opp");
  if (G.rival) { $("#oppName").textContent = G.rival.name; document.documentElement.style.setProperty("--oc", G.rival.color); }
  hudLive();
}
function hudLive() { $("#sRally").textContent = t("rally", { n: G.rally }); }
function call(txt) { const el = $("#call"); el.textContent = txt; el.classList.remove("on"); void el.offsetWidth; el.classList.add("on"); }
function pop(txt) { const el = $("#pop"); el.textContent = txt; el.classList.remove("on"); void el.offsetWidth; el.classList.add("on"); }
let bubbleT = 0;
function say(txt) { if (!txt) return; const b = $("#bubble"); b.textContent = txt; b.hidden = false; clearTimeout(bubbleT); bubbleT = setTimeout(() => (b.hidden = true), 2200); }
const v3 = new THREE.Vector3();
function placeBubble() {
  const b = $("#bubble"); if (b.hidden) return;
  v3.set(O.x, 2.6, O.z).project(camera);
  b.style.left = ((v3.x + 1) / 2) * innerWidth + "px"; b.style.top = ((1 - v3.y) / 2) * innerHeight + "px";
}

/* ---------- 경기 시작·종료 ---------- */
function startMatch() {
  G.rival = G.rival || G.rivals[0];
  oppM.setColor(G.rival.color);
  G.you = 0; G.opp = 0; G.pointNo = 0; G.first = "you"; G.stats = newStats(); G.coachDone = false; G.frameHud = 0;
  $("#startScr").hidden = true; $("#endScr").hidden = true; $("#hud").hidden = false;
  $("#pad").hidden = !matchMedia("(pointer: coarse)").matches;
  $("#coach").innerHTML = esc(t("coachEmpty")); $("#coach").classList.add("muted");
  if ($("#camChk").checked && !G.cam) startCam();
  setupServe();
  say(G.rival.intro);
}
function endMatch() {
  G.phase = "end";
  const won = G.you > G.opp, st = G.stats;
  $("#endKick").textContent = won ? t("endKickWin") : t("endKickLose");
  $("#endTitle").innerHTML = `${won ? t("win") : t("lose")}<br>${t("endTitle", { you: G.you, opp: G.opp })}`;
  const k = [[t("kPts"), st.pts], [t("kWin"), st.winners], [t("kErr"), st.errors], [t("kPerf"), st.perfect], [t("kRally"), st.longest], [t("kHits"), st.hits], [t("kNet"), st.net], [t("kLob"), st.lobs]];
  $("#endKpis").innerHTML = k.map(([a, b]) => `<div class="kpi"><span>${a}</span><b>${b}</b></div>`).join("");
  $("#hud").hidden = true; $("#endScr").hidden = false;
  won ? tone([[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.3]], "square", 0.1) : tone([[392, 0.2], [330, 0.2], [262, 0.4]], "triangle", 0.12);
}

/* ---------- Gemini ---------- */
const RIVAL_SCHEMA = {
  type: "OBJECT",
  properties: {
    name: { type: "STRING", description: "짧은 이름(12자 이내)" }, title: { type: "STRING" }, intro: { type: "STRING", description: "한두 문장 소개" },
    style: { type: "STRING", enum: ["speed", "lob", "power", "baseline"] }, color: { type: "STRING", enum: NEON },
    speed: { type: "INTEGER", minimum: 1, maximum: 10 }, power: { type: "INTEGER", minimum: 1, maximum: 10 }, accuracy: { type: "INTEGER", minimum: 1, maximum: 10 }, aggression: { type: "INTEGER", minimum: 1, maximum: 10 },
    taunts: { type: "OBJECT", properties: { serve: { type: "ARRAY", items: { type: "STRING" } }, win: { type: "ARRAY", items: { type: "STRING" } }, lose: { type: "ARRAY", items: { type: "STRING" } } }, required: ["serve", "win", "lose"] },
  },
  required: ["name", "title", "intro", "style", "color", "speed", "power", "accuracy", "aggression", "taunts"],
};
function normRival(r) {
  const st = ["speed", "power", "accuracy", "aggression"]; for (const k of st) r[k] = clamp(Math.round(+r[k] || 5), 1, 10);
  const sum = st.reduce((a, k) => a + r[k], 0); if (sum > 27) for (const k of st) r[k] = clamp(Math.round(r[k] * 27 / sum), 1, 10);
  if (!NEON.includes(r.color)) r.color = "#c6ff3d"; if (!["speed", "lob", "power", "baseline"].includes(r.style)) r.style = "baseline";
  for (const k of ["serve", "win", "lose"]) { r.taunts = r.taunts || {}; r.taunts[k] = (r.taunts[k] || []).filter(Boolean).slice(0, 4); if (!r.taunts[k].length) r.taunts[k] = ["…"]; }
  r.id = "ai"; r.ai = true; return r;
}
async function genRival() {
  if (DEMO) {
    const btn = $("#genBtn"); btn.disabled = true; toast(t("generating"));
    setTimeout(() => { G.aiRival = { ...I18N[S.lang].demoRival }; G.rival = G.aiRival; renderRivals(); toast(t("genDone", { n: G.aiRival.name })); btn.disabled = false; tone([[523, 0.08], [784, 0.12]]); }, 1100);
    return;
  }
  if (!S.key) { toast(t("needKey")); $("#keyBtn").click(); return; }
  const btn = $("#genBtn"); btn.disabled = true; toast(t("generating"));
  try {
    const concept = $("#rivalIn").value.trim() || (S.lang === "ko" ? "네온 도시의 신비한 테니스 고수" : "a mysterious tennis master of the neon city");
    const r = await gemini(`Create a rival character for a neon 3D arcade tennis game. Concept: "${concept}".
Stats 1-10 (speed=court coverage, power=shot pace, accuracy=fewer errors, aggression=angles near lines); total around 24-27, give clear strengths AND weaknesses that fit the concept.
style: speed | lob (loves high lobs) | power | baseline (sharp angles). color: pick the neon color that fits.
taunts: 2-3 short lines each (serve = before serving, win = rival won the point, lose = rival lost the point), playful, max 30 chars.
Write name, title, intro and taunts in ${langName()}.`, RIVAL_SCHEMA, { temperature: 1 });
    G.aiRival = normRival(r); G.rival = G.aiRival; renderRivals(); toast(t("genDone", { n: G.aiRival.name }));
  } catch (e) { toast(t("fail") + ": " + e.message); }
  btn.disabled = false;
}
const COACH_SCHEMA = {
  type: "OBJECT",
  properties: { headline: { type: "STRING" }, grade: { type: "STRING", enum: ["S", "A+", "A", "B+", "B", "C+", "C", "D"] }, summary: { type: "STRING" },
    strengths: { type: "ARRAY", items: { type: "STRING" } }, improve: { type: "ARRAY", items: { type: "STRING" } }, drill: { type: "STRING" } },
  required: ["headline", "grade", "summary", "strengths", "improve", "drill"],
};
function coachHtml(c) {
  return `<p><span class="grade">${esc(c.grade)}</span><b>${esc(c.headline)}</b></p><p>${esc(c.summary)}</p>
  <h4>${t("strengths")}</h4><ul>${c.strengths.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
  <h4>${t("improve")}</h4><ul>${c.improve.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
  <h4>${t("drill")}</h4><p>${esc(c.drill)}</p>`;
}
async function coach() {
  const box = $("#coach"), st = G.stats, fill = (s) => String(s).replace(/\{(\w+)\}/g, (_, k) => ({ perf: st.perfect, err: st.errors, rally: st.longest }[k] ?? ""));
  if (DEMO || !S.key) {
    if (!DEMO) { toast(t("needKey")); $("#keyBtn").click(); return; }
    const d = I18N[S.lang].demoCoach; box.classList.remove("muted");
    box.innerHTML = coachHtml({ ...d, summary: fill(d.summary), strengths: d.strengths.map(fill), improve: d.improve.map(fill), drill: fill(d.drill) }); return;
  }
  const btn = $("#coachBtn"); btn.disabled = true; box.textContent = t("thinking");
  try {
    const data = { result: `${G.you}:${G.opp}`, rival: { name: G.rival.name, style: G.rival.style, speed: G.rival.speed, power: G.rival.power, accuracy: G.rival.accuracy, aggression: G.rival.aggression },
      pointsWon: st.pts, pointsLost: st.lost, winners: st.winners, unforcedErrors: st.errors, netErrors: st.net, perfectTimingHits: st.perfect, totalShots: st.hits, lobs: st.lobs, aces: st.aces, longestRally: st.longest, rallyLengths: st.rallies };
    const c = await gemini(`You are an upbeat but sharp tennis coach in a neon arcade tennis game. Review this match (JSON) and coach the player.
Mention concrete numbers. Strengths and improve: 2-3 items each. Drill: one concrete plan for the next match against this rival style.
Write everything in ${langName()}.\n${JSON.stringify(data)}`, COACH_SCHEMA, { temperature: 0.7 });
    box.classList.remove("muted"); box.innerHTML = coachHtml(c);
  } catch (e) { box.textContent = t("fail") + ": " + e.message; }
  btn.disabled = false;
}

/* ---------- 라이벌 카드 ---------- */
function renderRivals() {
  const L = I18N[S.lang];
  G.rivals = L.rivals.map((r) => ({ ...r }));
  if (DEMO && !G.aiRival) G.aiRival = { ...L.demoRival };
  else if (DEMO && G.aiRival?.id === "ai" && !G.aiRival.custom) G.aiRival = { ...L.demoRival };
  const list = G.aiRival ? [...G.rivals, G.aiRival] : G.rivals;
  const curId = G.rival?.id || (G.aiRival ? "ai" : "volt");
  G.rival = list.find((r) => r.id === curId) || list[0];
  const bar = (k, v) => `<div class="stat"><span>${t(k)}</span><i style="width:${v * 10}%"></i></div>`;
  $("#rivals").innerHTML = list.map((r) => `<div class="rv ${r.id === G.rival.id ? "on" : ""}" data-id="${r.id}" style="--c:${r.color}">${r.ai ? `<span class="ai">${t("aiTag")}</span>` : ""}<b>${esc(r.name)}</b><small>${esc(r.title)}</small>${bar("stSpd", r.speed)}${bar("stPow", r.power)}${bar("stAcc", r.accuracy)}${bar("stAgg", r.aggression)}</div>`).join("");
  $$("#rivals .rv").forEach((el) => (el.onclick = () => { G.rival = list.find((r) => r.id === el.dataset.id); oppM.setColor(G.rival.color); renderRivals(); tone([[660, 0.06]]); }));
  oppM.setColor(G.rival.color);
}

/* ---------- 웹캠 스윙(동작 감지) ---------- */
let camCtx = null, prevFrame = null, camCool = 0;
async function startCam() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 }, audio: false });
    const v = $("#cam"); v.srcObject = stream; await v.play(); v.hidden = false; $("#camMeter").hidden = false;
    const c = document.createElement("canvas"); c.width = 40; c.height = 30; camCtx = c.getContext("2d", { willReadFrequently: true });
    G.cam = true; toast(t("camOn"));
  } catch { G.cam = false; $("#camChk").checked = false; toast(t("camFail")); }
}
function camMotion() {
  if (!G.cam || !camCtx) return;
  const v = $("#cam"); if (v.readyState < 2) return;
  camCtx.drawImage(v, 0, 0, 40, 30);
  const d = camCtx.getImageData(0, 0, 40, 30).data, g = new Float32Array(1200);
  for (let i = 0; i < 1200; i++) g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  if (prevFrame) {
    let l = 0, r = 0; for (let y = 0; y < 30; y++) for (let x = 0; x < 40; x++) { const k = y * 40 + x, df = Math.abs(g[k] - prevFrame[k]) > 28 ? 1 : 0; if (x < 20) l += df; else r += df; }
    const el = $$("#camMeter i"); el[0].style.transform = `scaleX(${Math.min(1, l / 120)})`; el[1].style.transform = `scaleX(${Math.min(1, r / 120)})`;
    camCool -= 1 / 60;
    if ((l > 70 || r > 70) && camCool <= 0) { camCool = 0.45; G.camAim = r > l ? -0.7 : 0.7; playerSwing(false); }  // 미러: 화면 오른쪽 움직임 = 내 왼손
  }
  prevFrame = g;
}

/* ---------- 입력 ---------- */
addEventListener("keydown", (e) => {
  if (e.target.closest?.("input,select,dialog")) return;
  keys.add(e.code);
  if (G.phase === "serve" || G.phase === "rally") {
    if (e.code === "Space") { e.preventDefault(); playerSwing(false); }
    if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyE") playerSwing(true);
    if (e.code.startsWith("Arrow")) e.preventDefault();
  }
});
addEventListener("keyup", (e) => keys.delete(e.code));
let lastPx = null;
canvas.addEventListener("pointermove", (e) => {
  if (G.phase !== "rally" && G.phase !== "serve") return;
  if (e.pointerType === "touch" && !e.buttons) return;
  const nx = e.clientX / innerWidth - 0.5; P.tx = nx * 2 * (HW + 1.4); P.ptr = true;
  if (lastPx != null) P.vx += (e.clientX - lastPx) * 0.08; lastPx = e.clientX;
});
canvas.addEventListener("pointerdown", (e) => {
  if (G.phase !== "rally" && G.phase !== "serve") return;
  if (e.pointerType === "touch") { const nx = e.clientX / innerWidth - 0.5; P.tx = nx * 2 * (HW + 1.4); P.ptr = true; return; }
  playerSwing(e.button === 2);
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
$("#padSwing").addEventListener("pointerdown", (e) => { e.preventDefault(); playerSwing(false); });
$("#padLob").addEventListener("pointerdown", (e) => { e.preventDefault(); playerSwing(true); });
$("#startBtn").onclick = () => { tone([[660, 0.08]]); startMatch(); };
$("#againBtn").onclick = startMatch;
$("#menuBtn").onclick = () => { $("#endScr").hidden = true; $("#startScr").hidden = false; G.phase = "menu"; };
$("#genBtn").onclick = genRival;
$("#coachBtn").onclick = coach;

setupChrome({ onLang: () => { renderRivals(); hud(); } });
renderRivals(); resize(); camera.position.set(0, 4.2, HL + 8);
if (DEMO) toast(t("demoOn"));
requestAnimationFrame(loop);

// 녹화·테스트용 훅
window.__tennis = { G, P, O, B, keys, startMatch, endMatch, inWindow, predict, playerSwing, coach, setup: setupServe };
