// La escena: mesa, bandeja, dados, enlaces luminosos y cámara. No sabe nada de reglas ni de puntos.
import * as T from './libs/three.module.min.js';
import { RoundedBoxGeometry } from './libs/RoundedBoxGeometry.js';

export const COLOR = { 3: '#4fd6ff', 4: '#4be39a', 5: '#a78bff', 6: '#ffc53d', 7: '#ff7f45', 8: '#ff4fa3', mal: '#ff4d5e', ya: '#ffd257' };
const PASO = 1.13, CIMA = .49, FONDO = .12;
const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
const alea = (a, b) => a + Math.random() * (b - a);
const suave = t => t * t * (3 - 2 * t);
const lienzo2d = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

let lienzo;
const ancho = () => lienzo.clientWidth || innerWidth, alto = () => lienzo.clientHeight || innerHeight; // medida real: innerHeight miente en iPhone al girar
let R, S, C, foco, reflejo, mundo, bandeja, geo, atlas;
let dados = [], logo = [], enlaces = [], trozos = [], ondas = [], tam = 4;
let hasta = 0, antes = 0, temblor = 0, vista = null, viaje = null, alAterrizar = () => {};
const despierta = (ms = 900) => { hasta = Math.max(hasta, performance.now() + ms); };

// ---------- Texturas dibujadas ----------
const LETRAS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ ';
function pintaAtlas() {
  const c = lienzo2d(7 * 256, 4 * 256), g = c.getContext('2d');
  g.fillStyle = '#fbf5e8'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(150,110,60,${Math.random() * .05})`; g.fillRect(Math.random() * c.width, Math.random() * c.height, alea(1, 14), 1); }
  g.font = '138px "Lilita One"'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  [...LETRAS].forEach((l, i) => {
    const x = (i % 7) * 256 + 128, y = Math.floor(i / 7) * 256 + 176;
    g.fillStyle = '#fffdf6'; g.fillText(l, x, y + 4);        // canto iluminado: parece grabada
    g.fillStyle = '#8c6d45'; g.fillText(l, x, y - 3);
    g.fillStyle = '#2a1c14'; g.fillText(l, x, y);
  });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy();
  return t;
}
function madera() {
  const c = lienzo2d(512, 512), g = c.getContext('2d');
  g.fillStyle = '#6b3d22'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) {
    const y = Math.random() * 512, a = alea(2, 9), f = alea(0, 6);
    g.strokeStyle = Math.random() < .6 ? `rgba(40,18,8,${alea(.05, .28)})` : `rgba(196,128,74,${alea(.04, .16)})`; g.lineWidth = alea(.6, 3);
    g.beginPath(); for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin(x / 512 * Math.PI * 2 + f) * a); g.stroke();
  }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(.16, .16); t.colorSpace = T.SRGBColorSpace; return t;
}
function tela(base, fibra, rep) {
  const c = lienzo2d(256, 256), g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < .5 ? `rgba(0,0,0,${Math.random() * .16})` : fibra; g.fillRect(Math.random() * 256, Math.random() * 256, alea(1, 3), 1); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = T.SRGBColorSpace; return t;
}
function brilloTex() {
  const c = lienzo2d(128, 128), g = c.getContext('2d'), d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  d.addColorStop(0, 'rgba(255,255,255,.85)'); d.addColorStop(.35, 'rgba(255,255,255,.3)'); d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
}
let halo;

// ---------- Montaje ----------
export async function monta(canvas, { aterriza }) {
  await Promise.all([document.fonts.load('138px "Lilita One"', 'BOGGLEÑ'), document.fonts.load('700 16px Nunito')]);
  alAterrizar = aterriza; lienzo = canvas;
  R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(devicePixelRatio, 1.75)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
  R.toneMapping = T.NeutralToneMapping; R.toneMappingExposure = .98;
  S = new T.Scene(); S.background = new T.Color('#0a2226'); S.fog = new T.Fog('#0a2226', 22, 60);
  C = new T.PerspectiveCamera(28, 1, .5, 120);
  // Reflejos: una sala inventada con dos ventanales, para que el marfil tenga brillo de verdad.
  const sala = new T.Scene(); sala.background = new T.Color('#1b2a2c');
  for (const [x, y, z, w, h, i, col] of [[-6, 7, 3, 6, 5, 9, '#ffe2b4'], [7, 6, -4, 4, 6, 4, '#a9d8ff'], [0, 9, 0, 9, 2, 5, '#fff4dd']]) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sala.add(m);
  }
  const pm = new T.PMREMGenerator(R); S.environment = pm.fromScene(sala, .03).texture; S.environmentIntensity = .55; pm.dispose();

  S.add(new T.HemisphereLight('#e6f1ff', '#4a3a30', .8));
  foco = new T.DirectionalLight('#fff1dc', 3); foco.castShadow = true; foco.shadow.mapSize.setScalar(matchMedia('(pointer:coarse)').matches ? 1024 : 2048);
  Object.assign(foco.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 }); foco.shadow.bias = -.0004; foco.shadow.normalBias = .025; foco.shadow.radius = 5;
  S.add(foco, foco.target);
  reflejo = new T.PointLight('#fff', 0, 7, 1.4); S.add(reflejo);

  const mesa = new T.Mesh(new T.PlaneGeometry(160, 160), new T.MeshStandardMaterial({ map: tela('#17555a', 'rgba(150,230,220,.06)', 46), roughness: .96, envMapIntensity: .25 }));
  mesa.rotation.x = -Math.PI / 2; mesa.receiveShadow = true; S.add(mesa);
  mundo = new T.Group(); S.add(mundo);
  geo = new RoundedBoxGeometry(.98, .98, .98, 4, .17); atlas = pintaAtlas(); halo = brilloTex();
  matMadera = new T.MeshStandardMaterial({ map: madera(), roughness: .42, envMapIntensity: 1.1 });
  matFondo = new T.MeshStandardMaterial({ map: tela('#321747', 'rgba(210,150,255,.07)', 3), roughness: 1, envMapIntensity: .2 });
  ponSueltos();
  new ResizeObserver(mide).observe(canvas); mide();
  canvas.addEventListener('webglcontextrestored', () => despierta()); document.addEventListener('visibilitychange', () => despierta()); // al volver de otra app
  requestAnimationFrame(cuadro);
}
let matMadera, matFondo;

function rect(s, l, r) { const h = l / 2; s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r); s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h); s.lineTo(-h + r, h); s.quadraticCurveTo(-h, h, -h, h - r); s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h); return s; }
const dentro = n => n * PASO + .16, fuera = n => dentro(n) + 1;
function ponBandeja(n) {
  if (bandeja?.n === n) return;
  if (bandeja) { mundo.remove(bandeja.g); bandeja.g.traverse(o => o.geometry?.dispose()); }
  const g = new T.Group(), forma = rect(new T.Shape(), fuera(n) - .2, .62); forma.holes.push(rect(new T.Path(), dentro(n) + .2, .3));
  const marco = new T.Mesh(new T.ExtrudeGeometry(forma, { depth: .5, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 5, curveSegments: 14 }), matMadera);
  marco.rotation.x = -Math.PI / 2; marco.position.y = .1; marco.castShadow = marco.receiveShadow = true;
  const fondo = new T.Mesh(new T.PlaneGeometry(dentro(n) + .3, dentro(n) + .3), matFondo); fondo.rotation.x = -Math.PI / 2; fondo.position.y = .06; fondo.receiveShadow = true;
  g.add(marco, fondo); mundo.add(g); bandeja = { n, g };
}

// ---------- Dados ----------
// Cada dado es una sola pieza: sus seis caras apuntan a letras distintas de la misma textura.
function ponLetras(g, caras) {
  const p = g.attributes.position, uv = g.attributes.uv, porCara = p.count / 6;
  for (let i = 0; i < p.count; i++) {
    const c = Math.floor(i / porCara), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const [u, v] = [[-z, y], [z, y], [x, -z], [x, z], [x, y], [-x, y]][c];
    const k = LETRAS.indexOf(caras[c]);
    uv.setXY(i, ((k % 7) + .5 + u * .97) / 7, 1 - (Math.floor(k / 7) + .5 - v * .97) / 4);
  }
  uv.needsUpdate = true;
}
const relleno = () => LETRAS[Math.floor(Math.random() * 27)];
const conLetra = (l, cara) => { const c = Array(6).fill(' '); c[cara] = l; c[cara === 2 ? 3 : 5] = relleno(); if (cara === 2) c[5] = relleno(); return c; }; // los costados que se ven, lisos: solo se lee la cara buena
function nuevoDado(x, z, y = FONDO + CIMA) {
  const g = geo.clone(), m = new T.Mesh(g, new T.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, roughness: .58, envMapIntensity: .5, emissive: '#000' }));
  m.castShadow = m.receiveShadow = true; m.position.set(x, y, z);
  return { m, x, z, y, alto: y, vy: 0, baja: 0, giro: alea(-.07, .07), luz: 0, meta: 0, color: new T.Color('#fff'), tira: null };
}
const spin = new T.Quaternion(), pose = new T.Quaternion(), EJE_Y = new T.Vector3(0, 1, 0);

export const posicion = i => dados[i];
export function tablero(letras, n, alAcabar) {
  sueltaTodo(); ponBandeja(n);
  if (dados.length !== n * n || tam !== n) {
    dados.forEach(d => { mundo.remove(d.m); d.m.geometry.dispose(); d.m.material.dispose(); });
    dados = letras.map((_, i) => nuevoDado((i % n - (n - 1) / 2) * PASO, (Math.floor(i / n) - (n - 1) / 2) * PASO));
    dados.forEach(d => { d.nuevo = true; mundo.add(d.m); });
  }
  tam = n;
  const orden = [...letras.keys()].sort(() => Math.random() - .5);
  let ultimo = 0;
  letras.forEach((l, i) => {
    const d = dados[i], caras = conLetra(l, 2);
    Object.assign(d, { luz: 0, meta: 0, baja: 0, vy: 0, giro: alea(-.07, .07) });
    if (quieto) { ponLetras(d.m.geometry, caras); d.nuevo = false; return; }
    const espera = orden.indexOf(i) / letras.length * .34, dura = alea(.62, .8);
    d.tira = { t: -espera, dura, desde: d.nuevo ? { x: alea(-3, 3), z: alea(-3, 3), y: alea(6, 9) } : null, eje: new T.Vector3(alea(-1, 1), alea(-.3, .3), alea(-1, 1)).normalize(), vueltas: alea(1.6, 2.8) * Math.PI * 2, caras, puesto: false, golpes: 0 };
    if (d.nuevo) d.m.visible = false;
    d.nuevo = false; ultimo = Math.max(ultimo, espera + dura);
  });
  despierta(ultimo * 1000 + 600);
  setTimeout(alAcabar, quieto ? 0 : ultimo * 1000 * .86);
}
const bote = u => (u < .62 ? 1 - (u / .62) ** 2 : u < .85 ? .1 * (1 - ((u - .735) / .115) ** 2) : .022 * Math.max(0, 1 - ((u - .925) / .075) ** 2));
function mueveTirada(d, dt) {
  const a = d.tira; a.t += dt; if (a.t < 0) return;
  d.m.visible = true;
  const u = Math.min(1, a.t / a.dura);
  if (!a.puesto && (a.desde || u > .3)) { ponLetras(d.m.geometry, a.caras); a.puesto = true; }
  let x = d.x, z = d.z, y;
  if (a.desde) { const k = 1 - Math.min(1, u / .62); x += (a.desde.x) * k; z += a.desde.z * k; y = d.alto + bote(u) * a.desde.y; }
  else y = d.alto + (u < .3 ? 2.6 * Math.sin(u / .3 * Math.PI / 2) : 2.6 * bote((u - .3) / .7));
  const gira = a.desde ? Math.min(1, u / .84) : Math.min(1, u / .89);
  pose.setFromAxisAngle(EJE_Y, d.giro); spin.setFromAxisAngle(a.eje, a.vueltas * (1 - gira) ** 1.4 * (a.desde ? 1 : Math.min(1, u / .12)));
  d.m.quaternion.copy(spin).multiply(pose); d.m.position.set(x, y, z);
  const choque = a.desde ? .62 : .3 + .62 * .7;
  if (!a.golpes && u >= choque) { a.golpes = 1; alAterrizar(alea(.5, 1)); }
  if (u >= 1) { d.tira = null; d.y = d.alto; }
}

export function selecciona(ruta, n) {
  dados.forEach((d, i) => { const s = ruta.includes(i); if (s) d.color.set(COLOR[n]); d.meta = s ? 1 : 0; d.baja = s ? (i === ruta.at(-1) ? -.17 : -.12) : 0; });
  const u = dados[ruta.at(-1)];
  if (u) { reflejo.position.set(u.x, 1.6, u.z); reflejo.color.set(COLOR[n]); reflejo.intensity = 1.6; }
  despierta();
}
export function enlaza(ruta, n, dedo) {
  const pts = ruta.map(i => dados[i]), tramos = pts.slice(1).map((b, k) => [pts[k], b, .37, .37]);
  if (dedo && pts.length) tramos.push([pts.at(-1), dedo, .4, 0]);
  tramos.forEach(([a, b, ra, rb], k) => {
    const e = enlaces[k] || (enlaces[k] = nuevoEnlace()), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), l = d - ra - rb;
    e.g.visible = l > .04; if (l <= .04) return;
    const m = (ra + l / 2) / d; e.g.position.set(a.x + dx * m, FONDO + CIMA * 2 + .05, a.z + dz * m); e.g.rotation.set(0, -Math.atan2(dz, dx), 0);
    e.barra.scale.set(l, 1, 1); e.p1.position.x = -l / 2; e.p2.position.x = l / 2; e.halo.scale.set(l + .7, .8, 1);
    e.mat.color.set(COLOR[n]).lerp(BLANCO, .88); e.halo.material.color.set(COLOR[n]);
  });
  for (let k = tramos.length; k < enlaces.length; k++) enlaces[k].g.visible = false;
  despierta();
}
const BLANCO = new T.Color('#fff');
let gBarra, gPunta, gHalo;
function nuevoEnlace() {
  gBarra ||= new T.CylinderGeometry(.07, .07, 1, 12).rotateZ(Math.PI / 2); gPunta ||= new T.SphereGeometry(.07, 12, 8); gHalo ||= new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mat = new T.MeshBasicMaterial({ toneMapped: false, transparent: true }), g = new T.Group();
  const barra = new T.Mesh(gBarra, mat), p1 = new T.Mesh(gPunta, mat), p2 = new T.Mesh(gPunta, mat);
  const h = new T.Mesh(gHalo, new T.MeshBasicMaterial({ map: halo, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: .45 })); h.scale.z = .8;
  g.add(barra, p1, p2, h); mundo.add(g); return { g, barra, p1, p2, halo: h, mat };
}
function sueltaTodo() { enlaces.forEach(e => { e.g.visible = false; }); trozos.forEach(quitaTrozo); trozos = []; dados.forEach(d => { d.meta = 0; d.baja = 0; }); }
const quitaTrozo = t => { mundo.remove(t.g); t.mat.dispose(); t.halo.material.dispose(); };

/** Acierto: los dados saltan en el orden de la palabra. */
export function salta(ruta, n) {
  ruta.forEach((i, k) => ondas.push({ t: k * .045, f: () => { const d = dados[i]; if (!d) return; d.color.set(COLOR[n]); d.luz = 1.5; d.vy += 4.2 + n * .55; } }));
  const u = dados[ruta.at(-1)]; reflejo.color.set(COLOR[n]); reflejo.position.set(u.x, 2.4, u.z); reflejo.intensity = 3 + n * 1.6;
  if (n >= 8) ondas.push({ t: ruta.length * .045 + .16, f: () => dados.forEach((d, i) => ondas.push({ t: Math.hypot(d.x - u.x, d.z - u.z) * .07, f: () => { d.color.set(COLOR[n]); d.luz = Math.max(d.luz, .7); d.vy += 3.4; } })) });
  despierta(1800);
}
/** Fallo: los enlaces se parten y caen; si es repetida solo parpadean los dados. */
export function falla(ruta, tipo) {
  ruta.forEach(i => { dados[i].color.set(COLOR[tipo]); dados[i].luz = 1.1; });
  temblor = quieto ? 0 : tipo === 'mal' ? 1 : .4;
  if (tipo === 'mal') enlaces.forEach((e, k) => { if (!e.g.visible) return; e.mat.color.set(COLOR.mal); trozos.push({ ...e, v: new T.Vector3(alea(-1.6, 1.6), alea(1.5, 3), alea(-1.6, 1.6)), w: alea(-7, 7), vida: 1 }); enlaces[k] = null; });
  enlaces = enlaces.filter(Boolean); enlaces.forEach(e => { e.g.visible = false; }); despierta(1200);
}
/** Dibuja una palabra sobre los dados, letra a letra (la más larga oculta). */
export function muestra(ruta, n) {
  ruta.forEach((_, k) => ondas.push({ t: k * .16, f: () => { const parte = ruta.slice(0, k + 1); selecciona(parte, n); enlaza(parte, n); dados[ruta[k]].luz = 1.7; } }));
  despierta(ruta.length * 160 + 1500);
}
export function limpia() { ondas = []; sueltaTodo(); reflejo.intensity = 0; despierta(); }

// ---------- Rótulo del menú: BOGGLE en dados ----------
const Z_LOGO = 9.5;
function ponLogo(filas) {
  if (logo.filas === filas) return;
  logo.forEach(d => { S.remove(d.m); d.m.geometry.dispose(); d.m.material.dispose(); });
  const cols = 6 / filas; logo = [...'BOGGLE'].map((l, i) => {
    const c = i % cols, f = filas - 1 - Math.floor(i / cols), d = nuevoDado((c - (cols - 1) / 2) * 1.09 + alea(-.02, .02), Z_LOGO + alea(-.05, .05), CIMA + f * .985);
    const caras = conLetra(l, 4); ponLetras(d.m.geometry, caras); d.giro = alea(-.1, .1); d.m.rotation.y = d.giro; d.m.scale.setScalar(1.0);
    if (!quieto) d.tira = { t: -.25 - i * .09, dura: .85, desde: { x: 0, z: 0, y: 6 }, eje: new T.Vector3(alea(-1, 1), alea(-1, 1), alea(-.4, .4)).normalize(), vueltas: alea(.8, 1.4) * Math.PI * 2, caras, puesto: true, golpes: 0 };
    d.m.visible = quieto; S.add(d.m); return d;
  });
  logo.filas = filas; despierta(2200);
}
const sueltos = [];
const atrezo = si => { const cabe = alto() > 480 || alto() > ancho(); sueltos.forEach(m => { m.visible = si && cabe; }); logo.forEach(d => { d.m.visible = si && !(d.tira?.t < 0); }); }; // lo del menú no asoma durante la partida
function ponSueltos() {
  for (const [x, z, giro, cara] of [[-5.6, 6.4, .5, 0], [-4.3, 5.2, -.4, 1], [4.9, 5.7, .9, 2], [6.3, 7, -.2, 0], [-6.4, 10.4, 1.1, 1], [6, 10.9, .35, 2], [1.7, 5.6, .7, 1], [-1.6, 5.1, -.8, 0], [-8.6, 7.6, .2, 2], [8.9, 8.8, -.6, 1]]) {
    const d = nuevoDado(x, z, CIMA); ponLetras(d.m.geometry, Array.from({ length: 6 }, relleno)); d.m.rotation.set([0, Math.PI / 2, Math.PI][cara], giro, 0, 'YXZ'); S.add(d.m); sueltos.push(d.m);
  }
}
export function saludaLogo() { logo.forEach((d, i) => ondas.push({ t: i * .05, f: () => { if (!d.tira && (logo.filas === 1 || i < 3)) d.vy += 5; } })); despierta(); }

// ---------- Cámara: encuadra lo que toca dentro del hueco que deja la interfaz ----------
function encuadra(puntos, hueco, elev) {
  const w = ancho(), h = alto(), caja = new T.Box3().setFromPoints(puntos), mira = caja.getCenter(new T.Vector3()), dir = new T.Vector3(0, Math.sin(elev), Math.cos(elev)), v = new T.Vector3();
  const cam = C.clone(); cam.clearViewOffset(); cam.aspect = w / h; cam.updateProjectionMatrix();
  const mideEn = d => {
    cam.position.copy(mira).addScaledVector(dir, d); cam.lookAt(mira); cam.updateMatrixWorld();
    let a = 1e9, b = -1e9, c = 1e9, e = -1e9;
    for (const p of puntos) { v.copy(p).project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y); }
    return { a, b, c, e };
  };
  let lo = 4, hi = 90;
  for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, r = mideEn(m); if (r.b - r.a > hueco.w || r.e - r.c > hueco.h) lo = m; else hi = m; }
  const r = mideEn(hi);
  return { pos: cam.position.clone(), mira, dx: hueco.x + hueco.w / 2 - (r.a + r.b) / 2, dy: hueco.y + hueco.h / 2 - (r.c + r.e) / 2 };
}
function aplica(p) { C.position.copy(p.pos); C.lookAt(p.mira); C.setViewOffset(ancho(), alto(), -p.dx, -p.dy, ancho(), alto()); foco.target.position.copy(p.mira); foco.position.copy(p.mira).add(p.luz); const lejos = p.pos.distanceTo(p.mira); S.fog.near = lejos * 1.25; S.fog.far = lejos * 3.2; }
const LUZ = new T.Vector3(-6, 14, 5), LUZ_MENU = new T.Vector3(-6, 9, 10);
let huecoDe = () => ({ x: 0, y: 0, w: ancho(), h: alto() });
const destino = () => {
  if (vista === 'menu') { const f = logo.filas || 1, a = 6 / f * 1.09 / 2, ps = []; for (const x of [-a, a]) for (const y of [0, f]) for (const z of [-.5, .5]) ps.push(new T.Vector3(x, y, Z_LOGO + z)); return { ...encuadra(ps, huecoDe('menu'), .36), luz: LUZ_MENU }; }
  const l = fuera(tam) / 2, ps = []; for (const x of [-l, l]) for (const z of [-l, l]) for (const y of [0, .75]) ps.push(new T.Vector3(x, y, z)); return { ...encuadra(ps, huecoDe(vista), 1.36), luz: LUZ };
};
let actual = null;
export function mira(cual, hueco, ms = 1100) {
  const primera = !actual; vista = cual; huecoDe = hueco;
  if (cual === 'menu') ponLogo(ancho() > alto() * .85 ? 1 : 2);
  const d = destino(); if (cual === 'menu') atrezo(true); else mundo.visible = true;
  if (primera || quieto || !ms) { actual = d; viaje = null; aplica(d); } else viaje = { de: actual, a: d, t: 0, dura: ms / 1000 };
  despierta(ms + 400);
}
function mide() {
  R.setSize(ancho(), alto(), false); C.aspect = ancho() / alto(); C.updateProjectionMatrix();
  if (vista) { if (vista === 'menu') ponLogo(ancho() > alto() * .85 ? 1 : 2); viaje = null; atrezo(vista === 'menu'); mundo.visible = vista !== 'menu'; actual = destino(); aplica(actual); }
  despierta();
}

// ---------- Pantalla <-> mesa ----------
const rayo = new T.Raycaster(), plano = new T.Plane(EJE_Y, -(FONDO + CIMA * 2 - .06)), tmp = new T.Vector3(), raton = new T.Vector2();
export function aMesa(x, y) { raton.set(x / ancho() * 2 - 1, 1 - y / alto() * 2); rayo.setFromCamera(raton, C); return rayo.ray.intersectPlane(plano, tmp) ? { x: tmp.x, z: tmp.z } : null; }
export function aPantalla(i) { const d = dados[i]; tmp.set(d.x, FONDO + CIMA * 2, d.z).project(C); return { x: (tmp.x + 1) / 2 * ancho(), y: (1 - tmp.y) / 2 * alto() }; }

// ---------- Bucle ----------
let proximoSaludo = 6;
function mueveDado(d, dt) {
  if (d.tira) return mueveTirada(d, dt);
  const meta = d.alto + d.baja; // muelle: se hunde, rebota y salta con peso
  for (let k = 0; k < 2; k++) { const h = dt / 2; d.vy += ((meta - d.y) * 430 - d.vy * 19) * h; d.y += d.vy * h; }
  d.m.position.set(d.x, d.y, d.z); d.m.rotation.set(0, d.giro, 0);
  d.luz += (d.meta - d.luz) * Math.min(1, dt * (d.meta > d.luz ? 26 : 5));
  const l = Math.min(1, d.luz); d.m.material.color.copy(BLANCO).lerp(d.color, l * .92); d.m.material.emissive.copy(d.color).multiplyScalar(d.luz * .3);
}
function cuadro(t) {
  requestAnimationFrame(cuadro);
  const dt = Math.min(.034, (t - antes) / 1000 || 0); antes = t;
  if (vista === 'menu' && !quieto && !document.hidden) { proximoSaludo -= dt; if (proximoSaludo < 0) { proximoSaludo = alea(3.5, 6); const d = logo[Math.floor(Math.random() * (logo.filas === 1 ? 6 : 3))]; if (d && !d.tira) { d.vy += 4.5; despierta(); } } }
  if (t > hasta) return; // nada se mueve: no se gasta gráfica
  ondas = ondas.filter(o => { o.t -= dt; if (o.t > 0) return true; o.f(); return false; });
  dados.forEach(d => mueveDado(d, dt)); logo.forEach(d => mueveDado(d, dt));
  trozos = trozos.filter(p => { p.vida -= dt * 1.7; p.v.y -= 14 * dt; p.g.position.addScaledVector(p.v, dt); p.g.rotation.y += p.w * dt; p.g.rotation.z += p.w * .6 * dt; p.mat.opacity = Math.max(0, p.vida); p.halo.material.opacity = p.mat.opacity * .4; if (p.vida <= 0) quitaTrozo(p); return p.vida > 0; });
  if (!dados.some(d => d.meta)) reflejo.intensity *= Math.exp(-dt * 5);
  temblor = Math.max(0, temblor - dt * 3.4); mundo.position.x = Math.sin(t * .055) * .13 * temblor;
  if (viaje) {
    viaje.t += dt; const k = suave(Math.min(1, viaje.t / viaje.dura)), { de, a } = viaje;
    actual = { pos: de.pos.clone().lerp(a.pos, k), mira: de.mira.clone().lerp(a.mira, k), luz: de.luz.clone().lerp(a.luz, k), dx: T.MathUtils.lerp(de.dx, a.dx, k), dy: T.MathUtils.lerp(de.dy, a.dy, k) };
    aplica(actual); if (k >= 1) { viaje = null; if (vista !== 'menu') atrezo(false); else mundo.visible = false; } else despierta(200);
  }
  R.render(S, C);
}
