// FSD public API barrel — the client-safe surface of the {{name}} entity.
// Runtime server code is NEVER re-exported here (barrel-purity); server
// consumers import @/entities/{{name}}/server. Types may cross:
//   export type { {{Name}}Row } from './server/{{name}}.service';
export { parse{{Name}}, {{CONST_NAME}}_INVALID } from './lib/{{name}}-core';
export { use{{Name}} } from './model/use-{{name}}';
