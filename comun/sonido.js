// Sonido sintetizado: láminas de madera afinadas en escala pentatónica, con un poco de sala.
let ctx, salida, activo = true;
const ESCALA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];
const BASE = 60; // do central
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

export const activa = si => { activo = si; };

function prepara() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(), eco = ctx.createConvolver(), mezcla = ctx.createGain();
    const n = ctx.sampleRate * 1.1, sala = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = sala.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.5; }
    eco.buffer = sala; mezcla.gain.value = .16;
    salida = ctx.createGain(); salida.gain.value = .9;
    salida.connect(comp); salida.connect(eco); eco.connect(mezcla); mezcla.connect(comp); comp.connect(ctx.destination);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {}); // en iPhone también queda 'interrupted' tras una llamada
}

function voz(frec, t, { tipo = 'sine', vol = .1, dura = .3, hasta } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tipo; o.frequency.setValueAtTime(frec, t);
  if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t + dura);
  g.gain.setValueAtTime(1e-4, t);
  g.gain.exponentialRampToValueAtTime(vol, t + .006);
  g.gain.exponentialRampToValueAtTime(1e-4, t + dura);
  o.connect(g).connect(salida); o.start(t); o.stop(t + dura + .02);
}
function lamina(midi, t = 0, vol = .11, dura = .42) {
  const cuando = ctx.currentTime + t, f = hz(midi);
  voz(f, cuando, { vol, dura });
  voz(f * 4, cuando, { vol: vol * .28, dura: dura * .3 });   // el "toc" de la lámina
  voz(f * 9.2, cuando, { vol: vol * .07, dura: .05 });
}
const nota = k => BASE + ESCALA[Math.min(k, ESCALA.length - 1)];

const SONIDOS = {
  letra: k => lamina(nota(k - 1)),
  // El acierto arranca donde se quedó la palabra y resuelve en do.
  acierto: n => {
    const acorde = n >= 8 ? [0, 4, 7, 12, 16, 19, 24] : n >= 6 ? [0, 4, 7, 12, 16] : n === 5 ? [4, 7, 12, 16] : [7, 12];
    acorde.forEach((s, i) => lamina(BASE + 12 + s, i * .055, .1, .5 + n * .06));
    if (n >= 6) [0, 7].forEach(s => voz(hz(BASE - 12 + s), ctx.currentTime, { tipo: 'triangle', vol: .09, dura: 1.1 }));
  },
  llegada: n => lamina(BASE + 24 + (n >= 6 ? 7 : 0), 0, .05, .2),
  fallo: () => { const t = ctx.currentTime; voz(150, t, { vol: .2, dura: .14, hasta: 85 }); voz(128, t + .1, { vol: .16, dura: .18, hasta: 70 }); },
  repetida: () => { lamina(BASE + 7, 0, .08, .16); lamina(BASE + 7, .11, .08, .16); },
  // Dado contra la bandeja: chasquido corto y un cuerpo de madera, distinto cada vez.
  dado: fuerza => {
    const t = ctx.currentTime, n = Math.floor(ctx.sampleRate * .03), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = 1700 + Math.random() * 1900; f.Q.value = 1.6; g.gain.value = .5 * fuerza;
    s.connect(f).connect(g).connect(salida); s.start(t);
    voz(210 + Math.random() * 130, t, { vol: .07 * fuerza, dura: .06, hasta: 120 });
  },
  boton: () => { lamina(BASE + 12, 0, .07, .12); lamina(BASE + 19, .05, .06, .16); },
  tic: () => lamina(BASE + 19, 0, .07, .12),
  fin: () => [0, 4, 7, 12].forEach((s, i) => lamina(BASE + s, i * .11, .12, .8)),
  // Redoble de 2,6 s que se acelera y crece hasta el ganador.
  redoble: () => { for (let t = 0, d = .15; t < 2.6; t += d, d = Math.max(.05, d * .955)) voz(170 + Math.random() * 25, ctx.currentTime + t, { tipo: 'triangle', vol: .05 + t * .045, dura: .09, hasta: 90 }); },
  victoria: () => [0, 4, 7, 12, 16, 24].forEach((s, i) => lamina(BASE + 12 + s, i * .12, .12, 1.1)),
};
export function suena(cual, dato) {
  if (!activo) return;
  try { prepara(); SONIDOS[cual](dato); } catch { /* sin audio se juega igual */ }
}
