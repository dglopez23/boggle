// Las reglas de una sala. Se ejecuta en el navegador de quien la crea.
import { AVATARES } from './avatares.js';
const PARTIDA = Number(globalThis.BOGGLE_PARTIDA) || 120_000, GRACIA = 2_500, AUSENTE = 9_000;
const puntos = n => (n < 3 ? 0 : n <= 4 ? 1 : n === 5 ? 2 : n === 6 ? 3 : n === 7 ? 5 : 11), fallo = (status, m) => Object.assign(new Error(m), { status }), azar = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
const presente = p => Date.now() - p.visto < AUSENTE, palabras = l => (Array.isArray(l) ? l.filter(w => typeof w === 'string' && /^[a-zñ]{3,36}$/.test(w)) : []);
export class Sala {
  constructor(guarda, id, previa) { this.guarda = guarda; this.s = previa || { id, phase: 'lobby', size: 4, board: [], endAt: 0, jugadores: [] }; }
  agrega({ name, avatar }, isHost) {
    const j = { id: azar(), token: azar(), name: String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, 18) || 'Jugador', avatar: AVATARES.includes(avatar) ? avatar : '', isHost, visto: Date.now(), found: [], score: 0 };
    this.s.jugadores.push(j); this.guarda(this.s); return { room: this.vista(j), session: { playerId: j.id, token: j.token } };
  }
  recuento() { // las exclusivas valen doble si hay más de un jugador
    const js = this.s.jugadores, veces = new Map(); for (const p of js) for (const w of p.found) veces.set(w, (veces.get(w) || 0) + 1);
    const varios = js.filter(p => p.found.length || presente(p)).length > 1; for (const p of js) p.score = p.found.reduce((t, w) => t + puntos(w.length) * (varios && veces.get(w) === 1 ? 2 : 1), 0);
  }
  mira() { const s = this.s; if (s.phase === 'playing' && Date.now() >= s.endAt + GRACIA) { s.phase = 'finished'; this.recuento(); this.guarda(s); } } // la gracia deja llegar la última palabra de todos
  vista(yo) {
    this.mira(); const { id, phase, size, board, endAt, jugadores } = this.s;
    return { id, phase, size, board, endAt, now: Date.now(), mias: yo.found, players: jugadores.map(p => ({ id: p.id, name: p.name, avatar: p.avatar, isHost: p.isHost, connected: presente(p), score: p.score, words: p.found.length, ...(phase === 'finished' ? { foundWords: p.found } : {}) })) };
  }
  pide(metodo, b, params) {
    const s = this.s; b = b && typeof b === 'object' ? b : {};
    if (metodo === 'POST') return this.agrega(b, true);
    if (metodo === 'PUT' && b.action === 'join') { if (s.jugadores.length >= 12) s.jugadores = s.jugadores.filter(j => j.isHost || Date.now() - j.visto < 60_000); if (s.jugadores.length >= 12) throw fallo(409, 'La sala está llena.'); return this.agrega(b, false); }
    const c = metodo === 'GET' ? params : b, yo = s.jugadores.find(p => p.id === c.playerId && p.token === c.token); if (!yo) throw fallo(403, 'Sesión no válida.');
    yo.visto = Date.now(); this.mira();
    if (metodo === 'PUT' && b.action === 'start') {
      if (!yo.isHost) throw fallo(403, 'Solo quien creó la sala puede empezar.'); const n = Number(b.size); if (![4, 5, 6].includes(n) || b.board?.length !== n * n) throw fallo(400, 'Tablero no válido.');
      Object.assign(s, { phase: 'playing', size: n, board: b.board, endAt: Date.now() + PARTIDA }); for (const j of s.jugadores) { j.found = []; j.score = 0; } this.guarda(s);
    } else if (metodo === 'PUT' && b.action === 'score' && s.phase === 'playing') { yo.found = [...new Set([...yo.found, ...palabras(b.foundWords)])].slice(0, 1000); yo.score = yo.found.reduce((t, w) => t + puntos(w.length), 0); this.guarda(s); }
    return { room: this.vista(yo) };
  }
}
