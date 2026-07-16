// SERVICE — data access for {{name}}, behind the fake/live seam. TWO LINES OF
// AUTHORIZATION: scope every query by the caller's identity here, AND keep
// row-level security enforcing the same rule beneath ({{PG_HOST}} RLS).
import { parse{{Name}}, type {{Name}} } from '../lib/{{name}}-core';
import { {{camelName}}Fake } from './{{name}}-fake';
import { {{camelName}}Live } from './{{name}}-live';

const adapter = () => (process.env.STORAGE_MODE === 'live' ? {{camelName}}Live : {{camelName}}Fake);

export async function get{{Name}}(userId: string, id: string): Promise<{{Name}} | null> {
  const raw = await adapter().get(userId, id); // owner-scoped in the adapter
  if (raw === null) return null;
  const parsed = parse{{Name}}(raw);
  return parsed.ok ? parsed.value : null;
}
