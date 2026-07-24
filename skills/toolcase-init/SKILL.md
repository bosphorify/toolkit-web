---
name: toolcase-init
description: Configure Toolcase in an already FSD-shaped TypeScript repository by surveying its architecture, filling project-specific slots, creating the minimal config/law/debt/CI footprint, and baselining gates. Use when the user asks to initialize, install, configure, or adopt Toolcase in a repository that already follows Feature-Sliced Design.
---

# Toolcase Init

1. Read `../toolcase-runtime.md` completely.
2. Read `../../workflows/init.md` completely.
3. Resolve the runtime placeholders and follow the canonical init
   workflow exactly.
4. Route a non-FSD or brownfield repository to `$toolcase-adopt`; do not
   disguise a legacy directory map as completed FSD adoption.
