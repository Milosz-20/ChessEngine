# Chess Engine

[![Tests](https://github.com/Milosz-20/ChessEngine/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/Milosz-20/ChessEngine/actions/workflows/tests.yml)

A chess engine written from scratch in Python, following the [Chess Programming Wiki](https://www.chessprogramming.org/) (CPW) as the primary reference and without using an existing chess library. It is built one topic at a time, with the goal of understanding each technique rather than only using it.

The engine can already load any position, generate all legal moves and play and undo them. It cannot choose a move yet: search and evaluation come in stage 3 of the roadmap below.

The long-term goals are:

- an engine with a measured playing strength,
- a bot on [Lichess](https://lichess.org/),
- a web API for playing against the engine and analysing positions,
- a neural network trained for this project (NNUE) that replaces the hand-written evaluation.

## Roadmap

The order follows CPW: first a complete and correct board, then search, and strength testing before any tuning.

| Stage | Scope | Status |
|---|---|---|
| Board and move generation | Bitboards, magic bitboards, all moves including castling, en passant and promotion, make/unmake, FEN loading, perft | Done |
| 1. Project setup | `pyproject.toml`, GitHub Actions, linting, type checking | In progress |
| 2. Complete rules | Zobrist hashing, checkmate, stalemate, threefold repetition, 50-move rule, insufficient material, FEN export | Planned |
| 3. First playing engine | Negamax with alpha-beta, iterative deepening, material evaluation, console game | Planned |
| 4. UCI and strength testing | UCI protocol, time management, engine matches with SPRT, first Elo estimate | Planned |
| 5. Stronger search and evaluation | Move ordering, quiescence search, transposition table, pruning, piece-square tables, each change tested with SPRT | Planned |
| 6. Lichess bot | The engine playing online through its UCI interface | Planned |
| 7. Web API | FastAPI and PostgreSQL: games against the engine, position analysis, Lichess game import | Planned |
| 8. Neural network evaluation | NNUE trained in PyTorch on the engine's own games | Planned |

## Results

Move generation is verified with [perft](https://www.chessprogramming.org/Perft_Results): counting every position reachable at a given depth and comparing the total with the published value. All counts below match and are checked by the test suite.

| Position (CPW) | Depth | Nodes |
|---|---|---|
| Initial position | 3 | 8,902 |
| Position 2 (Kiwipete) | 3 | 97,862 |
| Position 3 | 4 | 43,238 |
| Position 4 | 3 | 9,467 |
| Position 5 | 3 | 62,379 |

Perft currently runs at about 160,000 nodes per second. Elo and SPRT results will be added from stage 4 on.

## Architecture

- **`chess_engine.py`** — the `Bitboard` class (board state as twelve 64-bit integers, one per piece type per color), pseudo-legal and legal move generation, make/unmake and FEN loading. Also contains `MagicManager`, which loads precomputed magic numbers and builds the Rook/Bishop attack lookup tables once, shared by all boards.
- **`move.py`** — the `Move` class: source and target squares, moving and captured piece, promotion piece, and flags for double pawn pushes, en passant and castling.
- **`perft.py`** — the perft function, which counts the positions reachable at a given depth to check that move generation is correct.
- **`helpers.py`** — bitboard utilities (bit counting, occupancy variation generation), file/direction constants, precomputed move-table generators for King/Knight/Pawn, and the on-the-fly slow-path attack functions used both directly and to validate the magic bitboard tables.
- **`generate_magics/`** — a C++ program that searches for valid magic numbers for every square and writes them to `magic_numbers.json`, which the Python engine loads at startup.
- **`tests/`** — pytest tests for make/unmake, plus perft checks against published node counts.
- **`main.py`** — a demonstration script exercising the move generation and magic bitboard lookups implemented so far.

### Why Bitboards and Magic Bitboards?

A bitboard represents the positions of one type of piece as a single 64-bit integer, one bit per square. This makes common chess operations (union of pieces, intersection with attack patterns, counting attackers) simple, fast bitwise operations instead of loops over an 8x8 array.

Sliding pieces (Rook, Bishop, Queen) are harder: their attacks depend on which squares are occupied by blockers. Magic Bitboards solve this by using a precomputed "magic" multiplier per square that hashes the relevant occupancy bits into a small, collision-free index into a precomputed attack table — turning a loop-based calculation into a single array lookup.

## Getting Started

Requires Python 3.12 or newer. The engine itself has no dependencies; the `dev` group installs the test tools.

```bash
git clone https://github.com/Milosz-20/ChessEngine.git
cd ChessEngine
python -m venv .venv
.venv\Scripts\activate        # Linux/macOS: source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install --group dev
```

Run the tests:

```bash
python -m pytest
```

Run the demonstration script:

```bash
python main.py
```

This loads `magic_numbers.json` (generated by `generate_magics/generate_magics.cpp`) and prints move bitboards and magic-lookup verification for the starting position.

`magic_numbers.json` is included in the repository. To regenerate it, compile and run the C++ generator from the project root:

```bash
g++ -O2 generate_magics/generate_magics.cpp -o generate_magics/generate_magics.exe
./generate_magics/generate_magics.exe
```
