// HOOK — the React face of the store: subscribe, snapshot, hand plain values
// to the wrapper. Transport calls (the typed client) are dispatched from here
// or from the store's actions — never from the view.
import { useSyncExternalStore } from 'react';
import { {{camelName}}State, subscribe{{Name}}, type {{Name}}State } from './{{name}}-store';

export function use{{Name}}(): {{Name}}State {
  return useSyncExternalStore(subscribe{{Name}}, {{camelName}}State, {{camelName}}State);
}
