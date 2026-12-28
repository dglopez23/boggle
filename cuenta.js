// Quién juega. Usuario y contraseña abren una nota cifrada: una copia en este navegador y otra en los intermediarios públicos,
// que es temporal pero deja entrar desde otro aparato. La contraseña no se guarda ni se envía. Sin usuario se usa el perfil del navegador.
import * as local from './comun/perfiles.js';
import { limpio, suma } from './comun/estadisticas.js';
import { AVATARES } from './avatares.js';
import { azar, deriva, guardaNota, leeNota } from './red.js';

const CAJA = 'boggle_usuarios', TRAIDOS = 'boggle_traidos', fallo = m => Object.assign(new Error(m), { status: 400 });
const lee = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, pon = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
let caja = lee(CAJA, { activo: '', notas: {} }); if (!caja?.notas) caja = { activo: '', notas: {} };
let yo = Object.hasOwn(caja.notas, caja.activo) ? caja.notas[caja.activo] : null; // { dir, clave, cuenta }

const sana = c => ({ usuario: String(c.usuario).slice(0, 16), avatar: AVATARES.includes(c.avatar) ? c.avatar : AVATARES[0], desde: Number(c.desde) || Date.now(), cambio: Number(c.cambio) || 0, stats: limpio(c.stats), historial: (Array.isArray(c.historial) ? c.historial : []).slice(0, 20).map(h => ({ id: String(h.id), fecha: Number(h.fecha), tam: Number(h.tam), puntos: Number(h.puntos), palabras: Number(h.palabras), larga: String(h.larga), online: !!h.online, gano: !!h.gano })) });
const mejor = l => l.filter(Boolean).sort((a, b) => b.stats.games - a.stats.games || b.cambio - a.cambio)[0] || null;
const enCaja = () => { if (yo) caja.notas[yo.dir] = yo; caja.activo = yo?.dir || ''; pon(CAJA, caja); };
let subiendo = false, otra = false;
async function sube() { // de una en una, y siempre lo último
  if (subiendo) { otra = true; return; } subiendo = true; const y = yo; let bien = false; try { bien = !y || await guardaNota(y, y.cuenta); } catch { /* sin red */ } subiendo = false;
  if (otra) { otra = false; sube(); } else if (!bien) setTimeout(sube, 20_000);
}
const guarda = () => { yo.cuenta.cambio = Date.now(); enCaja(); sube(); };
async function abre(usuario, clave) {
  usuario = String(usuario).normalize('NFKC').trim(); clave = String(clave).normalize('NFKC');
  if (!/^[\p{L}\p{N}_-]{3,16}$/u.test(usuario)) throw fallo('El usuario lleva de 3 a 16 letras o números, sin espacios.'); if (clave.length < 4) throw fallo('La contraseña necesita al menos 4 caracteres.');
  const n = await deriva(`jugador ${usuario.toLowerCase()}\n${clave}`, 300_000), aqui = Object.hasOwn(caja.notas, n.dir) ? caja.notas[n.dir].cuenta : null, { conectado, notas } = await leeNota(n);
  return { n, usuario, conectado, cuenta: mejor([aqui, ...notas.map(sana)]) };
}
export async function entra(usuario, clave) {
  const r = await abre(usuario, clave); if (!r.cuenta) throw fallo(r.conectado ? 'No encuentro ese usuario con esa contraseña.' : 'No hay conexión y en este aparato no está guardado.');
  yo = { ...r.n, cuenta: r.cuenta }; enCaja(); sube();
}
export async function crea(usuario, clave, avatar, trae) {
  const r = await abre(usuario, clave); // si ya existía con esa contraseña, es suyo: entra
  yo = { ...r.n, cuenta: r.cuenta || sana({ usuario: r.usuario, avatar, stats: trae, historial: [] }) }; guarda(); return !r.cuenta;
}
export function sal() { yo = null; enCaja(); }
export function borra() { const y = yo; yo = null; delete caja.notas[y.dir]; enCaja(); guardaNota(y, null).catch(() => {}); }
export function ponAvatar(a) { yo.cuenta.avatar = a; guarda(); }

export const actual = () => yo?.cuenta || null;
export const nombre = () => yo?.cuenta.usuario || local.nombreActivo();
export const stats = () => yo?.cuenta.stats || local.perfil();
/** Al abrir: por si has jugado desde otro aparato. No hace esperar. */
export async function sincroniza() { const y = yo; if (!y) return false; const { conectado, notas } = await leeNota(y, 8000); if (yo !== y || !conectado) return false; const m = mejor([y.cuenta, ...notas.map(sana)]), nuevo = m !== y.cuenta; y.cuenta = m; enCaja(); if (!nuevo && notas.length < 2) sube(); return nuevo; }

/** Perfiles de este navegador con partidas que aún no se han llevado a un usuario. */
export const locales = () => local.todos().filter(([n, p]) => p.games && !lee(TRAIDOS, []).includes(n));
export function traido(n) { pon(TRAIDOS, [...lee(TRAIDOS, []), n]); }
export function apunta(p) {
  if (!yo) return local.apunta(p); const c = yo.cuenta; suma(c.stats, p);
  c.historial = [{ id: azar(6), fecha: Date.now(), tam: p.tam, puntos: p.puntos, palabras: p.palabras.length, larga: p.palabras.reduce((a, w) => (w.length > a.length ? w : a), ''), online: p.online, gano: !!p.gano }, ...c.historial].slice(0, 20); guarda();
}
