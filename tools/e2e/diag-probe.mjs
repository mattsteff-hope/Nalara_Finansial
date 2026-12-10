import { spawn, fork } from "node:child_process";
const out = (label, value) => console.log(`PROBE ${label}: ${value}`);
try {
  const child = spawn(process.execPath, ["-e", "console.log(21)"], { stdio: ["ignore", "pipe", "pipe"] });
  let data = "";
  child.stdout.on("data", (d) => (data += d));
  await new Promise((resolve) => child.on("close", resolve));
  out("spawn piped", data.trim() === "21" ? "OK" : `unexpected:${data}`);
} catch (error) { out("spawn piped", `FAIL ${error.code} ${error.message}`); }
try {
  const child = fork(process.execPath, ["-e", "process.send(7); process.exit(0)"], { stdio: ["ignore", "pipe", "pipe", "ipc"] });
  const value = await new Promise((resolve) => { child.on("message", resolve); setTimeout(() => resolve(-1), 10000); });
  out("fork ipc", value === 7 ? "OK" : `unexpected:${value}`);
} catch (error) { out("fork ipc", `FAIL ${error.code} ${error.message}`); }
try {
  const swc = await import("@next/swc-win32-x64-msvc");
  out("load @next/swc", swc ? "OK" : "empty");
} catch (error) { out("load @next/swc", `FAIL ${error.code} ${String(error.message).split("\n")[0]}`); }
try {
  const sg = await import("@ast-grep/napi");
  out("load @ast-grep/napi", sg ? "OK" : "empty");
} catch (error) { out("load @ast-grep/napi", `FAIL ${error.code} ${String(error.message).split("\n")[0]}`); }
