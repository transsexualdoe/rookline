// All engine computation runs in a dedicated worker. UCI scores below retain
// the engine's perspective (the player to move in the searched position).
const BUILTIN = new URL('./vendor/stockfish/stockfish-19-lite-single.js', import.meta.url);
export const DEFAULT_ENGINE_NAME = 'Stockfish 19 Lite';
const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const abortError = () => new DOMException('Analysis cancelled.', 'AbortError');

// Give uploaded code its own opaque origin. The frame creates the worker and
// its optional WASM URL locally. Only UCI text crosses the private port.
function customTransport(engine) {
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.title = 'Local chess engine';
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; connect-src blob:">
    <script>
    addEventListener('message', function init(event) {
      if (event.source !== parent || !event.ports[0]) return;
      removeEventListener('message', init);
      const port = event.ports[0];
      try {
        const script = URL.createObjectURL(new Blob([event.data.js], {type:'text/javascript'}));
        const wasm = event.data.wasm && URL.createObjectURL(new Blob([event.data.wasm], {type:'application/wasm'}));
        const worker = new Worker(script + (wasm ? '#' + encodeURIComponent(wasm) : ''));
        worker.onmessage = e => { if (typeof e.data === 'string') port.postMessage({line:e.data}); };
        worker.onerror = () => port.postMessage({error:true});
        port.onmessage = e => { if (typeof e.data === 'string') worker.postMessage(e.data); };
      } catch { port.postMessage({error:true}); }
    });
    <\/script>`;
  const channel = new MessageChannel();
  const transport = {
    postMessage: value => channel.port1.postMessage(value),
    terminate() {
      frame.onload = null;
      channel.port1.close();
      frame.remove();
    }
  };
  channel.port1.onmessage = event => {
    if (event.data.error) transport.onerror?.();
    else transport.onmessage?.({data:event.data.line});
  };
  frame.onload = () => frame.contentWindow.postMessage({ js:engine.js, wasm:engine.wasm }, '*', [channel.port2]);
  document.body.append(frame);
  return transport;
}

class UciSession {
  constructor(engine, signal) {
    signal?.throwIfAborted();
    this.signal = signal;
    this.worker = engine ? customTransport(engine) : new Worker(BUILTIN);
    this.abort = () => this.fail(abortError());
    signal?.addEventListener('abort', this.abort, {once:true});
    this.worker.onerror = () => this.fail(new Error(engine
      ? 'This engine could not start. Use a standalone UCI JavaScript worker or matching single-thread Stockfish.js and WASM files.'
      : 'Stockfish could not start. Serve the app over HTTP and check that its JavaScript and WASM files are available.'));
    this.worker.onmessageerror = () => this.fail(new Error('The engine sent an unreadable response.'));
    this.worker.onmessage = event => {
      if (typeof event.data !== 'string') return;
      for (const raw of event.data.split(/\r?\n/)) {
        const line = raw.trim();
        if (line && this.pending) {
          try { this.pending.read(line); }
          catch (error) { this.fail(error); }
        }
      }
    };
  }
  fail(error) {
    this.error = error;
    const pending = this.pending;
    this.pending = null;
    if (pending) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
  }
  request(command, read, timeout = 30000) {
    if (this.error) return Promise.reject(this.error);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.fail(new Error('The engine timed out waiting for a UCI response. Try a lower depth or a compatible worker.')), timeout);
      this.pending = { timer, reject, read: line => {
        const result = read(line);
        if (result !== undefined) {
          clearTimeout(timer);
          this.pending = null;
          resolve(result);
        }
      }};
      try { this.worker.postMessage(command); }
      catch (error) { this.fail(error); }
    });
  }
  async initialize() {
    let name = '';
    let multi = false;
    await this.request('uci', line => {
      if (line.startsWith('id name ')) name = line.slice(8);
      if (/^option name MultiPV type spin\b/i.test(line)) multi = true;
      return line === 'uciok' ? true : undefined;
    });
    if (multi) this.worker.postMessage('setoption name MultiPV value 2');
    this.worker.postMessage('ucinewgame');
    await this.request('isready', line => line === 'readyok' ? true : undefined);
    return name;
  }
  async search(position, fen, depth) {
    const ranked = new Map();
    this.worker.postMessage(position);
    const best = await this.request('go depth ' + depth, line => {
      if (line.startsWith('bestmove ')) return line.split(/\s+/)[1];
      if (!line.startsWith('info ') || /\b(lowerbound|upperbound)\b/.test(line)) return;
      const score = /\bscore (cp|mate) (-?\d+)\b/.exec(line);
      if (!score) return;
      const reached = Number(/\bdepth (\d+)/.exec(line)?.[1] || 0);
      const rank = Number(/\bmultipv (\d+)/.exec(line)?.[1] || 1);
      const pv = /\bpv\s+(.+)$/.exec(line)?.[1].trim().split(/\s+/) || [];
      if (pv.some(move => !UCI_MOVE.test(move))) return;
      const existing = ranked.get(rank);
      if (!existing || reached >= existing.depth) {
        ranked.set(rank, {depth:reached, score:{type:score[1], value:Number(score[2])}, pv});
      }
    }, 30 * 60 * 1000);
    const top = ranked.get(1);
    if (!top) throw new Error('The engine returned a move without a usable UCI evaluation.');
    if (UCI_MOVE.test(best) && top.pv[0] !== best) {
      throw new Error('The engine returned inconsistent best-move and continuation data.');
    }
    const second = ranked.get(2);
    const lines = second && second.depth === top.depth && second.pv[0] !== top.pv[0] ? [top, second] : [top];
    return {fen, depth:top.depth, lines};
  }
  close() {
    this.signal?.removeEventListener('abort', this.abort);
    this.worker.terminate();
  }
}

export async function loadEnginePackage(files) {
  const list = Array.from(files || []);
  const scripts = list.filter(file => /\.js$/i.test(file.name));
  const modules = list.filter(file => /\.wasm$/i.test(file.name));
  if (scripts.length !== 1 || modules.length > 1 || list.length !== scripts.length + modules.length) {
    throw new Error('Choose one .js UCI worker, or select its matching .js and .wasm files together. ZIP archives, bare WASM and native engines are unsupported.');
  }
  const [js] = scripts;
  const [wasm] = modules;
  if (wasm && wasm.name.replace(/\.wasm$/i, '') !== js.name.replace(/\.js$/i, '')) {
    throw new Error('The .js and .wasm files must have the same base filename.');
  }
  const engine = {js, wasm, name:js.name};
  const session = new UciSession(engine);
  try { engine.name = (await session.initialize()) || js.name; }
  finally { session.close(); }
  return engine;
}

export async function analyzeGame({fens, moves, depth = 12, signal, onProgress, engine = null}) {
  if (!Number.isInteger(depth) || depth < 1 || depth > 22) {
    throw new Error('Choose a whole-number depth between 1 and 22.');
  }
  if (!Array.isArray(fens) || !fens.length || fens.some(fen => typeof fen !== 'string' || /[\r\n]/.test(fen))) {
    throw new Error('The game contains an invalid position.');
  }
  const history = moves?.map(move => typeof move === 'string' ? move : move.uci);
  if (history && (history.length !== fens.length - 1 || history.some(move => !UCI_MOVE.test(move)))) {
    throw new Error('The move history does not match the game positions.');
  }
  const session = new UciSession(engine, signal);
  try {
    await session.initialize();
    const results = [];
    let replay = 'position fen ' + fens[0];
    for (let index = 0; index < fens.length; index++) {
      signal?.throwIfAborted();
      if (history && index) replay += (index === 1 ? ' moves ' : ' ') + history[index-1];
      const position = history ? replay : 'position fen ' + fens[index];
      const result = await session.search(position, fens[index], depth);
      results.push(result);
      onProgress?.({completed:index + 1, total:fens.length, depth:result.depth, index, result});
    }
    return results;
  } finally { session.close(); }
}
