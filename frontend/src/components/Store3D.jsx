import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { api } from "../api";

// ---------- layout (world units ≈ metres). Store: x -12..12, z -9..9. Entrance on z = +9 ----------
const SECTIONS = [
  { id: "produce", label: "Fresh produce", emoji: "🥬", x: -7, z: -5, face: 1, color: 0x34d399 },
  { id: "dairy", label: "Dairy", emoji: "🥛", x: 0, z: -5, face: 1, color: 0x7dd3fc },
  { id: "bakery", label: "Bakery", emoji: "🍞", x: 7, z: -5, face: 1, color: 0xfbbf24 },
  { id: "snacks", label: "Snacks", emoji: "🍫", x: -7, z: 0, face: -1, color: 0xfb923c },
  { id: "drinks", label: "Drinks", emoji: "🧃", x: 0, z: 0, face: -1, color: 0xa78bfa },
  { id: "household", label: "Household", emoji: "🧼", x: 7, z: 0, face: -1, color: 0xf472b6 },
];
const SW = 6, SD = 1.2, COUNTER = { x: 8, z: 6, w: 4, d: 1 };
const BOXES = [...SECTIONS.map((s) => ({ x: s.x, z: s.z, w: SW, d: SD })), COUNTER];
const solid = (x, z, r = 0.4) => Math.abs(x) > 11.5 || z > 8.4 || z < -8.5 || BOXES.some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
const stand = (s) => new THREE.Vector3(s.x, 0, s.z + s.face * 1.5);
const hex = (c) => "#" + c.toString(16).padStart(6, "0");

const tex = (draw, w, h) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

// Breadth-first search on a 0.5m grid so guides and auto-walk never cut through shelves
function pathTo(a, b) {
  const C = 0.5, cols = 48, rows = 36, k = (i, j) => i + "," + j;
  const cell = (v) => [Math.min(cols - 1, Math.max(0, Math.floor((v.x + 12) / C))), Math.min(rows - 1, Math.max(0, Math.floor((v.z + 9) / C)))];
  const ctr = (i, j) => new THREE.Vector3(-12 + (i + 0.5) * C, 0, -9 + (j + 0.5) * C);
  const [si, sj] = cell(a), [ti, tj] = cell(b), prev = new Map([[k(si, sj), null]]), q = [[si, sj]];
  while (q.length) {
    const [i, j] = q.shift();
    if (i === ti && j === tj) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows || prev.has(k(ni, nj))) continue;
      const c = ctr(ni, nj);
      if (solid(c.x, c.z, 0.35)) continue;
      prev.set(k(ni, nj), [i, j]); q.push([ni, nj]);
    }
  }
  const out = []; let c = prev.has(k(ti, tj)) ? [ti, tj] : null;
  while (c) { out.unshift(ctr(c[0], c[1])); c = prev.get(k(c[0], c[1])); }
  if (!out.length) return [b.clone()];
  out[0] = new THREE.Vector3(a.x, 0, a.z); out.push(b.clone());
  return out.filter((_, n) => n % 2 === 0 || n === out.length - 1);
}

// Low-poly person built from primitives (no model files, runs on integrated graphics)
function person(shirt, skin = 0xf1c27d) {
  const m = (c) => new THREE.MeshLambertMaterial({ color: c }), g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.7, 4, 8), m(shirt)); body.position.y = 1.0;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), m(skin)); head.position.y = 1.72;
  [-0.07, 0.07].forEach((x) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), m(0x111111)); e.position.set(x, 0.04, 0.17); head.add(e); });
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 8), m(0x2b2f3a)); legs.position.y = 0.3;
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.5, 3, 6), m(shirt)); arm.geometry.translate(0, -0.28, 0); arm.position.set(0.36, 1.45, 0);
  g.add(body, head, legs, arm); g.userData = { head, arm }; return g;
}

export default function Store3D({ products, cart, change, open, hasItems, onCheckout, onMember, active }) {
  const mount = useRef(), bub = { guide: useRef(), player: useRef(), cashier: useRef() };
  const S = useRef({}).current, P = useRef({});
  const [stage, setStageState] = useState("intro");
  const [doorAsk, setDoorAsk] = useState(true);
  const [say, setSay] = useState({ guide: "", player: "", cashier: "" });
  const [menu, setMenu] = useState("menu");
  const [text, setText] = useState("");
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState("third");
  const [exitAsk, setExitAsk] = useState(false);
  P.current = { say, active, onCheckout, onMember };
  const setStage = (s) => { S.stage = s; setStageState(s); };
  const speak = (who, t, ms = 0) => { setSay((o) => ({ ...o, [who]: t })); if (ms) setTimeout(() => setSay((o) => (o[who] === t ? { ...o, [who]: "" } : o)), ms); };

  useEffect(() => {
    const el = mount.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    el.appendChild(renderer.domElement);
    const cv = renderer.domElement; cv.style.touchAction = "none";
    const scene = new THREE.Scene(); S.scene = scene;
    scene.background = new THREE.Color(0x1b2a4a); scene.fog = new THREE.Fog(0x1b2a4a, 70, 220);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a8, 1.25));
    const sun = new THREE.DirectionalLight(0xfff0d8, 0.7); sun.position.set(-10, 20, 15); scene.add(sun);

    const M = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
    const box = (w, h, d, mat, x, y, z, parent = scene) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; };
    const plane = (w, d, mat, x, y, z, rx = -Math.PI / 2) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = rx; m.position.set(x, y, z); scene.add(m); return m; };

    // ground, car park, road
    plane(400, 400, M(0x20332a), 0, -0.02, 0); plane(60, 24, M(0x2f333b), 0, 0, 22); plane(400, 8, M(0x25282e), 0, 0, 40);
    // tiled floor
    const ft = tex((c, w, h) => { c.fillStyle = "#d8d3c6"; c.fillRect(0, 0, w, h); c.fillStyle = "#c9c3b4"; c.fillRect(0, 0, w / 2, h / 2); c.fillRect(w / 2, h / 2, w / 2, h / 2); }, 64, 64);
    ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(12, 9);
    plane(24, 18, new THREE.MeshLambertMaterial({ map: ft }), 0, 0.01, 0);
    // walls with an entrance gap
    const wall = M(0xeae6dd);
    box(24, 4, 0.3, wall, 0, 2, -9); box(0.3, 4, 18, wall, -12, 2, 0); box(0.3, 4, 18, wall, 12, 2, 0);
    box(10.5, 4, 0.3, wall, -6.75, 2, 9); box(10.5, 4, 0.3, wall, 6.75, 2, 9); box(3, 1.2, 0.3, wall, 0, 3.4, 9);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), new THREE.MeshBasicMaterial({ map: tex((c, w, h) => { c.fillStyle = "#0f766e"; c.fillRect(0, 0, w, h); c.fillStyle = "#fff"; c.font = "bold 64px Georgia"; c.textAlign = "center"; c.fillText("Walk-in Grocery", w / 2, 82); }, 512, 110) }));
    sign.position.set(0, 3.45, 9.2); scene.add(sign);
    const glass = M(0x9fd8ff, { transparent: true, opacity: 0.35 });
    const doorL = box(1.5, 2.8, 0.06, glass, -0.75, 1.4, 9.25), doorR = box(1.5, 2.8, 0.06, glass, 0.75, 1.4, 9.25);
    // ceiling (visible from inside only) and roof (visible from above only)
    plane(24.6, 18.6, M(0xf2f2f2), 0, 4, 0, Math.PI / 2); plane(24.6, 18.6, M(0x59606b), 0, 4.15, 0);
    const lamp = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [-6, 0, 6].forEach((x) => [-5, 0, 5].forEach((z) => box(2.5, 0.04, 0.4, lamp, x, 3.97, z)));
    box(4, 1, 1, M(0xf2994a), COUNTER.x, 0.5, COUNTER.z); box(0.6, 0.4, 0.4, M(0x222a35), 7, 1.2, 6);
    // outside: cars, trees, lamp posts
    [[-14, 16], [-8, 16], [6, 18], [13, 16], [-4, 24], [10, 25]].forEach(([x, z], i) => { box(2, 0.7, 4, M([0xc0392b, 0x2980b9, 0xecf0f1, 0xf1c40f][i % 4]), x, 0.45, z); box(1.6, 0.6, 2, M(0x222a35), x, 1.05, z); });
    for (let i = 0; i < 14; i++) { const x = -40 + i * 6, z = i % 2 ? -18 : 30; box(0.3, 1.6, 0.3, M(0x5b3a1e), x, 0.8, z); const t = new THREE.Mesh(new THREE.ConeGeometry(1.6, 4, 7), M(0x1e6b3a)); t.position.set(x, 3.4, z); scene.add(t); }
    [-16, 16].forEach((x) => { box(0.15, 6, 0.15, M(0x888888), x, 3, 13); box(0.8, 0.2, 0.8, new THREE.MeshBasicMaterial({ color: 0xfff3c0 }), x, 6, 13); });

    // shelves (products are added by the second effect)
    S.frames = {};
    SECTIONS.forEach((s) => {
      const g = new THREE.Group(); g.position.set(s.x, 0, s.z); scene.add(g);
      const fm = M(0x6b7280, { emissive: s.color, emissiveIntensity: 0.15 }); S.frames[s.id] = fm;
      box(SW, 2.5, 0.08, M(0x9aa3b2), 0, 1.25, -s.face * SD / 2, g);
      [-SW / 2, SW / 2].forEach((x) => box(0.1, 2.5, SD, fm, x, 1.25, 0, g));
      [0.1, 0.85, 1.6, 2.35].forEach((y) => box(SW, 0.06, SD, fm, 0, y, 0, g));
      for (let i = 0; i < 8; i++) box(0.55, 0.5, 0.5, M(s.color), -SW / 2 + 0.5 + i * 0.7, 0.38, s.face * 0.15, g);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.75), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: tex((c, w, h) => { c.fillStyle = hex(s.color); c.fillRect(0, 0, w, h); c.fillStyle = "#111"; c.font = "bold 34px sans-serif"; c.textAlign = "center"; c.fillText(s.emoji + " " + s.label, w / 2, 44); }, 256, 64) }));
      sg.position.set(0, 2.9, s.face * SD / 2); sg.rotation.y = s.face > 0 ? 0 : Math.PI; g.add(sg);
    });

    // people
    const you = person(0x3b82f6), guide = person(0xf2994a, 0xe0ac69), cashier = person(0x10b981, 0xc68642);
    guide.userData.role = "guide"; cashier.userData.role = "cashier";
    you.position.set(0, 0, 13); guide.position.set(-1.6, 0, 4.6); cashier.position.set(8, 0, 7.1);
    scene.add(you, guide, cashier);
    Object.assign(S, { stage: "intro", t: 0, door: 0, yaw: Math.PI, pitch: 0, pos: you.position, keys: {}, auto: null, lead: null, hl: null, pathMesh: null, look: new THREE.Vector3(0, 1.8, 9), view: "third", intro: 0 });
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-30, 50, 75), new THREE.Vector3(-14, 26, 52), new THREE.Vector3(-4, 9, 28), new THREE.Vector3(0, 3.2, 16)]);

    const faceTo = (o, p) => { o.rotation.y = Math.atan2(p.x - o.position.x, p.z - o.position.z); };
    const fwdv = () => new THREE.Vector3(Math.sin(S.yaw), 0, Math.cos(S.yaw));
    const walk = (o, pts, sp, dt) => {
      const t = pts[0]; if (!t) return false;
      const d = new THREE.Vector3(t.x - o.position.x, 0, t.z - o.position.z), L = d.length();
      if (L < 0.12) { pts.shift(); return true; }
      d.normalize(); o.position.x += d.x * Math.min(L, sp * dt); o.position.z += d.z * Math.min(L, sp * dt); o.rotation.y = Math.atan2(d.x, d.z); return true;
    };
    const clearPath = () => { if (S.pathMesh) { scene.remove(S.pathMesh); S.pathMesh = null; setTimeout(() => (S.hl = null), 6000); } };
    const drawPath = (pts) => {
      if (S.pathMesh) scene.remove(S.pathMesh);
      if (pts.length < 2) return;
      const c = new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(v.x, 0.07, v.z)));
      S.pathMesh = new THREE.Mesh(new THREE.TubeGeometry(c, pts.length * 4, 0.07, 6), new THREE.MeshBasicMaterial({ color: 0x22e0ff, transparent: true, opacity: 0.85 }));
      scene.add(S.pathMesh);
    };
    const startTalk = () => {
      const p = S.pos, g = guide.position, mid = p.clone().add(g).multiplyScalar(0.5), dir = g.clone().sub(p).setY(0).normalize();
      const n = new THREE.Vector3(dir.z, 0, -dir.x); if (n.z < 0) n.negate();
      S.talkCam = mid.clone().addScaledVector(n, 3.4).setY(1.7); S.talkLook = new THREE.Vector3(mid.x, 1.35, mid.z);
      setStage("talk"); setMenu("menu");
      speak("guide", "Welcome! Would you like assistance, or would you rather explore the store yourself?");
    };
    S.api = {
      openDoor: () => { S.doorOpen = true; S.auto = { pts: [new THREE.Vector3(0, 0, 9.8), new THREE.Vector3(0, 0, 4.3)], then: startTalk }; setStage("enter"); },
      exit: () => {
        S.lead = null; clearPath(); S.doorOpen = true;
        S.auto = { pts: [...pathTo(S.pos, new THREE.Vector3(0, 0, 7.5)), new THREE.Vector3(0, 0, 9.8), new THREE.Vector3(0, 0, 13)], then: () => { S.doorOpen = false; S.yaw = Math.PI; setStage("door"); setDoorAsk(true); speak("guide", "Thanks for visiting! See you soon.", 4000); } };
        setStage("leaving");
      },
      endTalk: () => { setSay((o) => ({ ...o, player: "" })); setStage("shop"); },
      talk: () => { guide.position.copy(S.pos).addScaledVector(fwdv(), 1.6).setY(0); S.lead = null; startTalk(); },
      cashier: () => {
        S.lead = null; clearPath();
        S.auto = { pts: pathTo(S.pos, new THREE.Vector3(8, 0, 4.4)), then: () => { S.yaw = 0; speak("cashier", "Hi! Ready to check out?", 4000); P.current.onCheckout(); } };
      },
      find: async (q) => {
        const res = await api.products(q.trim());
        if (!res.length) return speak("guide", `Sorry, we don't stock "${q}". Try another word?`, 6000);
        const s = SECTIONS.find((x) => x.id === res[0].section);
        S.hl = s.id; S.pos.y = 0;
        guide.position.copy(S.pos).addScaledVector(fwdv(), 1.4);
        S.lead = { pts: pathTo(guide.position, stand(s)), target: stand(s) };
        drawPath(pathTo(S.pos, stand(s)));
        speak("guide", `${res[0].name} is in ${s.label}. Follow me!`, 7000);
        setStage("shop");
      },
    };

    // input
    const kd = (e) => { if (e.target.tagName === "INPUT" || !P.current.active) return; S.keys[e.key.toLowerCase()] = e.type === "keydown"; if (S.stage === "shop" && e.key.startsWith("Arrow")) e.preventDefault(); };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", kd);
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const pick = (e) => {
      if (S.stage !== "shop") return;
      const r = cv.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects([...(S.pg ? S.pg.children : []), guide, cashier], true)[0]; if (!hit) return;
      let o = hit.object; while (o && o.userData.pid == null && !o.userData.role) o = o.parent;
      if (!o) return;
      if (o.userData.pid != null) setSelected(o.userData.pid); else if (o.userData.role === "cashier") S.api.cashier(); else S.api.talk();
    };
    let down = null;
    cv.onpointerdown = (e) => { down = { x: e.clientX, y: e.clientY, mv: 0 }; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = (e) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y; down.x = e.clientX; down.y = e.clientY; down.mv += Math.abs(dx) + Math.abs(dy);
      if (S.stage === "shop") { S.yaw -= dx * 0.005; S.pitch = Math.max(-0.6, Math.min(0.6, S.pitch - dy * 0.004)); S.auto = null; }
    };
    cv.onpointerup = (e) => { if (down && down.mv < 6) pick(e); down = null; };

    const resize = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    const anim = (o, moving, talking) => {
      o.userData.arm.rotation.z = talking ? 2.2 + Math.sin(S.t * 8) * 0.5 : moving ? Math.sin(S.t * 8) * 0.6 : 0;
      o.userData.head.position.y = 1.72 + (talking ? Math.sin(S.t * 14) * 0.02 : 0);
      o.position.y = moving ? Math.abs(Math.sin(S.t * 9)) * 0.06 : 0;
    };
    const clock = new THREE.Clock(), v = new THREE.Vector3(); let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!P.current.active || !el.clientWidth) return;
      S.t += dt;
      const st = S.stage, p = S.pos, sy = P.current.say; let pm = false, gm = false;
      S.door += ((S.doorOpen ? 1 : 0) - S.door) * Math.min(1, dt * 3);
      doorL.position.x = -0.75 - 1.5 * S.door; doorR.position.x = 0.75 + 1.5 * S.door;

      if (st === "intro") {                     // cinematic drone fly-in
        S.intro = Math.min(1, S.intro + dt / 9);
        const e = S.intro * S.intro * (3 - 2 * S.intro);
        camera.position.copy(curve.getPoint(e)); S.look.set(0, 1.8, 9 * e); camera.lookAt(S.look);
        if (S.intro >= 1) setStage("door");
      } else if (st === "door") {
        camera.position.set(Math.sin(S.t * 0.3) * 0.8, 3.2 + Math.sin(S.t * 0.4) * 0.15, 16); S.look.set(0, 1.8, 9); camera.lookAt(S.look);
      } else {
        if (S.auto) {
          pm = walk(you, S.auto.pts, 3, dt); S.yaw = you.rotation.y;
          if (!S.auto.pts.length) { const f = S.auto.then; S.auto = null; f && f(); }
        } else if (st === "shop") {
          const k = S.keys, f = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0), r = (k.d ? 1 : 0) - (k.a ? 1 : 0);
          S.yaw += ((k.arrowleft || k.q ? 1 : 0) - (k.arrowright || k.e ? 1 : 0)) * 1.8 * dt;
          if (f || r) {
            const fw = fwdv(), sp = 3.2 * dt, dx = (fw.x * f - Math.cos(S.yaw) * r) * sp, dz = (fw.z * f + Math.sin(S.yaw) * r) * sp;
            if (!solid(p.x + dx, p.z)) p.x += dx; if (!solid(p.x, p.z + dz)) p.z += dz; pm = true;
          }
        }
        if (st === "talk") S.yaw = Math.atan2(guide.position.x - p.x, guide.position.z - p.z);
        if (S.lead) {
          gm = walk(guide, S.lead.pts, 2.4, dt);
          if (!S.lead.pts.length) { S.lead = null; speak("guide", "Here we are! Tap any product for details.", 5000); }
          else if (p.distanceTo(S.lead.target) < 1.3) clearPath();
        }
        const fw = fwdv(); let camT, lookT, rate = 5;
        if (st === "talk") { camT = S.talkCam; lookT = S.talkLook; }
        else if (S.view === "first" && st === "shop") {
          camT = new THREE.Vector3(p.x, 1.65, p.z); lookT = camT.clone().add(new THREE.Vector3(fw.x * Math.cos(S.pitch), Math.sin(S.pitch), fw.z * Math.cos(S.pitch))); rate = 16;
        } else {
          camT = new THREE.Vector3(p.x - fw.x * 3, 2.1 - S.pitch * 2.2, p.z - fw.z * 3); lookT = new THREE.Vector3(p.x + fw.x * 2, 1.4, p.z + fw.z * 2);
        }
        const kk = 1 - Math.exp(-rate * dt); camera.position.lerp(camT, kk); S.look.lerp(lookT, kk); camera.lookAt(S.look);
      }

      if (!S.lead) faceTo(guide, p);
      if (cashier.position.distanceTo(p) < 7) faceTo(cashier, p); else cashier.rotation.y = Math.PI;
      anim(you, pm, !!sy.player); anim(guide, gm, !!sy.guide); anim(cashier, false, !!sy.cashier);
      you.rotation.y = S.yaw; you.visible = !(S.view === "first" && st === "shop");
      for (const [id, m] of Object.entries(S.frames)) m.emissiveIntensity = id === S.hl ? 0.55 + 0.4 * Math.sin(S.t * 5) : 0.15;
      if (S.pathMesh) S.pathMesh.material.opacity = 0.6 + 0.3 * Math.sin(S.t * 4);

      const W = el.clientWidth, H = el.clientHeight;
      for (const [key, obj] of [["guide", guide], ["player", you], ["cashier", cashier]]) {
        const b = bub[key].current; if (!b) continue;
        v.set(obj.position.x, 2.35, obj.position.z).project(camera);
        b.style.transform = `translate(${(v.x * 0.5 + 0.5) * W}px, ${(-v.y * 0.5 + 0.5) * H}px) translate(-50%, -100%)`;
        b.style.opacity = v.z < 1 && sy[key] && !(key === "player" && !you.visible) ? 1 : 0;
      }
      renderer.render(scene, camera);
    };
    loop();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("keydown", kd); window.removeEventListener("keyup", kd); renderer.dispose(); el.removeChild(cv); };
  }, []);

  // shelf products (rebuilt whenever the product list changes)
  useEffect(() => {
    if (!S.scene) return;
    if (S.pg) S.scene.remove(S.pg);
    const g = (S.pg = new THREE.Group()); S.scene.add(g);
    SECTIONS.forEach((s) => products.filter((p) => p.section === s.id).slice(0, 4).forEach((p, i) => {
      const t = tex((c, w, h) => {
        c.fillStyle = hex(s.color); c.fillRect(0, 0, w, h); c.fillStyle = "rgba(255,255,255,.9)"; c.fillRect(6, 6, w - 12, h - 12);
        c.fillStyle = "#222"; c.textAlign = "center"; c.font = "44px sans-serif"; c.fillText(p.emoji, w / 2, 52);
        c.font = "bold 17px sans-serif"; c.fillText(p.name, w / 2, 76); c.fillText("৳" + p.price, w / 2, 94);
      }, 160, 100);
      const mat = new THREE.MeshLambertMaterial({ map: t });
      [1.18, 1.93].forEach((y) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.6, 0.5), mat);
        m.position.set(s.x - SW / 2 + (i + 0.5) * (SW / 4), y, s.z + s.face * (SD / 2 - 0.3)); m.userData.pid = p.id; g.add(m);
      });
    }));
  }, [products]);

  const choose = (me, reply, then) => { speak("player", me, 2500); speak("guide", reply, 5000); setTimeout(then, 1600); };
  const toggleView = () => { const v = view === "third" ? "first" : "third"; setView(v); S.view = v; };
  const sel = products.find((p) => p.id === selected);

  return (
    <div className="glass relative h-[calc(100vh-120px)] min-h-[440px] w-full overflow-hidden rounded-3xl">
      <div ref={mount} className="absolute inset-0" />
      {["guide", "player", "cashier"].map((k) => (
        <div key={k} ref={bub[k]} className="glass pointer-events-none absolute left-0 top-0 max-w-[230px] rounded-2xl px-3 py-2 text-sm opacity-0 transition-opacity">
          <span className="block text-xs text-white/60">{k === "guide" ? "Rina" : k === "cashier" ? "Sam" : "You"}</span>{say[k]}
        </div>
      ))}

      {stage === "intro" && (<>
        <p className="pointer-events-none absolute inset-x-0 bottom-10 text-center font-display text-3xl drop-shadow-lg">Walk-in Grocery</p>
        <button className="btn absolute right-3 top-3" onClick={() => (S.intro = 1)}>Skip intro</button>
      </>)}

      {stage === "door" && (doorAsk ? (
        <div className="glass absolute inset-x-4 bottom-6 mx-auto max-w-md rounded-3xl p-5 text-center">
          <p className="font-display text-xl">Welcome to Walk-in Grocery</p>
          <p className="my-2 text-sm text-white/80">{open === false ? "We're closed right now, but you can still look around." : "We're open. Would you like to come in?"}</p>
          <div className="flex justify-center gap-2"><button className="btn primary" onClick={() => S.api.openDoor()}>Open the door</button><button className="btn" onClick={() => setDoorAsk(false)}>Not yet</button></div>
        </div>
      ) : <button className="btn primary absolute bottom-6 left-1/2 -translate-x-1/2" onClick={() => setDoorAsk(true)}>Open the door</button>)}

      {stage === "talk" && (
        <div className="glass absolute inset-x-3 bottom-4 mx-auto max-w-lg space-y-2 rounded-3xl p-4">
          {menu === "menu" && (
            <div className="grid grid-cols-2 gap-2">
              <button className="btn" onClick={() => choose("I'll explore myself.", "Great, enjoy the store! I'm here if you need me.", () => S.api.endTalk())}>Explore myself</button>
              <button className="btn" onClick={() => { speak("player", "I'd like some help.", 2500); speak("guide", "Of course! What are you looking for?"); setMenu("ask"); }}>Get assistance</button>
              <button className="btn" onClick={() => { speak("player", "I'm a member."); speak("guide", "Lovely! What's your username?"); setMenu("member"); }}>Membership login</button>
              <button className="btn primary" onClick={() => S.api.endTalk()}>Enter the supermarket</button>
            </div>
          )}
          {menu === "ask" && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; speak("player", `Where can I find ${text}?`, 3000); S.api.find(text); }}>
              <input className="input" autoFocus placeholder="e.g. milk" value={text} onChange={(e) => setText(e.target.value)} /><button className="btn primary">Show me</button>
            </form>
          )}
          {menu === "member" && (
            <form className="flex gap-2" onSubmit={async (e) => {
              e.preventDefault(); speak("player", `My username is ${text}.`, 3000);
              try { const m = await api.verify(text.trim().toLowerCase()); P.current.onMember(m); speak("guide", `Welcome back, ${m.first_name}! You have ${m.points} points.`, 6000); setText(""); setMenu("menu"); }
              catch { speak("guide", "I can't find that username. Try again, or continue as a guest.", 5000); }
            }}>
              <input className="input" autoFocus placeholder="Username" value={text} onChange={(e) => setText(e.target.value)} /><button className="btn primary">Verify</button>
            </form>
          )}
        </div>
      )}

      {stage === "shop" && (<>
        <form className="glass absolute left-3 top-3 flex gap-2 rounded-2xl p-2" onSubmit={(e) => { e.preventDefault(); text.trim() && S.api.find(text); }}>
          <input className="input !w-40" placeholder="Search, e.g. milk" value={text} onChange={(e) => setText(e.target.value)} /><button className="btn primary">Guide me</button>
        </form>
        <div className="absolute right-3 top-3 flex gap-2"><button className="btn" onClick={toggleView}>{view === "third" ? "First person" : "Third person"}</button><button className="btn" onClick={() => S.api.talk()}>Ask Rina</button><button className="btn" onClick={() => (hasItems ? setExitAsk(true) : S.api.exit())}>Exit store</button></div>
        <p className="pointer-events-none absolute bottom-3 left-1/2 hidden -translate-x-1/2 rounded-full bg-black/30 px-3 py-1 text-xs md:block">W A S D move · Q E or drag to look · click a product</p>
        <div className="absolute bottom-3 left-3 flex gap-1 md:hidden">
          {[["◀", "q"], ["▲", "w"], ["▼", "s"], ["▶", "e"]].map(([l, k]) => (
            <button key={k} className="btn !px-4 !py-3 select-none" onPointerDown={() => (S.keys[k] = true)} onPointerUp={() => (S.keys[k] = false)} onPointerLeave={() => (S.keys[k] = false)}>{l}</button>
          ))}
        </div>
        <button className="btn primary absolute bottom-3 right-3" disabled={!hasItems} onClick={() => S.api.cashier()}>Go to cashier</button>
        {exitAsk && (
          <div className="glass absolute inset-x-4 top-1/3 mx-auto max-w-sm space-y-3 rounded-3xl p-5 text-center">
            <p className="font-display text-lg">Leave without paying?</p>
            <p className="text-sm text-white/80">Your basket still has items. They stay in your cart if you come back.</p>
            <div className="flex justify-center gap-2">
              <button className="btn primary" onClick={() => { setExitAsk(false); S.api.cashier(); }}>Go to cashier</button>
              <button className="btn" onClick={() => { setExitAsk(false); S.api.exit(); }}>Leave anyway</button>
            </div>
          </div>
        )}
      </>)}

      {sel && (
        <div className="glass absolute right-3 top-16 w-72 space-y-2 rounded-3xl p-4">
          <div className="flex items-start justify-between"><p className="text-4xl">{sel.emoji}</p><button className="btn !px-3" onClick={() => setSelected(null)}>✕</button></div>
          <p className="font-display text-lg">{sel.name}</p>
          <p className="text-sm text-white/80">Fresh {sel.name.toLowerCase()}, sold per {sel.unit}.</p>
          <p className="text-sm">৳{sel.price} / {sel.unit} · {sel.stock > 0 ? `${sel.stock} in stock` : "Out of stock"}</p>
          <div className="flex items-center gap-2">
            <button className="btn !px-3" onClick={() => change(sel.id, -1)}>−</button><span className="w-6 text-center">{cart[sel.id] || 0}</span><button className="btn !px-3" onClick={() => change(sel.id, 1)}>+</button>
            <button className="btn primary ml-auto" disabled={sel.stock < 1} onClick={() => change(sel.id, 1)}>Add to cart</button>
          </div>
        </div>
      )}
    </div>
  );
}
