// PURE CORE — policy only: no IO, no env, no React (naming enforces it).
// Everything here is unit-testable with plain values. Stable error strings
// are API contract: export them once, reference them everywhere (fixtures,
// tests, views) — never retype the literal.
export const {{CONST_NAME}}_FAILED = '{{Name}} failed';

export function decide{{Name}}(input: unknown): { ok: true } | { ok: false; error: string } {
  // TODO: parse, don't cast — malformed input gets a stable error, never a throw
  if (input == null) return { ok: false, error: {{CONST_NAME}}_FAILED };
  return { ok: true };
}
