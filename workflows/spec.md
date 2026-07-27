# Toolcase Spec

The control-plane entrypoint (docs/PROCESS.md): deterministic discovery first,
then the smallest evidence-bound spec. A concrete scoped request supplies
intent authority under safe-local autonomy; only genuine material ambiguity
interrupts the affected feature.

1. **Generate the static plane.** For the selected immutable Git revision,
   generate the canonical inventory, FSD graph, routes/public surfaces,
   server/data boundaries, UI surfaces, test inventory, and evidence index.
   Every artifact is script-generated, revision/hash-bound, and states what it
   proves and does not prove. Never invent graph nodes or edges.

2. **Run Archaeologist/Specifier discovery.** For the selected route or slice,
   inspect the static plane, code, existing tests, public UI/CLI, docs, and data
   boundaries. Write a behavior map whose candidates are explicitly `proven`,
   `inferred`, or `hypothesis`, with confidence, authority, evidence links, and
   boundary names. Untested behavior is a hypothesis, not a preservation claim.

3. **Resolve only material ambiguity.** If different answers would change
   observable behavior, policy, authority, or migration handling, ask one
   concise scenario-specific developer question such as “Does this existing
   behavior intentionally mean X?”. Persist the answer as a versioned decision
   tied to the spec. Block only that feature; immediately dispatch another
   eligible in-scope queue item. When no material ambiguity exists, record
   explicit no-ambiguity evidence.

4. **Create the outcome ledger before build.** Every requested outcome gets:
   - owning feature and observable request;
   - prohibited behaviors;
   - target state and acceptance-evidence requirements;
   - the state vector `Specified`, `Implemented`, `Tested`,
     `Runtime-Verified`, `Deployed`, `Live-Verified`, or terminal `Blocked`;
   - a durable prioritized queue entry and sequential pipeline admission.
   Fill the capability matrix explicitly for UI input/output, transport,
   provider topology, tools, mutations, persistence, and cost. Multiple
   providers require explicit hybrid routing; no dimension defaults silently.

5. **Write both specification artifacts.**
   - Deterministic Gherkin with stable scenario ids and example tables.
   - A separate manual end-to-end outcome QA procedure naming public UI/CLI
     inputs, outputs, and final observable state. QA must be able to automate
     it without a private project API.
   Stable contract strings are declared once. Trust-boundary adversarial cases
   remain mandatory.

6. **Bind the capability surface.** Declare the exact line
   `Frontend: <mode>`, where mode is `none`,
   `presentational`, or `interactive` and create the sibling
   `*.capability.json`. Every new feature spec gets this sidecar. Interactive
   controls bind intent, authorized
   entrypoint/authority, observable effect or visible dev-only label, and an
   acceptance scenario. Presentational UI uses explicit negative scope.

7. **Continue without a routine approval loop.** The accepted request and any
   stored decisions authorize coder admission. Stop only on a genuine unresolved
   decision or external/destructive boundary.
   Do not ask for routine spec or build approval. Otherwise continue directly to
   Toolcase Build with the behavior map, decision records, outcome ledger,
   capability matrix, Gherkin, and manual QA procedure in scope.
