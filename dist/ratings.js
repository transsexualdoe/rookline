import { boardFromFen, legalMoves, lineFromUci } from './chess.js';

export const RATING_RULES = [
  { key: 'brilliant', label: 'Brilliant', symbol: '!!', description: 'At depth 10+, the top move offers a bishop, knight, rook, or queen. The best reply takes it, at least two points of material stay invested after the next move, and both searches still see equality or better.' },
  { key: 'great', label: 'Great', symbol: '!', description: 'At depth 10+, the top move holds equality or wins, and the runner-up costs at least 1.50 pawns, loses a forced mate without retaining a three-pawn advantage, or allows a forced mate.' },
  { key: 'best', label: 'Best', symbol: '★', description: 'The move is the engine’s first choice.' },
  { key: 'excellent', label: 'Excellent', symbol: '◆', description: 'An alternative costs at most 0.15 pawns, or preserves a forced mate within three extra moves.' },
  { key: 'good', label: 'Good', symbol: '✓', description: 'An alternative costs at most 0.50 pawns. A longer forced win or a move in an already forced loss can also receive Good.' },
  { key: 'inaccuracy', label: 'Inaccuracy', symbol: '?!', description: 'The move costs over 0.50 and under 1.20 pawns, or shortens an already forced loss by at least two moves to mate in one or two.' },
  { key: 'mistake', label: 'Mistake', symbol: '?', description: 'The move costs at least 1.20 and under 2.50 pawns, or misses a forced mate while keeping a positive evaluation.' },
  { key: 'blunder', label: 'Blunder', symbol: '??', description: 'The move costs at least 2.50 pawns, allows a new forced mate, or trades a forced win for equality or worse.' },
  { key: 'forced', label: 'Forced', symbol: '□', description: 'Only one legal move exists. The player had no alternative to compare.' }
];

const byKey = Object.fromEntries(RATING_RULES.map(rule => [rule.key, rule]));
const pieceValue = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const pieceName = { n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

function balance(fen, color) {
  let total = 0;
  for (const piece of Object.values(boardFromFen(fen))) {
    const ownPiece = (piece === piece.toUpperCase()) === (color === 'w');
    total += pieceValue[piece.toLowerCase()] * (ownPiece ? 1 : -1);
  }
  return total;
}

function scoreText(score) {
  if (score.type === 'mate') {
    return score.value > 0 ? 'mate in ' + score.value : 'an opposing mate in ' + -score.value;
  }
  return (score.value > 0 ? '+' : score.value < 0 ? '−' : '') + (Math.abs(score.value) / 100).toFixed(2);
}

// Convert a score *after* the played move to a score at its parent node.
// If the mover delivers mate, count the move just played as part of the distance.
function atParent(score) {
  if (!score) return null;
  if (score.type === 'cp') return { type: 'cp', value: -score.value };
  return { type: 'mate', value: score.value <= 0 ? 1 - score.value : -score.value };
}

function nonLosing(score) {
  return score && (score.type === 'mate' ? score.value > 0 : score.value >= 0);
}

function distinctBest(best, second) {
  if (!second || !nonLosing(best)) return false;
  if (second.type === 'mate') return second.value < 0;
  if (best.type === 'mate') return second.value < 300;
  return best.value - second.value >= 150;
}

function lineText(moves) {
  return moves.map((move, i) => {
    const prefix = move.color === 'w' ? move.number + '. ' : i === 0 ? move.number + '…' : '';
    return prefix + move.san;
  }).join(' ');
}

function alternativeRating(best, played) {
  if (best.type === 'mate') {
    if (best.value > 0) {
      if (played.type === 'cp') return played.value > 0 ? 'mistake' : 'blunder';
      if (played.value < 0) return 'blunder';
      return played.value - best.value > 3 ? 'good' : 'excellent';
    }
    if (played.type === 'cp' || played.value > 0) return 'excellent';
    return -played.value <= 2 && played.value - best.value >= 2 ? 'inaccuracy' : 'good';
  }
  if (played.type === 'mate') return played.value < 0 ? 'blunder' : 'excellent';
  const loss = best.value - played.value;
  if (loss >= 250) return 'blunder';
  if (loss >= 120) return 'mistake';
  if (loss > 50) return 'inaccuracy';
  return loss > 15 ? 'good' : 'excellent';
}

function soundSacrifice(move, best, postScore, bestLine, playedLine) {
  if (!pieceName[move.piece] || !nonLosing(best) || !nonLosing(postScore)) return false;
  const reply = bestLine[1];
  if (reply?.to !== move.to || reply.captured !== move.piece || reply.uci !== playedLine[1]?.uci) return false;
  // Both independent PVs must include the mover's reply: a simple recapture or
  // equal exchange must not earn Brilliant on a transient one-ply material dip.
  if (!bestLine[2] || !playedLine[2]) return false;
  const start = balance(move.before, move.color);
  return [bestLine, playedLine].every(line => start - balance(line[2].after, move.color) >= 2);
}

function criticalEvidence(move, best, played, bestLine, playedLine) {
  const side = move.color === 'w' ? 'White' : 'Black';
  const opponent = move.color === 'w' ? 'Black' : 'White';
  const bestSan = bestLine[0].san;
  let text;
  if (best.type === 'mate' && best.value > 0 && !(played.type === 'mate' && played.value > 0)) {
    text = bestSan + ' forces mate in ' + best.value + '. After ' + move.san + ', the engine gives ' + side + ' ' + scoreText(played) + '.';
  } else if (played.type === 'mate' && played.value < 0) {
    text = move.san + ' lets ' + opponent + ' force mate in ' + -played.value + '. ' + bestSan + ' offers ' + side + ' ' + scoreText(best) + '.';
  } else {
    text = 'The engine gives ' + side + ' ' + scoreText(best) + ' with ' + bestSan + ' and ' + scoreText(played) + ' after ' + move.san + '.';
  }
  const continuation = playedLine.slice(1, 5);
  if (continuation.length) {
    const last = continuation.at(-1);
    const loss = balance(move.before, move.color) - balance(last.after, move.color);
    text += loss >= 2
      ? ' After ' + lineText(continuation) + ', ' + opponent + ' has gained ' + loss + ' points of material.'
      : ' One continuation is ' + lineText(continuation) + '.';
  }
  return text;
}

export function rateMove(game, index, beforeAnalysis, afterAnalysis) {
  const move = game.moves[index];
  const top = beforeAnalysis?.lines?.[0];
  const post = afterAnalysis?.lines?.[0];
  const line = move && top ? lineFromUci(move.before, top.pv) : [];
  const playedLine = move ? [move, ...lineFromUci(move.after, post?.pv)] : [];
  const shared = { line, bestMove: line[0]?.san || '', playedLine, loss: null };
  if (!move || !top?.score || !line.length || !post?.score) {
    return { ...shared, key: 'unrated', label: 'Unrated', symbol: '–', explanation: 'Analyze this position to compare the played move with the engine’s choice.' };
  }
  const best = top.score;
  const second = beforeAnalysis.lines[1];
  const postScore = atParent(post.score);
  const recorded = beforeAnalysis.lines.find(entry => entry.pv[0] === move.uci);
  const played = recorded?.score || postScore;
  if (best.type === 'cp' && played.type === 'cp') shared.loss = Math.max(0, best.value - played.value);
  const isBest = line[0].uci === move.uci;
  const side = move.color === 'w' ? 'White' : 'Black';
  let key, explanation;
  if (legalMoves(move.before).length === 1) {
    key = 'forced';
    explanation = move.san + ' is the only legal move for ' + side + '.';
  } else if (isBest) {
    const deep = Math.min(beforeAnalysis.depth || top.depth || 0, afterAnalysis.depth || post.depth || 0) >= 10;
    if (deep && soundSacrifice(move, best, postScore, line, playedLine)) {
      key = 'brilliant';
      const investment = balance(move.before, move.color) - balance(line[2].after, move.color);
      explanation = move.san + ' offers the ' + pieceName[move.piece] + ' and gives ' + side + ' ' + scoreText(best) + '. The line ' + lineText(line.slice(1, 3)) + ' costs ' + side + ' ' + investment + ' points of material.';
    } else if (deep && distinctBest(best, second?.score) && second.pv?.length) {
      key = 'great';
      const other = lineFromUci(move.before, second.pv.slice(0, 1))[0]?.san || 'The next move';
      explanation = move.san + ' gives ' + side + ' ' + scoreText(best) + '. ' + other + ', the next choice, gives ' + scoreText(second.score) + '.';
    } else {
      key = 'best';
      explanation = move.san + ' is the engine’s first choice' + (move.san.endsWith('#') ? ' and delivers checkmate.' : ', with ' + scoreText(best) + ' for ' + side + '.');
    }
  } else {
    key = alternativeRating(best, played);
    explanation = ['mistake', 'blunder', 'inaccuracy'].includes(key)
      ? criticalEvidence(move, best, played, line, playedLine)
      : move.san + ' gives ' + side + ' ' + scoreText(played) + '. The engine prefers ' + shared.bestMove + ' at ' + scoreText(best) + '.';
  }
  const { label, symbol } = byKey[key];
  return { ...shared, key, label, symbol, explanation };
}
