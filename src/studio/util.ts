import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

/** First `length` hex characters of a SHA-256, for stable file and cache names. */
export const shortHash = (text: string, length = 16) =>
  createHash("sha256").update(text).digest("hex").slice(0, length);

export function assertUuid(id: string, message: string) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error(message);
}

/** Creates a directory only this user can read, if missing, and returns it. */
export async function privateDir(dir: string) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  return dir;
}

/** A file path inside a private state directory, creating the directory first. */
export async function statePath(dir: string, name: string) {
  return join(await privateDir(dir), name);
}
