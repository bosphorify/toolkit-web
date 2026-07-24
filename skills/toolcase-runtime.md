# Codex runtime

The current skill file is at `<toolcase plugin root>/skills/<skill>/SKILL.md`.
Resolve `<toolcase plugin root>` to that installed plugin root before using
any bundled command, template, tool, or document.

The matching file under `<toolcase plugin root>/workflows/` is the canonical,
platform-neutral workflow. Read it completely. Replace
`<toolcase plugin root>` with the absolute installed plugin root and resolve
named refs/flags from the user's current request. Never pass a documentation
placeholder literally to a shell.

Run Toolcase's bundled Node scripts by absolute path and run them from the
target project root unless the canonical workflow says otherwise. Treat
paths from user input as data; prefer argument-array process APIs or careful
quoting, especially for git refs.

Toolcase has no MCP server, app connector, or hook dependency. Use Codex's
normal filesystem, shell, review, approval, and user-input behavior. Preserve
all consent gates in the canonical workflow: read-only phases may remain
automatic where stated, but writes, refactors, spec approval, review
receipts, and merges keep their documented boundaries.

If the installed plugin root or the matching canonical workflow cannot be
read, stop and report the missing path rather than guessing the workflow.
