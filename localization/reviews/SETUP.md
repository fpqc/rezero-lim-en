# Infrastructure QA · upstream v1.2

Sample scope is prologue section 1 lines 1 and 7, both captions and replies at 17, the home Story button and backlog Close label.

The production viewer smoke test opens an isolated browser profile, locates the translated home label, checks glyph layout and box fit for narration and dialogue on the actual Pixi stage, renders a frame, checks both displayed captions, chooses the second option and verifies original Japanese branch data, destination 18 and the English reply in backlog. It reloads in Japanese mode and checks the Japanese home label. This choice reconverges. Additional divergent paths, locks, long labels and timed subtitles need chapter-specific QA.

Result on 2026-12-12: production Vite build and Chromium smoke passed. The captured 720 × 960 narration frame shows two English lines fully inside the panel. All three release fonts contain printable ASCII, curly quotation marks, ellipsis and em dash. Negative validation and idempotent insertion checks passed.

Optional chapter notes may record coverage and route legs, source IDs requiring judgment, resolved decisions, automated check and render outcomes, outstanding issues. Keep only actionable evidence.

## Runtime overlay checks

The production Chromium test rendered untranslated prologue line 2 in Japanese between English samples and opened untranslated section 1001 in English mode. A test-only response replaced one English line after reload and supplied a stale Japanese guard for a neighboring line. The first line changed immediately and the second displayed the original Japanese in the same engine build. Choice 2, its original destination, English backlog and Japanese mode also passed.

Two coverage runs produced byte-identical JSON. The second consecutive build reused the engine. No release assets or source translations changed during migration.
