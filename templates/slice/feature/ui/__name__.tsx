// WRAPPER — the thin glue layer. This file (not the view) knows the store,
// the transport client, and any host framework wrapper; it hands pure values
// down through the props seam. Keep it thin: no markup beyond composition,
// no logic beyond wiring — logic belongs in lib/, state in model/.
import { use{{Name}} } from '../model/use-{{name}}';
import { {{Name}}View } from './{{name}}-view';

export function {{Name}}() {
  const { pending, error } = use{{Name}}();
  return <{{Name}}View pending={pending} error={error} />;
}
