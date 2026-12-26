// Honest local load-test harness for BUSINESS-MARKETPLACE.
// Run against a started local production server (`pnpm --filter @bm/web start`).
// Usage: node tests/load/marketplace-load.mjs [baseUrl] [concurrency] [totalRequests]

const baseUrl = process.argv[2] ?? "http://127.0.0.1:3000";
const concurrency = Number(process.argv[3] ?? 10);
const totalRequests = Number(process.argv[4] ?? 100);
const targetPath = "/api/v1/health/live";

const latencies = [];
let errors = 0;
let launched = 0;
const startedAt = performance.now();

async function worker() {
  while (true) {
    const index = launched++;
    if (index >= totalRequests) return;
    const t0 = performance.now();
    try {
      const res = await fetch(`${baseUrl}${targetPath}`);
      if (!res.ok) errors += 1;
      await res.text();
    } catch {
      errors += 1;
    } finally {
      latencies.push(performance.now() - t0);
    }
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));
const elapsedSec = (performance.now() - startedAt) / 1000;
latencies.sort((a, b) => a - b);

const pct = (p) => latencies[Math.min(latencies.length - 1, Math.floor(p * latencies.length))] ?? 0;

console.log(
  JSON.stringify(
    {
      target: `${baseUrl}${targetPath}`,
      totalRequests,
      concurrency,
      elapsedSec: Number(elapsedSec.toFixed(3)),
      rps: Number((totalRequests / elapsedSec).toFixed(1)),
      p50Ms: Number(pct(0.5).toFixed(2)),
      p95Ms: Number(pct(0.95).toFixed(2)),
      errorRate: Number(((errors / totalRequests) * 100).toFixed(2)),
      note: "Single-machine local benchmark only; not representative of global multi-region production capacity.",
    },
    null,
    2,
  ),
);
