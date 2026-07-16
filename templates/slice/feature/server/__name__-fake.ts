// FAKE ADAPTER — deterministic, in-memory, no keys, no network. The fake IS
// the contract the live adapter must honor: same interface, same stable
// errors, same observable behavior. The whole suite runs against this.
export async function {{camelName}}Fake(_input: unknown): Promise<{ ok: boolean; error?: string }> {
  return { ok: true };
}
