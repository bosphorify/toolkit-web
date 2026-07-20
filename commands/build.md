---
description: Implement the approved spec with the law in the prompt and the gates green as you go
argument-hint: "[spec/feature to implement, default the most recently approved spec]"
---

The implementation loop (docs/PROCESS.md): law-in-prompt, gates green
continuously — never a final cleanup pass.

1. **Load the law.** Read AGENTS.md (and `docs/philosophy.md` if present)
   before writing code; place new files by the layer/segment rules
   (`/toolcase:slice` scaffolds a new slice correct by construction).

2. **Implement the approved spec** ($ARGUMENTS, else the most recently
   approved one) slice by slice: failing test first for pure-core logic
   (`lib/`), then minimal code; bind the acceptance skeleton's scenarios as
   their behavior lands. Stable strings come from the spec's contract-string
   constants — exported once, referenced everywhere.

3. **Keep the gates green as you go**: after each coherent step run
   `node "${CLAUDE_PLUGIN_ROOT}/tools/run-checks.mjs" --gates` and the repo's
   inner-loop tests (unit + acceptance; read package.json scripts). Fix a red
   gate the moment it appears — the cause is one edit old. Never weaken a
   check to pass it; config/policy edits (ledger lines, allow-lists, tier
   moves) are called out explicitly, not slipped in.

4. **Stop on contradiction.** If the spec and reality conflict (a scenario
   unimplementable as written, a contract string collision), stop and ask —
   never silently reinterpret an approved spec.

5. **Close the loop**: full inner-loop suite green, gates green, then report
   what changed and hand off to `/toolcase:review` (the review level is
   computed there, not guessed here).
