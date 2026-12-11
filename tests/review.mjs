import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boardFromFen, legalMoves, lineFromUci, parseGames } from '../dist/chess.js';
import { rateMove } from '../dist/ratings.js';

const sample = readFileSync(new URL('../dist/sample.pgn', import.meta.url), 'utf8');
const [opera] = parseGames(sample);
assert.equal(opera.moves.length, 33);
assert.equal(opera.moves.at(-1).san, 'Rd8#');
assert.equal(opera.fens.length, 34);
assert.equal(boardFromFen(opera.initialFen).e1, 'K');
assert.equal(legalMoves(opera.initialFen).length, 20);
assert.equal(legalMoves(opera.fens.at(-1)).length, 0);
assert.equal(lineFromUci(opera.initialFen, ['e2e4', 'c7c5'])[1].san, 'c5');
assert.equal(lineFromUci(opera.initialFen, ['e2e5']).length, 0);
assert.equal(parseGames(sample + '\n' + sample).length, 2);
const pair = parseGames('1. e4 {1-0} (1. d4 d5 (1... Nf6)) e5 ; 0-1\n2. Nf3 *\n1.d4 d5 *');
assert.deepEqual(pair.map(game => game.moves.length), [3, 2]);
assert.throws(() => parseGames('1. e5 *'));
assert.throws(() => parseGames('1. e4 {unclosed'));

function analysis(score, pv, second = null, depth = 12) {
  const scored = (value, path) => ({ depth, score: typeof value === 'number' ? { type: 'cp', value } : value, pv: path });
  return { depth, lines: [scored(score, pv), ...(second ? [scored(...second)] : [])] };
}
const mate = value => ({ type: 'mate', value });
const first = opera.moves[0];
const after = cp => analysis(cp, ['e7e5']);
const best = analysis(20, ['d2d4', 'g8f6']);
function classify(post) { return rateMove(opera, 0, best, post); }
assert.equal(classify(after(-5)).key, 'excellent');  // 20 - 5 = 15
assert.equal(classify(after(30)).key, 'good');      // 20 - (-30) = 50
assert.equal(classify(after(31)).key, 'inaccuracy');
assert.equal(classify(after(100)).key, 'mistake');
assert.equal(classify(after(230)).key, 'blunder');
assert.equal(classify(analysis(mate(2), ['e7e5'])).key, 'blunder');
const black = rateMove(opera, 1, analysis(25, ['c7c5']), analysis(300, ['g1f3']));
assert.equal(black.key, 'blunder');
assert.match(black.explanation, /Black \+0\.25 with c5 and −3\.00 after e5/);
const missed = rateMove(opera, 0, analysis(mate(3), ['d2d4']), after(-10));
assert.equal(missed.key, 'mistake');
assert.match(missed.explanation, /forces mate in 3/);
const choice = rateMove(opera, 0, analysis(100, [first.uci], [-75, ['d2d4']]), after(-100));
assert.equal(choice.key, 'great');
const index = opera.moves.findIndex(move => move.san === 'Qb8+');
const pv = opera.moves.slice(index).map(move => move.uci);
const sacrifice = rateMove(opera, index, analysis(mate(2), pv), analysis(mate(-1), pv.slice(1)));
assert.equal(sacrifice.key, 'brilliant');
assert.equal(sacrifice.line.at(-1).after, opera.fens.at(-1));
const shallow = rateMove(opera, index, analysis(mate(2), pv, null, 8), analysis(mate(-1), pv.slice(1), null, 8));
assert.equal(shallow.key, 'best');
const forced = rateMove(opera, index + 1, analysis(mate(-1), pv.slice(1)), analysis(mate(1), pv.slice(2)));
assert.equal(forced.key, 'forced');
const terminal = rateMove(opera, index + 2, analysis(mate(1), pv.slice(2)), analysis(mate(0), []));
assert.match(terminal.explanation, /checkmate/);
console.log('PGN replay, terminal states, mover perspective, rating boundaries, and sound-sacrifice checks passed.');
