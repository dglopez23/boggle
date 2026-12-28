import { limpio, suma, resumen as resume } from './estadisticas.js';
// Perfiles y estadísticas. Misma clave y formato que el original: comparten récords.
const CLAVE = 'boggle_profiles_v4', ANTIGUA = 'boggle_profiles_v3';

let datos = { active: 'Jugador 1', profiles: { 'Jugador 1': limpio() } };
try {
  const g = JSON.parse(localStorage.getItem(CLAVE) || localStorage.getItem(ANTIGUA));
  if (g?.profiles && Object.keys(g.profiles).length) {
    const profiles = Object.fromEntries(Object.entries(g.profiles).map(([n, p]) => [n, limpio(p || {})]));
    datos = { active: Object.hasOwn(profiles, g.active) ? g.active : Object.keys(profiles)[0], profiles };
  }
} catch { /* datos ilegibles: se empieza de cero */ }
const guarda = () => localStorage.setItem(CLAVE, JSON.stringify(datos));

export const nombreActivo = () => datos.active;
export const perfil = () => datos.profiles[datos.active];
export const todos = () => Object.entries(datos.profiles);
export function usa(n) { if (Object.hasOwn(datos.profiles, n)) { datos.active = n; guarda(); } }
export function anade(n) {
  if (Object.hasOwn(datos.profiles, n)) return false;
  datos.profiles = { ...datos.profiles, [n]: limpio() }; datos.active = n; guarda(); return true;
}
export function borra(n) {
  if (todos().length < 2) return;
  delete datos.profiles[n];
  if (datos.active === n) datos.active = todos()[0][0];
  guarda();
}
export function apunta(partida) { suma(perfil(), partida); guarda(); }
export const resumen = () => resume(perfil());
