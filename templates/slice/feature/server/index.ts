// Server barrel — the server-only surface of {{name}}. Client code never
// imports this statically (server-isolation enforced); the transport layer
// (router/server functions) is the seam.
export { {{camelName}}Service } from './{{name}}.service';
