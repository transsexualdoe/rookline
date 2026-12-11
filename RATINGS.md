# How the review rates moves

These are independent engine-based estimates. They may differ from Chess.com’s ratings. Changing the engine or search depth can change the best move, score, principal variation, and rating.

The app compares a played move with the engine’s first choice at the same position. Scores in a move explanation always belong to the player who made the move. A positive score favors that player. The evaluation bar uses White’s perspective.

When the played move appears in the original search’s ranked lines, its score comes from that same search. Otherwise the app uses the search after the played move, reverses its perspective, and adjusts a winning mate distance to include the move just played. A terminal mate score of zero after the move means the move delivered checkmate. A terminal draw is zero pawns.

## Rating order

1. **Forced (□)** applies whenever exactly one legal move exists.
2. **Brilliant (!!)** requires a first-choice move by a knight, bishop, rook, or queen. Both searches must reach depth 10 and indicate equality or better for the mover. The opponent’s top reply must capture the moved piece on its destination square in both searches. After the mover’s next reply, both lines must still show at least two points of material invested compared with the original position. Material values are pawn 1, knight or bishop 3, rook 5, and queen 9. Normal exchanges and immediate equal-value recaptures fall outside this rule. This conservative test can miss delayed or declined sacrifices.
3. **Great (!)** requires a first-choice move at depth 10 or higher in both searches, a non-losing root score, and a distinct runner-up. The runner-up must cost at least 1.50 pawns, allow an opposing forced mate, or forgo a forced mate while leaving less than a three-pawn advantage.
4. **Best (★)** covers other first-choice moves.

For an alternative with two ordinary pawn evaluations, subtract the played score from the best score, with negative loss treated as zero.

| Rating | Loss in pawns |
|---|---|
| Excellent (◆) | 0.00–0.15 |
| Good (✓) | Over 0.15 through 0.50 |
| Inaccuracy (?!) | Over 0.50 and under 1.20 |
| Mistake (?) | At least 1.20 and under 2.50 |
| Blunder (??) | 2.50 or more |

## Forced mates

Mate scores use the engine’s distance in moves. They are never substituted with an arbitrary centipawn value.

- An alternative that gives the opponent a new forced mate receives **Blunder**.
- Missing a forced mate while retaining a positive pawn evaluation receives **Mistake**. Missing it with a drawish or losing score of zero or below receives **Blunder**.
- A different move that preserves a forced win receives **Excellent**, or **Good** if it extends the mate by more than three moves.
- In an already forced loss, a different move receives **Good**. Shortening survival by at least two moves to a mate in one or two receives **Inaccuracy**.
- If an alternative search discovers a forced win, or escapes an earlier forced loss, it receives **Excellent**. Search horizons can cause these changes.

The recommended line starts in the position before the played move. The engine’s reply to the played move starts one ply later. Reported material changes describe the exact displayed continuation. A player can explore those lines on the board.

## Chess rules and sample

The app includes the [chess.js 1.4.0 rules library](https://github.com/jhlywa/chess.js/tree/v1.4.0). Its BSD-2-Clause license accompanies the vendored file in `dist/vendor/chessjs`.

The sample is Paul Morphy’s 1858 Opera Game in Paris against Duke Karl and Count Isouard. Its PGN includes the full main line through 17. Rd8#. The time control is unspecified.
