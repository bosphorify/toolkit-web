// LIVE ADAPTER — {{ORM}} queries against {{PG_HOST}}, inside an RLS-scoped
// context (the second authorization line). The DB driver itself is loaded
// only by the declared single-loader module (shared/server/db).
export const {{camelName}}Live = {
  async get(_userId: string, _id: string): Promise<unknown | null> {
    // TODO: const db = await import('@/shared/server/db');
    //       owner-scoped query inside an RLS-scoped transaction
    return null;
  },
  async put(_userId: string, _id: string, _value: unknown): Promise<void> {
    // TODO
  },
};
