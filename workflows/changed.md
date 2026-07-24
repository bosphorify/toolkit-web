# Toolcase Changed

Compute the blast radius of the working diff and turn it into a test plan.

1. Run `node "<toolcase plugin root>/tools/fsd-graph.mjs" --changed
   <comparison-ref>` from the repo root, passing the user-supplied git ref as
   one argument (default `HEAD`). It prints
   touched slices, downstream dependents (via reverse runtime edges, with
   distance), and a suggested test scope of slice directories.

2. Translate the scope into this repo's actual test commands (look at
   package.json scripts): unit tests filtered to the affected slice dirs,
   plus the acceptance features that cover the touched slices' behavior.

3. Apply judgment on top of the mechanical output:
   - A touched `shared/*` or entity slice with many dependents → recommend
     the full suite, not a filtered run.
   - Distance-0 (touched) slices need their own tests AND their contract
     surface checked (`contract-snapshot` will catch export drift).
   - Type-only dependents are already excluded by the tool — say so if the
     user expects a wider list.

4. Offer to run the recommended commands; run them if the user says yes (or
   if they asked for that up front).
