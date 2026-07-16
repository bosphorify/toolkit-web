// LIVE ADAPTER — the thin IO shell around the real dependency. Environmentally
// unsuitable code stays here; policy stays in lib/. Raw failure detail is
// logged server-side; callers receive the stable error string only.
import { {{CONST_NAME}}_FAILED } from '../lib/{{name}}-core';

export async function {{camelName}}Live(_input: unknown): Promise<{ ok: boolean; error?: string }> {
  try {
    // TODO: call the real dependency
    return { ok: true };
  } catch (e) {
    console.error('[{{name}}] live adapter failed:', e);
    return { ok: false, error: {{CONST_NAME}}_FAILED };
  }
}
