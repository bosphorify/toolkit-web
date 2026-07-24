---
name: toolcase-changed
description: Compute the Toolcase blast radius of a git diff, identify touched FSD slices and reverse-edge dependents, and translate the result into repository-specific test commands. Use when the user asks what a change affects, which tests to run, for a diff impact analysis, or supplies a comparison git ref.
---

# Toolcase Changed

1. Read `../toolcase-runtime.md` completely.
2. Read `../../workflows/changed.md` completely.
3. Resolve the runtime placeholders and follow the canonical changed
   workflow exactly.
4. Compute the scope first; do not run the recommended project test commands
   unless the user requested execution or consents when offered.
