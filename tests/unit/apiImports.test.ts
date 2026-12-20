// Vercel's server functions don't resolve the "@/" alias, and CI never loads
// them, so a stray "@/" import in a file an endpoint reaches only fails once
// deployed. This follows every relative import from each api/*.ts file.
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { dirname, join, resolve } from "path";

const root = resolve(__dirname, "../..");
const IMPORT = /(?:from|import\(|import|require\()\s*["']([^"']+)["']/g;

function endpoints(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "_lib" ? [] : endpoints(path);
    return name.endsWith(".ts") ? [path] : [];
  });
}

function resolveFile(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts")]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/** Files reached from an endpoint, and every "@/" import found on the way. */
function walk(entry: string) {
  const seen = new Set<string>();
  const aliased: string[] = [];
  const todo = [entry];
  while (todo.length) {
    const file = todo.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const m of readFileSync(file, "utf8").matchAll(IMPORT)) {
      const spec = m[1];
      if (spec.startsWith("@/")) aliased.push(`${file.replace(root, "")}: ${spec}`);
      else if (spec.startsWith(".")) {
        const next = resolveFile(file, spec);
        if (next) todo.push(next);
        else aliased.push(`${file.replace(root, "")}: ${spec} (not found)`);
      }
    }
  }
  return aliased;
}

describe("server functions", () => {
  const files = endpoints(join(root, "api"));

  it("finds the endpoints", () => {
    expect(files.length).toBeGreaterThan(2);
  });

  it.each(files.map((f) => [f.replace(root, ""), f]))(
    "%s imports nothing through the @/ alias",
    (_name, file) => {
      expect(walk(file)).toEqual([]);
    },
  );
});
