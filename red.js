// Red sin servidor propio: los mensajes van cifrados por dos intermediarios MQTT públicos y, si se puede, directos por WebRTC.
// Quien crea la sala la lleva en su navegador; los demás le preguntan a él.
import { Sala } from './sala.js';
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], RAIZ = 'dglboggle1';
const TE = new TextEncoder(), TD = new TextDecoder(), espera = ms => new Promise(r => setTimeout(r, ms));
export const aB64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const largo = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); }, deB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const azar = (n = 9) => aB64(crypto.getRandomValues(new Uint8Array(n)));

/** De un secreto (código de sala, o usuario y contraseña) salen una dirección que no lo delata y una clave para cifrar. */
export async function deriva(secreto, vueltas) {
  const m = await crypto.subtle.importKey('raw', TE.encode(secreto), 'PBKDF2', false, ['deriveBits']), b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: TE.encode(RAIZ), iterations: vueltas }, m, 384));
  return { dir: `${RAIZ}/${aB64(b.slice(0, 16))}`, clave: aB64(b.slice(16)) };
}
const llave = c => crypto.subtle.importKey('raw', deB64(c), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function cifra(k, o) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, TE.encode(JSON.stringify(o)))), r = new Uint8Array(12 + c.length); r.set(iv); r.set(c, 12); return largo(r); }
async function descifra(k, s) { const b = deB64(s); return JSON.parse(TD.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)))); }

// Cliente MQTT 3.1.1 mínimo sobre WebSocket (el mismo de la Necroporra)
function mqtt(url, tema, recibe) {
  const str = s => { const b = TE.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const pk = (t, ...ps) => { let n = 0; for (const p of ps) n += p.length; const h = [t]; let l = n; do { const d = l & 127; l >>= 7; h.push(l ? d | 128 : d); } while (l); const r = new Uint8Array(h.length + n); r.set(h); let o = h.length; for (const p of ps) { r.set(p, o); o += p.length; } return r; };
  let w, late, fin = false, pausa = 1500, buf = new Uint8Array(0);
  const T = { lista: false, manda(a, s, fija) { if (T.lista && w.bufferedAmount < 2e6) w.send(pk(fija ? 0x31 : 0x30, str(a), TE.encode(s))); }, cierra() { fin = true; clearInterval(late); T.lista = false; try { w.close(); } catch { /* ya cerrada */ } } };
  const abre = () => {
    if (fin) return; buf = new Uint8Array(0); try { w = new WebSocket(url, 'mqtt'); } catch { return; } w.binaryType = 'arraybuffer';
    const guarda = setTimeout(() => w.close(), 12000);
    w.onopen = () => w.send(pk(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str(`bg${azar()}`)]));
    w.onclose = () => { clearTimeout(guarda); clearInterval(late); T.lista = false; if (!fin) { setTimeout(abre, pausa); pausa = Math.min(20000, pausa * 1.6); } };
    w.onmessage = e => {
      const a = new Uint8Array(e.data), nb = new Uint8Array(buf.length + a.length); nb.set(buf); nb.set(a, buf.length); buf = nb;
      for (;;) {
        if (buf.length < 2) return; let l = 0, i = 1, k = 0, d; do { if (i >= buf.length) return; d = buf[i++]; l |= (d & 127) << k; k += 7; } while (d & 128 && k < 28); if (buf.length < i + l) return;
        const t = buf[0] >> 4, b = buf.slice(i, i + l); buf = buf.slice(i + l);
        if (t === 2) { if (b[1]) return w.close(); w.send(pk(0x82, [0, 1, ...str(tema), 0])); }
        else if (t === 9) { clearTimeout(guarda); T.lista = true; pausa = 1500; late = setInterval(() => { if (w.readyState === 1) w.send(new Uint8Array([0xc0, 0])); }, 20000); }
        else if (t === 3) { const n = b[0] << 8 | b[1]; recibe(TD.decode(b.slice(2 + n))); }
      }
    };
  };
  abre(); return T;
}
// WebRTC con la señalización pública de PeerJS: salva las redes que cierran los puertos de MQTT
let peerjs; const cargaPeer = () => (peerjs ||= new Promise(r => { const s = document.createElement('script'); s.src = new URL('./libs/peerjs.min.js', import.meta.url); s.onload = s.onerror = r; document.head.append(s); }));
function directo(dir, anfitrion, recibe) {
  const T = { manda() {}, cierra() { fin = true; try { p?.destroy(); } catch { /* ya cerrado */ } } }, HID = dir.replace(/[^A-Za-z0-9]/g, 'x') + 'z', cs = new Set(), por = new Map(); let p, fin = false;
  const une = c => { c.on('open', () => cs.add(c)); c.on('data', d => { if (typeof d === 'string' && d.length < 4e5) recibe(d, c); }); const adios = () => cs.delete(c); c.on('close', adios); c.on('error', adios); };
  const abre = () => {
    if (fin || !window.Peer) return; try { p?.destroy(); p = anfitrion ? new Peer(HID, { debug: 0 }) : new Peer({ debug: 0 }); } catch { return; }
    if (anfitrion) p.on('connection', une); else { const llama = () => { if (fin || p.destroyed) return; if (!cs.size && p.open) une(p.connect(HID, { reliable: true })); setTimeout(llama, 12000); }; p.on('open', llama); }
    p.on('disconnected', () => setTimeout(() => { try { if (!fin && !p.destroyed) p.reconnect(); } catch { /* se reintenta */ } }, 4000));
    p.on('error', e => { if (e.type !== 'peer-unavailable') setTimeout(abre, 12000); });
  };
  cargaPeer().then(abre); T.apunta = (id, c) => por.set(id, c);
  T.manda = (id, s) => { for (const c of anfitrion ? [por.get(id)] : cs) if (c?.open) try { c.send(s); } catch { /* irá por la otra vía */ } }; return T;
}

// ---------- Memoria del jugador: una nota cifrada que los intermediarios guardan ----------
export async function leeNota({ dir, clave }, ms = 4500) {
  const k = await llave(clave), notas = [], ts = BROKERS.map(u => mqtt(u, dir, s => { if (s) descifra(k, s).then(o => notas.push(o)).catch(() => {}); })), t0 = Date.now(); let lista = 0;
  while (Date.now() - t0 < ms) { await espera(120); if (ts.some(t => t.lista)) lista ||= Date.now(); if (notas.length >= 2 || (lista && Date.now() - lista > 1800)) break; }
  ts.forEach(t => t.cierra()); return { conectado: !!lista, notas };
}
export async function guardaNota({ dir, clave }, dato) { // dato null: la borra
  const s = dato ? await cifra(await llave(clave), dato) : '', hecho = await Promise.all(BROKERS.map(async u => { const t = mqtt(u, `${dir}/x`, () => {}); for (let i = 0; i < 50 && !t.lista; i++) await espera(120); const bien = t.lista; t.manda(dir, s, true); if (bien) await espera(700); t.cierra(); return bien; }));
  return hecho.some(Boolean);
}

// ---------- Salas ----------
const fallo = (estado, m) => Object.assign(new Error(m), { status: estado }), ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', GUARDA = 'boggle_anfitrion';
const memoria = { lee() { try { return JSON.parse(sessionStorage.getItem(GUARDA)); } catch { return null; } }, guarda(s) { try { if (s) sessionStorage.setItem(GUARDA, JSON.stringify(s)); else sessionStorage.removeItem(GUARDA); } catch { /* sin almacenamiento, no sobrevive a recargar */ } } };
let red = null, alCerrar = () => {};
export const cuandoCierren = f => { alCerrar = f; };

async function conecta(id, sala) {
  if (red?.id === id) return red; desconecta();
  const mio = red = { id, sala, cid: azar(), pend: new Map(), vistos: new Map(), vias: [] }, { dir, clave } = await deriva(`sala ${id}`, 120_000), k = await llave(clave);
  const manda = async (cid, o) => { const s = await cifra(k, o), a = sala ? `${dir}/c/${cid}` : `${dir}/h`; for (const v of mio.vias) v.manda(v.apunta ? cid : a, s); }; mio.manda = manda;
  const recibe = async (s, c) => {
    let o; try { o = await descifra(k, s); } catch { return; } if (red !== mio) return;
    if (!sala) { if (o.cierra) { desconecta(); alCerrar(); } else { mio.pend.get(o.q)?.(o); } return; }
    if (typeof o.cid !== 'string' || typeof o.q !== 'string' || o.cid.length > 20 || o.q.length > 20) return;
    if (c) mio.vias.at(-1).apunta(o.cid, c); mio.cids = (mio.cids || new Set()).add(o.cid);
    let r = mio.vistos.get(o.q); // la misma pregunta llega por varias vías: se atiende una vez y se repite la respuesta
    if (!r) { try { r = { datos: sala.pide(o.metodo, o.cuerpo, o.params || {}) }; } catch (e) { r = { error: e.message, estado: e.status || 500 }; } mio.vistos.set(o.q, r); if (mio.vistos.size > 300) mio.vistos.delete(mio.vistos.keys().next().value); }
    manda(o.cid, { q: o.q, ...r });
  };
  if (red !== mio) return mio;
  mio.vias = [...BROKERS.map(u => mqtt(u, sala ? `${dir}/h` : `${dir}/c/${mio.cid}`, recibe)), directo(dir, !!sala, recibe)]; return mio;
}
function desconecta() { red?.vias.forEach(v => v.cierra()); red = null; }
/** Salir de la sala. Si es tuya, se cierra para todos. */
export function sal() {
  const r = red; red = null; memoria.guarda(null); if (!r) return;
  if (r.sala && r.cids) for (const c of r.cids) r.manda(c, { cierra: 1 });
  setTimeout(() => r.vias.forEach(v => v.cierra()), 900);
}
async function pregunta(r, metodo, cuerpo, params, ms, sigue = () => true) {
  const q = azar(); let resp; const llega = new Promise(ok => r.pend.set(q, o => { resp = o; ok(); })), t0 = Date.now();
  while (!resp && Date.now() - t0 < ms && red === r && sigue()) { if (r.vias.length) r.manda('', { q, cid: r.cid, metodo, cuerpo, params }); await Promise.race([llega, espera(r.vias.some(v => v.lista) ? 1600 : 400)]); }
  r.pend.delete(q); if (!resp) throw fallo(0, 'No contesta nadie en esa sala. Quien la creó tiene que tener el juego abierto.');
  if (resp.error) throw fallo(resp.estado, resp.error); return resp.datos;
}
/** Misma forma que la API de salas del servidor, para que el juego no note la diferencia. */
export async function api(metodo, cuerpo, q = '', sigue) {
  const params = Object.fromEntries(new URLSearchParams(q));
  if (metodo === 'POST') { const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => ABC[b % 31]).join(''), sala = new Sala(memoria.guarda, id), d = sala.pide('POST', cuerpo, {}); await conecta(id, sala); return d; }
  const id = String(cuerpo?.roomId || params.id || '').trim().toUpperCase(); if (!/^[A-Z2-9]{6}$/.test(id)) throw fallo(400, 'El código son 6 letras o números.');
  if (red?.id !== id) { const g = memoria.lee(); await conecta(id, g?.id === id && cuerpo?.action !== 'join' ? new Sala(memoria.guarda, id, g) : null); }
  if (red?.sala) return structuredClone(red.sala.pide(metodo, cuerpo, params));
  if (!red) throw fallo(404, 'Esa sala ya no existe.');
  return pregunta(red, metodo, cuerpo, params, cuerpo?.action === 'join' ? 90_000 : metodo === 'GET' ? 8_000 : 12_000, sigue);
}
