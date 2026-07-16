// PURE VIEW (view-purity enforced): props in, JSX out. May import only the
// configured view allowlist (shared/ui, react) — never a store, never the
// transport client, never a host-framework wrapper. Every dependency the view
// needs arrives through the props seam, so it renders anywhere: the app, the
// workbench grid, a screenshot harness.
export type {{Name}}ViewProps = {
  pending: boolean;
  error?: string;
  // TODO: the values this view renders, as plain data
};

export function {{Name}}View({ pending, error }: {{Name}}ViewProps) {
  if (pending) return <p>Working…</p>;
  if (error) return <p role="alert">{error}</p>;
  return (
    <div>
      {/* TODO: settled state */}
    </div>
  );
}

// State fixtures — the workbench renders the view once per entry. Error
// vocabulary comes from the slice's stable-strings contract (import the
// exported constants; never retype the literals).
export const {{camelName}}ViewStates: Record<string, {{Name}}ViewProps> = {
  pending: { pending: true },
  // error: { pending: false, error: SOME_STABLE_ERROR },
  settled: { pending: false },
};
