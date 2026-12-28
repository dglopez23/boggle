// Efectos del tablero. Ninguno bloquea el juego: se puede empezar otra palabra al instante.
const $ = id => document.getElementById(id);
const quieto = matchMedia('(prefers-reduced-motion:reduce)');
const SVG = 'http://www.w3.org/2000/svg';
const COLOR = { 3: '#35d8ff', 4: '#3ee0a0', 5: '#a488ff', 6: '#ffc247', 7: '#ff754f', 8: '#ff4faa' }; // los mismos --c de estilos.css
const color = n => COLOR[n];
let enCurso = [];
const anima = (el, pasos, op) => el.animate(pasos, op);

export function para() { enCurso.forEach(a => a.cancel()); enCurso = []; }

// Una onda recorre las fichas en el orden de la palabra.
export function onda(ruta, centros, n) {
  if (quieto.matches) return;
  const f = $('fichas').children, l = $('letras').children, fuerza = 1.04 + n * .012, c = color(n);
  ruta.forEach((i, k) => {
    const op = { duration: 380, delay: k * 42, easing: 'cubic-bezier(.2,.8,.3,1)' };
    const salto = [{ transform: 'none' }, { transform: `translateY(-${3 + n}px) scale(${fuerza})`, offset: .35 }, { transform: 'none' }];
    enCurso.push(anima(f[i], salto.map((p, j) => ({ ...p, boxShadow: j === 1 ? `inset 0 0 0 99px ${c}, 0 ${8 + n}px #0003, 0 0 26px ${c}` : 'inset 0 0 0 99px transparent, 0 5px #c9beae, 0 0 0 transparent' })), op), anima(l[i], salto, op));
  });
  const p = centros[ruta.at(-1)], aro = document.createElementNS(SVG, 'circle');
  aro.setAttribute('cx', p.x); aro.setAttribute('cy', p.y); aro.setAttribute('r', p.lado * .4); aro.dataset.n = n;
  $('restos').append(aro);
  anima(aro, [{ transform: 'scale(.6)', opacity: .9 }, { transform: `scale(${1.6 + n * .28})`, opacity: 0 }], { duration: 480 + n * 30, delay: ruta.length * 42, easing: 'ease-out', fill: 'both' }).finished.then(() => aro.remove(), () => aro.remove());
  if (n >= 5) {
    const base = '0 22px 55px #0000005c', brillo = `0 0 ${n * 9}px ${c}, 0 0 0 3px ${c}`;
    anima($('marco'), n >= 8 ? [{ boxShadow: base }, { boxShadow: brillo }, { boxShadow: base }, { boxShadow: brillo }, { boxShadow: base }] : [{ boxShadow: base }, { boxShadow: brillo, offset: .3 }, { boxShadow: base }], { duration: n >= 8 ? 1300 : 750, easing: 'ease-out' });
  }
}

// El trazo se parte y cae hacia los lados.
export function rompe(ruta, centros, tipo) {
  if (quieto.matches) return;
  for (let k = 1; k < ruta.length; k++) {
    const a = centros[ruta[k - 1]], b = centros[ruta[k]], s = document.createElementNS(SVG, 'line'), r = () => Math.random() - .5;
    for (const [q, v] of Object.entries({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })) s.setAttribute(q, v);
    s.dataset.n = tipo; s.style.transformBox = 'fill-box'; s.style.transformOrigin = 'center';
    $('restos').append(s);
    anima(s, tipo === 'mal' ? [{ opacity: .85, transform: 'none' }, { opacity: 0, transform: `translate(${r() * 34}px,${14 + r() * 24}px) rotate(${r() * 50}deg) scale(.55)` }] : [{ opacity: .85 }, { opacity: .2 }, { opacity: .85 }, { opacity: 0 }], { duration: 380, easing: 'ease-out', fill: 'both' }).finished.then(() => s.remove(), () => s.remove());
  }
  const d = tipo === 'mal' ? 7 : 3;
  anima($('marco'), [0, -d, d, -d * .6, d * .4, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 280 });
}

// Los puntos salen de la última letra, trazan un arco y entran en el marcador.
export function vuela(puntos, n, desde, alLlegar) {
  if (quieto.matches) return alLlegar();
  const b = document.createElement('b'); b.dataset.n = n; b.textContent = `+${puntos}`;
  $('vuelos').append(b);
  const t = $('tablero').getBoundingClientRect(), m = $('puntos').getBoundingClientRect(), w = b.offsetWidth / 2, h = b.offsetHeight / 2;
  const x0 = t.left + desde.x - w, y0 = t.top + desde.y - h, x1 = m.left + m.width / 2 - w, y1 = m.top + m.height / 2 - h;
  const grande = 1 + (n - 3) * .13, lado = Math.sign(x0 - x1 || 1) * 40, pasos = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12, v = 1 - u, x = v * v * x0 + 2 * v * u * ((x0 + x1) / 2 + lado) + u * u * x1, y = v * v * (y0 - 26) + 2 * v * u * (Math.min(y0, y1) - 10) + u * u * y1;
    pasos.push({ transform: `translate(${x}px,${y}px) scale(${grande * (1 - u * .35)})`, opacity: u === 1 ? .2 : 1, offset: .3 + u * .7 });
  }
  pasos.unshift({ transform: `translate(${x0}px,${y0}px) scale(.3)`, opacity: 0, offset: 0 }, { transform: `translate(${x0}px,${y0 - 26}px) scale(${grande * 1.12})`, opacity: 1, offset: .16 });
  const fin = () => { b.remove(); alLlegar(); };
  anima(b, pasos, { duration: 720, easing: 'linear' }).finished.then(fin, fin);
}

export function golpe(el, n = 3) {
  if (!quieto.matches) anima(el, [{ transform: 'none' }, { transform: `scale(${1.04 + n * .015})`, borderColor: color(n), offset: .3 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
}
export function parpadea(el) {
  el.scrollIntoView({ block: 'nearest' });
  if (!quieto.matches) anima(el, [{ transform: 'none' }, { transform: 'scale(1.18)', background: '#ffcf5a', color: '#33290f' }, { transform: 'none' }, { transform: 'scale(1.12)', background: '#ffcf5a', color: '#33290f' }, { transform: 'none' }], { duration: 620 });
}
