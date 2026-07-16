// HOOK — client-side {{name}} state (model/ = the client end of the wire,
// NOT the database model — that lives in server/). Fetches through the typed
// transport client and exposes plain values to wrappers.
import { useState } from 'react';
import type { {{Name}} } from '../lib/{{name}}-core';

export function use{{Name}}(): { value: {{Name}} | null; pending: boolean } {
  const [value] = useState<{{Name}} | null>(null);
  // TODO: subscribe to the transport / store
  return { value, pending: false };
}
