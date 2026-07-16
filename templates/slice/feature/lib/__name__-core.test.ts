import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide{{Name}}, {{CONST_NAME}}_FAILED } from './{{name}}-core';

test('{{name}}: malformed input yields the stable error, never a throw', () => {
  assert.deepEqual(decide{{Name}}(null), { ok: false, error: {{CONST_NAME}}_FAILED });
});

test('{{name}}: valid input passes', () => {
  assert.deepEqual(decide{{Name}}({}), { ok: true });
});
