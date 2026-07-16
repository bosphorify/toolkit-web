// SERVICE — gate, then dispatch to the adapter the env selects. The gate
// (authentication, authorization, quota) runs before any billable or
// stateful work; rejection uses stable error strings from lib/.
import { decide{{Name}} } from '../lib/{{name}}-core';
import { {{camelName}}Fake } from './{{name}}-fake';
import { {{camelName}}Live } from './{{name}}-live';

// Fake by default: the deterministic no-credentials story. The live adapter
// is selected explicitly by env — never implicitly by key presence alone.
const adapter = () => (process.env.{{CONST_NAME}}_MODE === 'live' ? {{camelName}}Live : {{camelName}}Fake);

export async function {{camelName}}Service(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const decision = decide{{Name}}(input);
  if (!decision.ok) return decision;
  return adapter()(input);
}
