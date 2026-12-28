// Reglas del juego: puntuación, vecindad, creación de tableros y búsqueda de palabras.
import { COMUNES } from './palabras.js';

const BOLSA = 'AAAAAAAAAAAAEEEEEEEEEEEEIIIIIIIIIIOOOOOOOONNNNNNRRRRRRSSSSSSTTTTTLLLLDDDDCCCCMMMMPPBBGGVVFFHHJQXYZU';
const azar = n => Math.floor(Math.random() * n);

export const DURACION = 120;
export const puntos = n => (n < 3 ? 0 : n <= 4 ? 1 : n === 5 ? 2 : n === 6 ? 3 : n === 7 ? 5 : 11);
export const nivel = n => Math.min(8, Math.max(3, n));
export const reloj = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function vecinos(i, n) {
  const f = Math.floor(i / n), c = i % n, r = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    if (!a && !b) continue;
    if (f + a >= 0 && f + a < n && c + b >= 0 && c + b < n) r.push((f + a) * n + c + b);
  }
  return r;
}

function rutaAlAzar(n, largo) {
  for (let intento = 0; intento < 100; intento++) {
    const ruta = [azar(n * n)];
    while (ruta.length < largo) {
      const libres = vecinos(ruta.at(-1), n).filter(i => !ruta.includes(i));
      if (!libres.length) break;
      ruta.push(libres[azar(libres.length)]);
    }
    if (ruta.length === largo) return ruta;
  }
  return null;
}

export function creaTablero(n) {
  const letras = Array.from({ length: n * n }, () => BOLSA[azar(BOLSA.length)]);
  const candidatas = COMUNES.filter(p => p.length >= 4 && p.length <= n + 4);
  const elegidas = new Set();
  while (elegidas.size < Math.max(5, Math.round(n * n / 4))) elegidas.add(candidatas[azar(candidatas.length)]);
  for (const p of elegidas) rutaAlAzar(n, p.length)?.forEach((casilla, k) => { letras[casilla] = p[k].toUpperCase(); });
  return letras;
}

export function rutaDe(palabra, letras, n) {
  const usado = new Set();
  const sigue = (i, k, ruta) => {
    if (letras[i].toLowerCase() !== palabra[k]) return null;
    const nueva = [...ruta, i];
    if (k === palabra.length - 1) return nueva;
    usado.add(i);
    for (const j of vecinos(i, n)) {
      const r = usado.has(j) ? null : sigue(j, k + 1, nueva);
      if (r) return usado.delete(i), r;
    }
    usado.delete(i);
    return null;
  };
  for (let i = 0; i < letras.length; i++) { const r = sigue(i, 0, []); if (r) return r; }
  return null;
}

// ---- Diccionario: se guarda como texto y se busca "\npalabra\n"; así no hay que trocear 600.000 palabras al jugar.
const textos = new Map();
const comunes = new Set(COMUNES);
export function carga(letra) {
  if (!textos.has(letra)) {
    textos.set(letra, fetch(`/boggle/dictionary/${letra}.txt`)
      .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(t => `\n${t.replaceAll('\r', '')}\n`)
      .catch(() => { textos.delete(letra); return '\n'; }));
  }
  return textos.get(letra);
}
export const precarga = letras => { for (const l of new Set(letras)) carga(l.toLowerCase()); };
export const existe = async p => comunes.has(p) || (await carga(p[0])).includes(`\n${p}\n`);

export async function masLarga(letras, n) {
  const cuenta = {};
  for (const l of letras) cuenta[l.toLowerCase()] = (cuenta[l.toLowerCase()] || 0) + 1;
  const cabe = p => { const c = { ...cuenta }; for (const l of p) if (!c[l]--) return false; return true; };
  let mejor = null;
  const prueba = p => {
    if (p.length < 3 || p.length <= (mejor?.palabra.length || 0) || p.length > letras.length || !cabe(p)) return;
    const ruta = rutaDe(p, letras, n);
    if (ruta) mejor = { palabra: p, ruta };
  };
  COMUNES.forEach(prueba);
  for (const l of Object.keys(cuenta)) {
    (await carga(l)).split('\n').forEach(prueba);
    await new Promise(r => setTimeout(r)); // deja respirar a las animaciones
  }
  return mejor;
}
