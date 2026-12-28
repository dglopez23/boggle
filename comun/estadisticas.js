// Estadísticas de un jugador. Sin navegador ni disco: lo usan la página y el servidor.
const NUMEROS = ['games', 'total', 'words', 'soloGames', 'onlineGames', 'wins', 'totalLetters', 'bestGameWords', 'timedGames', 'totalPlayedSeconds', 'timedWords', 'timedPoints', 'bestWordsPerMinute', 'longWords'];

export const limpio = p => {
  const r = { longestWord: typeof p?.longestWord === 'string' ? p.longestWord : '', best: {} };
  for (const k of NUMEROS) r[k] = Number(p?.[k]) || 0;
  for (const n of [4, 5, 6]) r.best[n] = Number(p?.best?.[n]) || 0;
  return r;
};
/** Añade una partida a las estadísticas `p`. */
export function suma(p, { palabras, puntos, tam, online, gano, segundos }) {
  p.games++; p.total += puntos; p.words += palabras.length; p[online ? 'onlineGames' : 'soloGames']++; p.wins += gano ? 1 : 0;
  p.best[tam] = Math.max(p.best[tam], puntos);
  for (const w of palabras) { p.totalLetters += w.length; if (w.length >= 6) p.longWords++; if (w.length > p.longestWord.length) p.longestWord = w; }
  p.bestGameWords = Math.max(p.bestGameWords, palabras.length);
  p.timedGames++; p.totalPlayedSeconds += segundos; p.timedWords += palabras.length; p.timedPoints += puntos;
  p.bestWordsPerMinute = Math.max(p.bestWordsPerMinute, palabras.length / (segundos / 60));
  return p;
}
export function resumen(p) {
  const entre = (a, b, d = 1) => (b ? (a / b).toFixed(d) : '—'), min = p.totalPlayedSeconds / 60;
  return [
    ['Partidas', p.games], ['Media de puntos', p.games ? Math.round(p.total / p.games) : 0],
    ['Palabras', p.words], ['Palabras/partida', entre(p.words, p.games)],
    ['Palabras/minuto', entre(p.timedWords, min), 'pace'], ['Puntos/minuto', entre(p.timedPoints, min), 'pace'],
    ['Mejor ritmo', p.bestWordsPerMinute ? p.bestWordsPerMinute.toFixed(1) : '—'], ['Puntos/palabra', entre(p.total, p.words, 2)],
    ['Mejor partida', Math.max(...Object.values(p.best))], ['Máx. palabras', p.bestGameWords],
    ['Palabra más larga', p.longestWord.toUpperCase() || '—', 'longest'],
    ['Letras/palabra', entre(p.totalLetters, p.words)], ['En solitario', p.soloGames],
    ['Online', p.onlineGames], ['Victorias', p.wins],
    ['% victorias', p.onlineGames ? `${Math.round(p.wins / p.onlineGames * 100)}%` : '—'], ['Palabras de 6+', p.longWords],
    ['% palabras largas', p.timedWords ? `${(p.longWords / p.timedWords * 100).toFixed(1)}%` : '—'],
  ];
}
