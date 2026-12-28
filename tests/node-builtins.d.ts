/** Minimal Node built-in shims so Vitest integrity tests typecheck without adding @types/node. */

declare module "node:fs" {
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string): Uint8Array;
  export function readFileSync(path: string, encoding: "utf8"): string;
  export function readdirSync(path: string): string[];
  export function statSync(path: string): { size: number; isDirectory(): boolean };
}

declare module "node:path" {
  export function resolve(...parts: string[]): string;
}
