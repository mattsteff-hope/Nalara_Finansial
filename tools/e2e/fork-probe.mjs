import { fork } from "node:child_process";
const child = fork(process.execPath, ["-e", "process.send(7); process.exit(0)"], { stdio: ["ignore", "pipe", "pipe", "ipc"] });
child.on("error", (e) => console.log("FORK error:", e.code, e.errno, e.message));
child.on("exit", (code, signal) => console.log("FORK exit:", code, signal));
child.on("message", (m) => console.log("FORK message:", m));
await new Promise((r) => setTimeout(r, 8000));
