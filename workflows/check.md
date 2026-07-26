# Toolcase Check

Run the structural checks and act on the results.

1. Run `node "<toolcase plugin root>/tools/run-checks.mjs" --gates` from the
   repo root (use `--audits` or `--all` when requested). Every check reads
   `fsd.config.json`; the tier lists live there too.

2. For each **gate failure**, fix the cause — do not weaken the check:
   - `graph-debt`: a NEW lateral/up edge → prefer the pay-down ladder (merge
     → extract down → compose higher → @x); only ledger it in `fsd-debt.json`
     with a reason if the coupling is genuinely transitional. A PAID edge →
     delete its ledger line, celebrate in the commit message.
   - `server-isolation` / `barrel-purity` / `view-purity`: move the code to
     the right segment, make the import `import type`, cross via dynamic
     import at the seam, or pass the value through props.
   - `single-loader` / `env-discipline`: route the dependency through the
     declared seam module; editing the config's declared set is legitimate
     ONLY when the architecture deliberately moved the seam — say so.
   - `cycles`: extract the shared part downward or invert the weaker edge.
   - `secret-hygiene`: treat any hit as burned — tell the user to rotate the
     credential; then purge it and ignore `.env`.
   - `event-registry`: declare the event in its slice's `lib/analytics.ts`
     registry (namespaced `<slice>.<event>`, unique repo-wide) and emit only
     the imported constant — never a string literal.
   - `analytics-purity`: move the `track()` call to the wrapper callback or
     the service; the view just invokes the callback prop.

3. For each **audit finding**, apply a clear behavior-preserving fix inside
   the scoped request without another approval round. Prioritize clear,
   reproducible security findings: add regression evidence, remediate, and
   rerun the affected checks. Escalate only when a finding requires product
   policy, external authority, destructive impact, behavior change, or exceeds
   available safety/resource limits.

4. Config edits that change what is enforced (tier moves, allow-list changes,
   socket additions) must be called out explicitly in your report — they are
   policy changes, not fixes.

5. Re-run until gates are green. With exceptions-only notifications, avoid
   standalone progress/completion pings; include the final summary, changes,
   and policy edits in the task handoff.
