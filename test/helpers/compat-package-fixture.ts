import { join } from "node:path";
import { withInstallLock } from "./sandbox-stamp.ts";

export const COMPAT_APP = join(import.meta.dir, "../fixtures/compat-packages/app");
export const COMPAT_PROBE = join(import.meta.dir, "../fixtures/compat-packages/probe");

export async function installCompatApp(): Promise<void> {
  await withInstallLock(async () => {
    const install = Bun.spawn([process.execPath, "install", "--frozen-lockfile"], {
      cwd: COMPAT_APP,
      stdout: "ignore",
      stderr: "pipe",
    });
    const [exitCode, stderr] = await Promise.all([install.exited, new Response(install.stderr).text()]);
    if (exitCode !== 0) throw new Error(`compat packages fixture install failed: ${stderr}`);
  });
}
