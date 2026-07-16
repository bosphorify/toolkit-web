---
description: Regenerate the FSD dependency map (JSON + interactive HTML) and read it back
argument-hint: "[--html-only]"
---

Regenerate the dependency map from the source — never redraw it by hand.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/tools/fsd-graph.mjs" --summary` from the
   repo root (it reads `fsd.config.json` there).
2. Run `node "${CLAUDE_PLUGIN_ROOT}/tools/fsd-graph.mjs" --html fsd-graph.html`
   and tell the user to open it (layer bands, slice boxes with segment chips,
   cables colored by kind, click panels; theme-aware). The file is
   self-contained — safe to attach to a PR or share.
3. Interpret the summary for the user, in this order:
   - **lateral / up edges** (debt): each one should already be in
     `fsd-debt.json`; if the user asks, sketch the pay-down move (merge,
     extract down, compose higher, or @x as last resort).
   - **sanctioned @x edges**: name them and confirm each still deserves its
     review-stamped status.
   - **transport edges**: just count them — they are the declared socket.
   - Anything in `unclassified` means fsd.config.json's layer paths have
     drifted from the tree — propose the config fix.
4. Do not editorialize about lawful `down` edges unless one looks suspicious
   (e.g. a widget importing ten slices — a composition smell worth naming).
