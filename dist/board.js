const spriteUrl = new URL('./assets/pieces/staunton.svg', import.meta.url).href;
const pieceNames = {
  p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king',
};
const files = 'abcdefgh';

function piecesFromFen(fen) {
  const pieces = new Map();
  for (const [rowIndex, row] of fen.split(' ')[0].split('/').entries()) {
    let fileIndex = 0;
    for (const token of row) {
      if (/^[1-8]$/.test(token)) {
        fileIndex += Number(token);
      } else {
        pieces.set(files[fileIndex] + (8 - rowIndex), token);
        fileIndex += 1;
      }
    }
  }
  return pieces;
}

function addPiece(square, piece) {
  const name = pieceNames[piece.toLowerCase()];
  if (!name) return '';
  const color = piece === piece.toUpperCase() ? 'white' : 'black';
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.classList.add('cr-piece', 'cr-piece-' + color);
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', spriteUrl + '#' + name);
  svg.append(use);
  square.append(svg);
  return color + ' ' + name;
}

function addLabel(square, className, value) {
  const node = document.createElement('span');
  node.className = className;
  node.setAttribute('aria-hidden', 'true');
  node.textContent = value;
  square.append(node);
  return node;
}

export function drawBoard(el, { fen, flipped = false, lastMove = '', mark, onSquare, selected, targets = [] }) {
  const pieces = piecesFromFen(fen);
  const activeCell = el.contains(document.activeElement) ? document.activeElement?.dataset.square : null;
  const focusSquare = activeCell || selected || el.dataset.focusSquare || (flipped ? 'e7' : 'e2');
  const from = lastMove?.slice(0, 2);
  const to = lastMove?.slice(2, 4);
  const targetSet = new Set(targets);
  el.classList.add('cr-board');
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Chessboard, ' + (flipped ? 'Black' : 'White') + ' at the bottom');
  el.setAttribute('aria-description', 'Hold Shift and use the arrow keys to focus a square. Enter or Space selects it.');
  const frag = document.createDocumentFragment();
  const buttons = [];
  for (let row = 0; row < 8; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      const file = files[flipped ? 7 - column : column];
      const rank = flipped ? row + 1 : 8 - row;
      const id = file + rank;
      const square = document.createElement('button');
      square.type = 'button';
      square.className = 'cr-square ' + ((row + column) % 2 ? 'cr-dark' : 'cr-light');
      square.dataset.square = id;
      square.tabIndex = focusSquare === id ? 0 : -1;
      if (id === from || id === to) square.classList.add('cr-last');
      if (id === selected) square.classList.add('cr-selected');
      if (column === 0) addLabel(square, 'cr-rank', rank);
      if (row === 7) addLabel(square, 'cr-file', file);
      const piece = pieces.get(id);
      const description = piece ? addPiece(square, piece) : 'empty';
      if (targetSet.has(id)) square.classList.add(piece ? 'cr-capture-target' : 'cr-target');
      if (id === to && mark?.symbol) {
        const badge = addLabel(square, 'cr-badge', mark.symbol);
        if (mark.color) badge.style.backgroundColor = mark.color;
        if (mark.label) badge.title = mark.label;
      }
      const details = [id, description, id === to && mark?.label, id === selected && 'selected', targetSet.has(id) && 'legal destination'];
      square.setAttribute('aria-label', details.filter(Boolean).join(', '));
      square.addEventListener('focus', () => {
        el.dataset.focusSquare = id;
        for (const button of buttons) button.tabIndex = button === square ? 0 : -1;
      });
      square.addEventListener('click', () => onSquare?.(id));
      square.addEventListener('keydown', event => {
        const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[event.key];
        if (!event.shiftKey || !offset) return;
        event.preventDefault();
        event.stopPropagation();
        if ((offset === -1 && column === 0) || (offset === 1 && column === 7)) return;
        buttons[row * 8 + column + offset]?.focus();
      });
      buttons.push(square);
      frag.append(square);
    }
  }
  el.replaceChildren(frag);
  if (activeCell) buttons.find(button => button.dataset.square === activeCell)?.focus({ preventScroll: true });
}
