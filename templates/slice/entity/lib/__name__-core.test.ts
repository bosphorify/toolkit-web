import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse{{Name}}, {{CONST_NAME}}_INVALID } from './{{name}}-core';

test('{{name}}: malformed input yields the stable error, never a throw', () => {
  assert.deepEqual(parse{{Name}}(42), { ok: false, error: {{CONST_NAME}}_INVALID });
});

test('{{name}}: well-formed input round-trips', () => {
  const r = parse{{Name}}({ id: 'a' });
  assert.equal(r.ok, true);
});
