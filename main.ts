// Fortune in One Breath — entry emitter.
//
// What this program does, end to end:
//   * picks up the fortune text shipped in entry.txt next to this file,
//   * makes sure it is one genuine fortune line that fits the gate
//     (a single sentence, between 1 and 80 characters, real UTF-8),
//   * drops those exact bytes into <output dir>/entry.txt, and
//   * double-checks the copy before reporting success.
//
// Anything wrong — a missing source file, bad encoding, a line that
// breaks the gate — stops the run with a message on stderr and
// exit code 1, so the grader never sees a half-written output.

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const LIMIT = 80;
const ENDERS = new Set([".", "!", "?"]);
const FALLBACK_OUT = "/output";

type Paths = { source: string; targetDir: string; target: string };

function locate(): Paths {
  const folder = path.dirname(fileURLToPath(import.meta.url));
  // An empty-string override is the same as no override: fall back
  // to /output instead of trying to write into a nameless directory.
  const rawOut = process.env.MAKEFUN_OUTPUT_DIR;
  const targetDir =
    rawOut !== undefined && rawOut.trim() !== "" ? rawOut : FALLBACK_OUT;
  return {
    source: path.join(folder, "entry.txt"),
    targetDir,
    target: path.join(targetDir, "entry.txt"),
  };
}

function die(reason: string): never {
  console.error(`fortune-one-breath: ${reason}`);
  process.exit(1);
}

function readSource(p: Paths): Buffer {
  try {
    return fs.readFileSync(p.source);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? "unknown";
    die(`no entry to write — cannot read ${p.source} (${code})`);
  }
}

function decodeStrict(bytes: Buffer): string {
  const decoded = bytes.toString("utf8");
  // A decoder quietly swaps bad bytes for U+FFFD, so round-trip the
  // text and compare: a mismatch means the file was not clean UTF-8.
  if (!Buffer.from(decoded, "utf8").equals(bytes)) {
    die("entry.txt is not valid UTF-8 text");
  }
  return decoded;
}

function stripOneEnding(s: string): string {
  if (s.endsWith("\r\n")) return s.slice(0, -2);
  if (s.endsWith("\n") || s.endsWith("\r")) return s.slice(0, -1);
  return s;
}

function checkFortune(line: string): number {
  const glyphs = Array.from(line);
  const size = glyphs.length;

  if (size < 1) die("entry is empty, it must hold 1 to 80 characters");
  if (size > LIMIT) die(`entry is ${size} characters, over the 80 limit`);
  if (line.trim() === "") die("entry holds only whitespace");

  for (const ch of line) {
    if (ch === "\n" || ch === "\r") {
      die("entry must sit on one line only");
    }
  }

  // A fortune slip holds printable text only: stray control bytes
  // (tabs, escapes, NUL and friends) have no place on the paper.
  for (const ch of line) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) {
      die("entry holds a control character");
    }
  }

  // One sentence means: it closes with a single sentence-ender, and
  // no other ender hides anywhere inside the line.
  let endersSeen = 0;
  for (const ch of glyphs) {
    if (ENDERS.has(ch)) endersSeen += 1;
  }
  const last = glyphs[glyphs.length - 1];
  if (!ENDERS.has(last) || endersSeen !== 1) {
    die("entry must be one sentence ending in . ! or ?");
  }
  return size;
}

function emit(p: Paths, bytes: Buffer, size: number): void {
  fs.mkdirSync(p.targetDir, { recursive: true });
  fs.writeFileSync(p.target, bytes);

  const back = fs.readFileSync(p.target);
  if (Buffer.compare(back, bytes) !== 0) {
    die("output check failed: entry.txt on disk differs from the source");
  }
  console.log(
    `fortune-one-breath: wrote ${bytes.length} bytes, ${size} characters -> ${p.target}`,
  );
}

function run(): void {
  const p = locate();
  const bytes = readSource(p);
  const decoded = decodeStrict(bytes);
  const line = stripOneEnding(decoded);
  const size = checkFortune(line);
  emit(p, bytes, size);
}

run();
