// STORE — framework-free client state (no React import here; naming enforces
// it for lib/, review keeps it for model/ stores). State that outlives the
// component lives outside it; components subscribe via use-{{name}}.ts.
export type {{Name}}State = {
  pending: boolean;
  error?: string;
};

const IDLE: {{Name}}State = { pending: false };

let state: {{Name}}State = IDLE;
const listeners = new Set<() => void>();

export const {{camelName}}State = (): {{Name}}State => state;

export function subscribe{{Name}}(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function set{{Name}}State(next: {{Name}}State): void {
  state = next;
  for (const l of listeners) l();
}
