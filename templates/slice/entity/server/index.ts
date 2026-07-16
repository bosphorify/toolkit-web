// Server barrel — the server-only surface of the {{name}} entity. If a peer
// slice must reach in (last resort), give it an explicit @x surface:
// server/@x/<consumer>.ts re-exporting exactly what that consumer may use.
export { get{{Name}} } from './{{name}}.service';
