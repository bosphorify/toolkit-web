// FSD public API barrel — the client-safe surface of {{name}}. Runtime server
// code is NEVER re-exported here (barrel-purity); server consumers import
// @/features/{{name}}/server. Types from server code may be re-exported:
//   export type { {{Name}}Result } from './server/{{name}}.service';
export { {{Name}} } from './ui/{{name}}';
export { {{Name}}View } from './ui/{{name}}-view';
export { use{{Name}} } from './model/use-{{name}}';
