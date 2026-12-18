// Bulk IBAN validator, byte-level: ~100k lines per test, so no per-line
// string work at all. One pass over the input Buffer compacts each line
// (spaces dropped, a-z upper-cased) into a reused 40-byte scratch; only the
// length is tracked past 34 chars, since longer is INVALID regardless and
// only the first two letters are still needed for the answer's CC.
// Answers are written as bytes into one pre-sized output Buffer.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const name = readdirSync("/input").find((f) => f.endsWith(".in"));
const buf = readFileSync("/input/" + name);

// Upper bound: "XX INVALID\n" is 11 bytes per line.
let lineCount = 0;
for (let i = 0; i < buf.length; i++) if (buf[i] === 10) lineCount++;
if (buf.length && buf[buf.length - 1] !== 10) lineCount++;
const out = Buffer.alloc(lineCount * 11);
let o = 0;

const s = new Uint8Array(40); // compacted line, first 40 chars
let len = 0;                  // full compacted length

function emit() {
  const a = s[0], b = s[1];
  const ccOk = len >= 2 && a >= 65 && a <= 90 && b >= 65 && b <= 90;
  let valid = false;
  if (ccOk && len >= 15 && len <= 34 &&
      s[2] >= 48 && s[2] <= 57 && s[3] >= 48 && s[3] <= 57) {
    valid = true;
    let rem = 0;
    // Rearranged order: chars 4..end, then the first four. Letters count
    // as two digits (A=10..Z=35), folded into the running mod-97.
    for (let k = 0; k < len; k++) {
      const c = s[k < len - 4 ? k + 4 : k - (len - 4)];
      if (c >= 48 && c <= 57) rem = (rem * 10 + c - 48) % 97;
      else if (c >= 65 && c <= 90) rem = (rem * 100 + c - 55) % 97;
      else { valid = false; break; }
    }
    if (rem !== 1) valid = false;
  }
  out[o++] = ccOk ? a : 88;       // 'X'
  out[o++] = ccOk ? b : 88;
  out[o++] = 32;
  const word = valid ? "VALID\n" : "INVALID\n";
  for (let i = 0; i < word.length; i++) out[o++] = word.charCodeAt(i);
  len = 0;
}

for (let i = 0; i < buf.length; i++) {
  const c = buf[i];
  if (c === 10) { emit(); continue; }        // LF ends the line
  if (c === 32) continue;                    // spaces are stripped
  const u = c >= 97 && c <= 122 ? c - 32 : c; // upper-case a-z only
  if (len < 40) s[len] = u;
  len++;
}
if (buf.length && buf[buf.length - 1] !== 10) emit(); // final line, no LF

mkdirSync("/output", { recursive: true });
writeFileSync("/output/" + name.slice(0, -3) + ".out", out.subarray(0, o));
