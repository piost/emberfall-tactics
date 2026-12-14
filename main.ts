// Emberfall Tactics: make.fun build entry point.
//
// What this build does, in order:
//   1. validate()      - game/index.html exists and is non-empty, and the
//                        screenshots folder holds 3-4 images that each fit
//                        the 256 KiB cap (fatal under MAKEFUN_STRICT=1).
//   2. copyTree()      - mirror game/ and screenshots/ into the output dir,
//                        wiping the previous copies first so stale files
//                        from an earlier build can never leak into a bundle.
//   3. writeDossier()  - prefer the official kit's buildDossier(dir, caps)
//                        from vendor/makefun-game.ts; only if that file is
//                        absent (or returns nothing) fall back to a local,
//                        equally deterministic dossier writer.
//
// Determinism contract: running this twice must produce byte-identical
// output. That means no timestamps, no absolute paths, sorted file lists,
// and fixed JSON formatting everywhere below. Node 22+ standard library
// only; type-stripping runs this .ts file directly, no build step.
import { createHash } from "node:crypto";
import {
  cpSync, existsSync, mkdirSync, readFileSync, readdirSync,
  rmSync, statSync, writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT: string = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR: string = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");
const GAME_DIR: string = join(ROOT, "game");
const SCREENSHOTS_DIR: string = join(ROOT, "screenshots");
const VENDOR_FILE: string = join(ROOT, "vendor", "makefun-game.ts");
const STRICT: boolean = process.env.MAKEFUN_STRICT === "1";

// Submission limits, named once so validation and the dossier caps below
// can never drift apart. These mirror the kit starter / scorer gate.
const MIN_SCREENSHOTS = 3;
const MAX_SCREENSHOTS = 4;
const MAX_SCREENSHOT_BYTES: number = 256 * 1024; // 262144
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: MAX_SCREENSHOTS, max_bytes: MAX_SCREENSHOT_BYTES },
  game_max_files: 993,
  game_max_bytes: 50331648, // 48 MiB
  game_path_max_bytes: 1000,
} as const;
const IMAGE_EXT: Set<string> = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

// copyTree() deletes before it copies, so refuse output locations where a
// typo would wipe the repository itself or the filesystem root.
function assertSafeOutputDir(): void {
  if (OUTPUT_DIR === ROOT || OUTPUT_DIR === resolve("/")) {
    throw new Error(
      `refusing to build into ${OUTPUT_DIR}: ` +
        "set MAKEFUN_OUTPUT_DIR to a scratch/output directory",
    );
  }
}

const GAME = {
  name: "emberfall-tactics",
  title: "Emberfall Tactics",
  description:
    "An original turn-based tactics game in a single HTML file: four heroes " +
    "on a 10x7 grid, speed-ordered turns, move and attack ranges, terrain, " +
    "enemy AI, and two maps that end in victory or defeat.",
  entry: "game/index.html",
};

function listFiles(dir: string, prefix: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    if (name === ".gitkeep") continue;
    const full: string = join(dir, name);
    const rel: string = prefix + "/" + name;
    if (statSync(full).isDirectory()) out.push(...listFiles(full, rel));
    else out.push(rel);
  }
  return out.sort();
}

function sha256(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function validate(): string[] {
  const entryFile: string = join(GAME_DIR, "index.html");
  if (!existsSync(entryFile)) {
    throw new Error("game/index.html is missing; nothing to bundle");
  }
  if (statSync(entryFile).size === 0) {
    throw new Error("game/index.html is empty; refusing to bundle a blank game");
  }
  const shots: string[] = listFiles(SCREENSHOTS_DIR, "screenshots").filter(
    (f: string): boolean =>
      IMAGE_EXT.has(f.slice(f.lastIndexOf(".")).toLowerCase()),
  );
  // Too many or oversized screenshots are always fatal: the scorer would
  // reject the bundle anyway, so fail here with the offending file named.
  if (shots.length > MAX_SCREENSHOTS) {
    throw new Error(
      `screenshots: expected ${MIN_SCREENSHOTS}-${MAX_SCREENSHOTS} images, ` +
        `found ${shots.length} (${shots.join(", ")})`,
    );
  }
  for (const shot of shots) {
    const size: number = statSync(join(ROOT, shot)).size;
    if (size === 0) {
      throw new Error(`screenshots: ${shot} is empty; replace it with a real capture`);
    }
    if (size > MAX_SCREENSHOT_BYTES) {
      throw new Error(
        `screenshots: ${shot} is ${size} bytes, over the ` +
          `${MAX_SCREENSHOT_BYTES}-byte (256 KiB) limit; downscale or recompress it`,
      );
    }
  }
  // Too few is only a warning in a casual build (screenshots may still be
  // pending), but strict mode - the mode used for submission - must fail.
  if (shots.length < MIN_SCREENSHOTS) {
    const msg: string =
      `screenshots: expected ${MIN_SCREENSHOTS}-${MAX_SCREENSHOTS} images, ` +
      `found ${shots.length}; add real gameplay captures, each <= 256 KiB`;
    if (STRICT) throw new Error(msg);
    console.error("warning: " + msg);
  }
  return shots;
}

function copyTree(from: string, to: string): void {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  if (!existsSync(from)) return;
  cpSync(from, to, {
    recursive: true,
    filter: (src: string): boolean => !src.endsWith(".gitkeep"),
  });
}

function fallbackDossier(shots: string[]): string {
  const files: string[] = [
    ...listFiles(GAME_DIR, "game"),
    ...shots,
  ].sort();
  const dossier = {
    name: GAME.name,
    title: GAME.title,
    description: GAME.description,
    entry: GAME.entry,
    screenshots: shots,
    files: files.map((rel: string) => ({
      path: rel,
      size: statSync(join(ROOT, rel)).size,
      sha256: sha256(join(ROOT, rel)),
    })),
  };
  return JSON.stringify(dossier, null, 2) + "\n";
}

async function writeDossier(shots: string[]): Promise<string> {
  const dossierPath: string = join(OUTPUT_DIR, "dossier.json");
  rmSync(dossierPath, { force: true });
  if (existsSync(VENDOR_FILE)) {
    const kit = await import(pathToFileURL(VENDOR_FILE).href);
    if (typeof kit.buildDossier !== "function") {
      throw new Error("vendor/makefun-game.ts does not export buildDossier");
    }
    // Official signature: buildDossier(dir, caps) -> Uint8Array, where dir
    // already holds game/ and screenshots/ (copied above). The caps are the
    // shared DOSSIER_CAPS constant so they stay in sync with validate().
    const result: unknown = kit.buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
    if (result instanceof Uint8Array && result.length > 0) {
      writeFileSync(dossierPath, result);
    } else if (typeof result === "string" && result.length > 0) {
      writeFileSync(dossierPath, result);
    } else if (result !== undefined && result !== null) {
      // A non-empty return of an unexpected type means the vendor contract
      // changed; surface that instead of silently masking it with fallback.
      throw new Error(
        `vendor buildDossier returned ${typeof result}; expected Uint8Array or string`,
      );
    }
    if (existsSync(dossierPath)) return "vendor buildDossier";
    console.error(
      "warning: vendor buildDossier produced no dossier.json; using fallback",
    );
  }
  writeFileSync(dossierPath, fallbackDossier(shots));
  return existsSync(VENDOR_FILE) ? "fallback (vendor produced nothing)" : "fallback (vendor missing)";
}

async function main(): Promise<void> {
  assertSafeOutputDir();
  const shots: string[] = validate();
  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyTree(GAME_DIR, join(OUTPUT_DIR, "game"));
  copyTree(SCREENSHOTS_DIR, join(OUTPUT_DIR, "screenshots"));
  const via: string = await writeDossier(shots);
  const gameFiles: string[] = listFiles(GAME_DIR, "game");
  console.log(
    `built ${GAME.name} -> ${OUTPUT_DIR} (dossier via ${via}; ` +
      `${gameFiles.length} game file(s), ${shots.length} screenshot(s)` +
      `${STRICT ? ", strict" : ""})`,
  );
}

await main();
