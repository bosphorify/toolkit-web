// FAKE ADAPTER — in-memory {{name}} storage, owner-scoped exactly like live.
// The fake IS the contract: same interface, same scoping, same stable errors.
const rows = new Map<string, { owner: string; value: unknown }>();

export const {{camelName}}Fake = {
  async get(userId: string, id: string): Promise<unknown | null> {
    const row = rows.get(id);
    return row && row.owner === userId ? row.value : null; // uniform miss: absent and not-owned are identical
  },
  async put(userId: string, id: string, value: unknown): Promise<void> {
    rows.set(id, { owner: userId, value });
  },
};
