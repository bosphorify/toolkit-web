---
name: toolcase-build
description: Implement an explicitly approved Toolcase feature specification while following repository law, building slice by slice, binding acceptance scenarios, and keeping structural gates and inner-loop tests green. Use when the user asks to build or implement an approved spec in a Toolcase-managed repository.
---

# Toolcase Build

1. Read `../toolcase-runtime.md` completely.
2. Read `../../workflows/build.md` completely.
3. Resolve the runtime placeholders and follow the canonical build
   workflow exactly.
4. Require an approved spec, stop on contract contradictions, and hand the
   completed diff to `$toolcase-review`.
