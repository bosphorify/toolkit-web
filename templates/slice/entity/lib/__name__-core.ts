// PURE CORE — the {{name}} entity's domain logic: parsing, invariants,
// derivations. No IO, no env, no React. Parse, don't cast: stored/wire data
// enters through parse{{Name}} and malformed input gets a stable error.
export const {{CONST_NAME}}_INVALID = 'Invalid {{name}}';

export type {{Name}} = {
  id: string;
  // TODO: domain fields
};

export function parse{{Name}}(raw: unknown): { ok: true; value: {{Name}} } | { ok: false; error: string } {
  if (typeof raw !== 'object' || raw === null || typeof (raw as { id?: unknown }).id !== 'string') {
    return { ok: false, error: {{CONST_NAME}}_INVALID };
  }
  return { ok: true, value: raw as {{Name}} };
}
