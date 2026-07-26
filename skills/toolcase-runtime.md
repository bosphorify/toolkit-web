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
normal filesystem, shell, review, approval, and user-input behavior. Toolcase's
default `process.autonomy.mode` is `safe-local`: a concrete scoped request
authorizes behavior-preserving local edits through spec, build, review, and a
scoped local commit. Do not ask for routine spec, tranche, review, or commit
approval. With `notifications: exceptions-only`, avoid standalone routine
progress or completion notifications; honor host-required updates and give one
final task handoff.

Stop only for genuine product-policy ambiguity; credentials, spend,
paid/provider calls, security configuration, production/shared migrations,
push, deploy, release, or merge; destructive/irreversible action; unresolved
behavior change; unavailable safety evidence or resource limits; or unrelated
user changes that prevent a clean scoped commit. Clear reproducible security
findings inside scope are must-fix work, not a new approval gate.

If the installed plugin root or the matching canonical workflow cannot be
read, stop and report the missing path rather than guessing the workflow.
