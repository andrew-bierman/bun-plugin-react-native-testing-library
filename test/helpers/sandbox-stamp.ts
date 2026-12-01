import path from "node:path";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";

const REPO_ROOT = path.resolve(import.meta.dir, "../..");
const FIXTURE_ROOT = path.join(REPO_ROOT, ".virt-rn-fixture");
let pluginTarball: string | undefined;

export function packedPluginPath(): string {
  if (pluginTarball) return pluginTarball;

  // The app sandboxes live inside this checkout, so a directory dependency can copy itself.
  mkdirSync(FIXTURE_ROOT, { recursive: true });
  const staging = mkdtempSync(path.join(FIXTURE_ROOT, "pack-"));
  try {
    const pack = Bun.spawnSync(
      [process.execPath, "pm", "pack", "--ignore-scripts", "--destination", staging, "--quiet"],
      { cwd: REPO_ROOT, stdout: "pipe", stderr: "pipe" },
    );
    if (pack.exitCode !== 0) throw new Error(`compat fixture pack failed: ${pack.stderr.toString()}`);
    const archive = path.join(staging, path.basename(pack.stdout.toString().trim()));
    const fingerprint = Bun.hash(readFileSync(archive)).toString(16);
    const target = path.join(FIXTURE_ROOT, `plugin-${fingerprint}.tgz`);
    renameSync(archive, target);
    pluginTarball = target;
    return target;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

const INSTALL_LOCK_DIR = path.join(FIXTURE_ROOT, ".install-lock");

/**
 * Serialize sandbox `bun install` runs. Concurrent installs that copy the same
 * `file:` dependency from one source tree have raced into partial copies;
 * installs are infrequent (stamp-gated) so a single lock is enough.
 */
export async function withInstallLock<T>(fn: () => Promise<T>): Promise<T> {
  mkdirSync(path.dirname(INSTALL_LOCK_DIR), { recursive: true });
  const deadline = Date.now() + 120_000;
  for (;;) {
    try {
      mkdirSync(INSTALL_LOCK_DIR);
      break;
    } catch {
      if (Date.now() > deadline) {
        // Steal a stale lock rather than hang the suite on a crashed run.
        rmSync(INSTALL_LOCK_DIR, { recursive: true, force: true });
        continue;
      }
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  try {
    return await fn();
  } finally {
    rmSync(INSTALL_LOCK_DIR, { recursive: true, force: true });
  }
}
