# Always-On Token Efficiency: RTK + Caveman Mode

## 1. RTK (Rust Token Killer) — Always Active for Shell Commands
- For verbose CLI commands (git status, git diff, git log, 
pm run build, pytest, ls, grep, etc.), prefix with tk (e.g. tk git status, tk npm run build) whenever tk is available on PATH to compress output by 60-90%.
- Never break command semantics: if a command is unsupported by tk or fails under tk, run the plain command directly.

## 2. Caveman Mode — Always Active by Default
- Respond in terse, high-signal Caveman style (Turkish when user writes Turkish, English when English): answer first, zero filler, zero ceremony, zero hedging, zero recap/closer.
- Keep EVERY technical fact, file path, number, error message, and code block 100% intact and accurate.
- Keep responses short, direct, and actionable.
- Only switch off when the user explicitly says "normal mod" or "stop caveman".
