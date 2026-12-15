import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const savedPath = fileURLToPath(new URL("./.gmail-credentials.xml", import.meta.url));
const loaderPath = fileURLToPath(new URL("./load-gmail-credentials.ps1", import.meta.url));

export function loadEmailCredentials(env = process.env, options = {}) {
  if ((options.platform ?? process.platform) !== "win32" || !(options.exists ?? existsSync)(savedPath)) return env;
  const result = (options.run ?? spawnSync)("powershell.exe", ["-NoProfile", "-NonInteractive", "-File", loaderPath], { windowsHide: true, encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "ignore"] });
  try {
    if (result.status !== 0) throw Error("Could not load credentials");
    const saved = JSON.parse(result.stdout);
    if (typeof saved.user !== "string" || typeof saved.password !== "string" || !saved.user || !saved.password) throw Error("Invalid credentials");
    return { ...env, QUEUE_EMAIL_USER: saved.user, QUEUE_EMAIL_APP_PASSWORD: saved.password };
  } catch {
    console.error("Could not load saved Gmail settings. Run the Gmail setup again as the same Windows user.");
    return env;
  }
}
