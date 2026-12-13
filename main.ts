// Emberfall Tactics: make.fun build entry point.
// Node 22+ standard library only (type-stripping runs this .ts directly).
// Copies game/ and screenshots/ into $MAKEFUN_OUTPUT_DIR (default /output)
// and writes dossier.json there. Running it twice produces byte-identical
// output: no timestamps, sorted file lists, fixed JSON formatting.
//
// If vendor/makefun-game.ts (copied verbatim from the official kit) is
// present, its buildDossier is used. Until then a deterministic local
// fallback writes dossier.json so the build stays reproducible.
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
const MAX_SCREENSHOT_BYTES: number = 256 * 1024;
const IMAGE_EXT: Set<string> = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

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
  if (!existsSync(join(GAME_DIR, "index.html"))) {
    throw new Error("game/index.html is missing");
  }
  const shots: string[] = listFiles(SCREENSHOTS_DIR, "screenshots").filter(
    (f: string): boolean =>
      IMAGE_EXT.has(f.slice(f.lastIndexOf(".")).toLowerCase()),
  );
  if (shots.length > 4) {
    throw new Error(`screenshots: expected 3-4 images, found ${shots.length}`);
  }
  for (const shot of shots) {
    const size: number = statSync(join(ROOT, shot)).size;
    if (size > MAX_SCREENSHOT_BYTES) {
      throw new Error(
        `screenshots: ${shot} is ${size} bytes, over the 256 KiB limit`,
      );
    }
  }
  if (shots.length < 3) {
    const msg: string =
      `screenshots: expected 3-4 images, found ${shots.length} ` +
      "(screenshots still pending; add 3-4 images, each <= 256 KiB)";
    if (process.env.MAKEFUN_STRICT === "1") throw new Error(msg);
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
    // already holds game/ and screenshots/ (copied above). Caps mirror the
    // kit starter / scorer gate.
    const result: unknown = kit.buildDossier(OUTPUT_DIR, {
      text_max_bytes: 163840,
      screenshots: { max: 4, max_bytes: 262144 },
      game_max_files: 993,
      game_max_bytes: 50331648,
      game_path_max_bytes: 1000,
    });
    if (result instanceof Uint8Array) {
      writeFileSync(dossierPath, result);
    } else if (typeof result === "string") {
      writeFileSync(dossierPath, result);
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
  const shots: string[] = validate();
  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyTree(GAME_DIR, join(OUTPUT_DIR, "game"));
  copyTree(SCREENSHOTS_DIR, join(OUTPUT_DIR, "screenshots"));
  const via: string = await writeDossier(shots);
  console.log(`built ${GAME.name} -> ${OUTPUT_DIR} (dossier via ${via})`);
}

await main();
