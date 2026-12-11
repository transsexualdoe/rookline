import { Chess, DEFAULT_POSITION } from './vendor/chessjs/chess.js';

const ENDING = /^(1-0|0-1|1\/2-1\/2|\*)$/;

// Keep tags together and split at mainline result tokens. Results in annotations,
// recursive variations, and quoted tag values must never start another game.
function splitGames(pgn) {
  const games = [];
  let section = [];
  let hasMoves = false;
  let variation = 0;
  let i = 0;
  function finish() {
    if (section.length) games.push(section.join('\n'));
    section = [];
    hasMoves = false;
  }
  while (i < pgn.length) {
    const c = pgn[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === ';' || (c === '%' && (i === 0 || pgn[i - 1] === '\n'))) {
      const end = pgn.indexOf('\n', i + 1);
      i = end === -1 ? pgn.length : end + 1;
      continue;
    }
    if (c === '{') {
      const end = pgn.indexOf('}', i + 1);
      if (end === -1) throw new Error('A PGN comment is missing its closing brace.');
      i = end + 1;
      continue;
    }
    if (c === '(') { variation++; i++; continue; }
    if (c === ')') {
      if (!variation) throw new Error('A PGN variation has an extra closing parenthesis.');
      variation--; i++; continue;
    }
    if (c === '[') {
      const start = i++;
      let quoted = false;
      let closed = false;
      while (i < pgn.length) {
        const next = pgn[i++];
        if (next === '\\' && quoted) { i++; continue; }
        if (next === '"') quoted = !quoted;
        if (next === ']' && !quoted) { closed = true; break; }
      }
      if (!closed) throw new Error('A PGN header is missing its closing bracket.');
      if (!variation) {
        if (hasMoves) finish();
        section.push(pgn.slice(start, i));
      }
      continue;
    }
    if (c === '}' || c === ']') throw new Error('Unexpected closing bracket or brace in PGN.');
    const start = i++;
    while (i < pgn.length && !/[\s{}();\[\]]/.test(pgn[i])) i++;
    if (variation) continue;
    const token = pgn.slice(start, i);
    section.push(token);
    hasMoves = true;
    if (ENDING.test(token)) finish();
  }
  if (variation) throw new Error('A PGN variation is missing its closing parenthesis.');
  finish();
  return games;
}

function describe(move) {
  return {
    san: move.san, uci: move.from + move.to + (move.promotion || ''),
    from: move.from, to: move.to, color: move.color, piece: move.piece,
    captured: move.captured, promotion: move.promotion,
    before: move.before, after: move.after, number: Number(move.before.split(' ')[5])
  };
}

export function parseGames(text) {
  const records = splitGames(String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
  if (!records.length) throw new Error('Paste a PGN or choose a .pgn file to import a game.');
  return records.map((record, i) => {
    const chess = new Chess();
    try { chess.loadPgn(record); }
    catch (error) { throw new Error('Game ' + (i + 1) + ' could not be read. ' + error.message); }
    const headers = chess.getHeaders();
    const moves = chess.history({ verbose: true }).map(describe);
    const initialFen = moves[0]?.before || chess.fen();
    return { headers, moves, initialFen, fens: [initialFen, ...moves.map(move => move.after)] };
  });
}

export function legalMoves(fen = DEFAULT_POSITION) {
  return new Chess(fen).moves({ verbose: true }).map(describe);
}

export function lineFromUci(fen, pv = []) {
  const chess = new Chess(fen);
  const moves = [];
  for (const uci of pv) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) break;
    try {
      const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      moves.push(describe(move));
    } catch { break; }
  }
  return moves;
}

export function boardFromFen(fen) {
  const board = {};
  const ranks = fen.split(' ')[0].split('/');
  ranks.forEach((rank, row) => {
    let file = 0;
    for (const piece of rank) {
      if (/\d/.test(piece)) file += Number(piece);
      else { board['abcdefgh'[file] + (8 - row)] = piece; file++; }
    }
  });
  return board;
}
