import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

test("offline shell covers every local module and ignores version query strings", () => {
  const source = fs.readFileSync(path.join(root, "service-worker.js"), "utf8");
  const shellSource =
    source.match(/const APP_SHELL = \[([\s\S]*?)\];/)?.[1] || "";
  const cachedPaths = new Set(
    Array.from(shellSource.matchAll(/"\.\/([^"?]+)"/g), (match) => match[1]),
  );
  const sourceFiles = fs
    .readdirSync(path.join(root, "src"), { recursive: true })
    .filter((entry) => String(entry).endsWith(".js"))
    .map((entry) => `src/${String(entry).replaceAll(path.sep, "/")}`);

  for (const file of sourceFiles) {
    assert.equal(
      cachedPaths.has(file),
      true,
      `${file} is missing from service-worker.js APP_SHELL`,
    );
  }
  assert.equal(cachedPaths.has("src/styles/main.css"), true);
  assert.match(
    source,
    /caches\.match\(event\.request,\s*\{\s*ignoreSearch:\s*true\s*\}\)/s,
  );
  assert.match(
    source,
    /caches\.match\("\.\/index\.html",\s*\{\s*ignoreSearch:\s*true\s*\}\)/s,
  );
});
