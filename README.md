# Rookline

A private, browser-local chess review studio. The bundled single-thread Stockfish 19 Lite WebAssembly engine runs in a dedicated worker. PGNs and custom engines stay on the device. All runtime assets are included.

## Run locally

From the repository folder, run `node serve.mjs` with Node.js 22 or newer and open [Rookline](http://127.0.0.1:4173). No package installation is required. Any static HTTP server can also serve the contents of `dist` with JavaScript and WebAssembly MIME types.

## Review a game

The app opens the [Opera Game](dist/sample.pgn) at 9...b5 with a saved depth-12 Stockfish analysis. Choose **Analyze game** to repeat the search. Use **Engine settings** to change the depth. Analysis progress includes every position from the initial setup through the final move. Canceling keeps the previous completed review.

Choose **Next mistake** to cycle through mistakes and blunders. **Explore line** shows the engine’s preferred first move on the board. **Compare played line** replays the continuation recorded in the PGN from the same position. The board controls and arrow keys step through either line. **Return to game** restores the original position, where advancing follows the actual PGN. Click a piece and a legal destination to try a different move.

Use **Import PGN** for a file or pasted text. Select a game when the input contains several. **Choose game** switches between games from the same import. The sample is also available in the import dialog.

## Engine packages

Choose a standalone classic JavaScript UCI text worker, or a single-thread Stockfish.js loader and its matching .wasm file with the same base filename. Select paired files together. The loader must accept the WASM URL in its encoded worker URL fragment. Each worker must support uci, isready, position, go depth, scored info with legal UCI principal variations, and bestmove. MultiPV is used when available. External network files, native executables, bare WASM, archives and multi-thread packages are unsupported.

## Ratings and verification

[Classification rules](RATINGS.md) document forced moves, mate scores, centipawn loss and the sacrifice test. The on-screen guide explains each label. Scores in the chart favor White when positive. Move explanations report the mover’s perspective. Ratings depend on the engine and depth.

Run `node tests/review.mjs` for chess and rating checks. The browser-ready engine is Stockfish.js 19.0.1 from [nmrugg/stockfish.js](https://github.com/nmrugg/stockfish.js/tree/v19.0.1), distributed under [GPLv3](dist/vendor/stockfish/Copying.txt). [chess.js](https://github.com/jhlywa/chess.js) is distributed under its [BSD license](dist/vendor/chessjs/LICENSE).

## License

Rookline is under the [PolyForm Noncommercial License 1.0.0](LICENSE). The files in `dist/vendor` are not: Stockfish.js and chess.js keep their own licenses, linked above.
