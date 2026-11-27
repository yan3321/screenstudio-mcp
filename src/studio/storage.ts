import { lstat, readdir, statfs, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";

const DAY_MS = 86_400_000;
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const tag = "ssmcp-[0-9a-f]{8}";
const preview = new RegExp(
  [
    `^(?:(?:frame|sheet|sheet-frame|loop-frame)-${uuid}|window-\\d+-${uuid}|${uuid}-\\d+|`,
    `source-[0-9a-f]{8}-\\d+|sensitive-[0-9a-f]{8}|editor-window-${tag}|editor-frame-${tag}-\\d+)\\.png$`,
  ].join(""),
);

function missing(error: unknown) {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

async function freeBytesAt(path: string): Promise<number> {
  try {
    const fs = await statfs(path);
    return fs.bavail * fs.bsize;
  } catch (error) {
    if (!missing(error) || dirname(path) === path) throw error;
    return freeBytesAt(dirname(path));
  }
}

export async function previewStorage(dir: string, prune = false, now = Date.now()) {
  const root = await lstat(dir).catch((error) => {
    if (!missing(error)) throw error;
    return null;
  });
  if (root && !root.isDirectory()) throw new Error("The MCP state path must be a real directory.");

  const report = {
    stateDir: dir,
    freeBytes: 0,
    topLevelBytes: 0,
    previewBytes: 0,
    eligibleBytes: 0,
    eligibleCount: 0,
    removedBytes: 0,
    removedCount: 0,
    failures: [] as { name: string; code: string }[],
  };
  const names = root
    ? await readdir(dir).catch((error) => {
        if (!missing(error)) throw error;
        return [];
      })
    : [];
  for (const name of names) {
    const file = join(dir, name);
    try {
      const observed = await lstat(file);
      if (!observed.isFile()) continue;
      report.topLevelBytes += observed.size;
      if (!preview.test(name)) continue;
      report.previewBytes += observed.size;
      if (now - observed.mtimeMs <= DAY_MS) continue;
      report.eligibleBytes += observed.size;
      report.eligibleCount++;
      if (!prune) continue;

      const current = await lstat(file);
      if (
        current.dev !== observed.dev ||
        current.ino !== observed.ino ||
        current.ctimeMs !== observed.ctimeMs
      )
        continue;
      await unlink(file);
      report.removedBytes += observed.size;
      report.removedCount++;
    } catch (error) {
      if (!missing(error))
        report.failures.push({ name, code: (error as NodeJS.ErrnoException).code ?? "unknown" });
    }
  }
  report.freeBytes = await freeBytesAt(dir);
  return report;
}
