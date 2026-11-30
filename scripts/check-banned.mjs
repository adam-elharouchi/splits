#!/usr/bin/env node
/**
 * Enforces the CLAUDE.md design rules that eslint/prettier can't see.
 * Fails (exit 1) on any violation. Run via `npm run lint`.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "src");

const BANNED_FONTS = /\b(Inter|Roboto|Arial|Helvetica|Poppins|system-ui|-apple-system|Segoe UI)\b/;
const PROJECT_FONTS = /(Schibsted Grotesk|IBM Plex Mono|Anton|Source Serif)/;
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const PX = /\b\d+(\.\d+)?px\b/;
const GRADIENT = /\b(linear|radial|conic|repeating-linear|repeating-radial)-gradient\(/;
const SLATE_BG = /#(f9fafb|f8fafc)\b/i;
// Emoji (©, ®, ™ are typographic, not emoji)
const EMOJI = /(?![©®™])\p{Extended_Pictographic}/u;
const BANNED_COPY = /\b(Unlock|Seamless|Effortless|Magic|Your journey)\b/i;

const violations = [];
const report = (file, line, rule, text) =>
  violations.push(`${relative(ROOT, file)}:${line}  ${rule}  →  ${text.trim()}`);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** Split a CSS value on top-level commas / whitespace, keeping parentheses intact. */
function splitTop(value, sepChar) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of value) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    const isSep = sepChar === "," ? ch === "," : /\s/.test(ch);
    if (isSep && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const isLength = (tok) => /^(-?\d|calc\(|var\(--s-)/.test(tok) && !/^var\(--(?!s-)/.test(tok);

function shadowHasBlur(value) {
  if (/^\s*none\s*$/.test(value)) return false;
  return splitTop(value, ",").some((shadow) => {
    const lengths = splitTop(shadow, " ").filter((t) => t !== "inset" && isLength(t));
    const blur = lengths[2];
    return blur !== undefined && !/^0(px)?$/.test(blur);
  });
}

function checkCss(file, text) {
  const isTokens = file.endsWith(`${sep}tokens.css`);
  text.split("\n").forEach((line, i) => {
    const n = i + 1;
    const code = line.replace(/\/\*.*?\*\//g, "");
    if (BANNED_FONTS.test(code)) report(file, n, "banned typeface", line);
    if (GRADIENT.test(code)) report(file, n, "gradient in shell", line);
    if (SLATE_BG.test(code)) report(file, n, "gray-50/slate background", line);
    if (/backdrop-filter|filter:\s*blur/.test(code)) report(file, n, "blur / glass", line);
    if (/@keyframes|animation\s*:/.test(code)) report(file, n, "animation (review by hand)", line);
    const radius = code.match(/border(-[a-z-]+)?-radius\s*:\s*([^;]+)/);
    if (radius && !/^(0|var\(--radius\))\s*$/.test(radius[2].trim()))
      report(file, n, "border-radius above 0", line);
    const shadow = code.match(/box-shadow\s*:\s*([^;]+)/);
    if (shadow && shadowHasBlur(shadow[1])) report(file, n, "blurred box-shadow", line);
    if (!isTokens) {
      if (HEX.test(code)) report(file, n, "raw hex outside tokens.css", line);
      if (PROJECT_FONTS.test(code)) report(file, n, "raw font name outside tokens.css", line);
    }
  });
}

function checkTsx(file, text) {
  const isShell = file.includes(`${sep}components${sep}`) || file.endsWith(`${sep}App.tsx`);
  text.split("\n").forEach((line, i) => {
    const n = i + 1;
    if (EMOJI.test(line)) report(file, n, "emoji", line);
    if (BANNED_FONTS.test(line)) report(file, n, "banned typeface", line);
    if (BANNED_COPY.test(line)) report(file, n, "banned copy", line);
    if (/[A-Za-z.]![\s"'`<]/.test(line)) report(file, n, "exclamation mark in copy", line);
    if (isShell) {
      if (HEX.test(line)) report(file, n, "raw hex in component", line);
      if (PX.test(line)) report(file, n, "raw px in component", line);
      if (PROJECT_FONTS.test(line)) report(file, n, "raw font name in component", line);
    }
  });
}

for (const file of walk(SRC)) {
  const text = readFileSync(file, "utf8");
  if (file.endsWith(".css")) checkCss(file, text);
  else if (/\.(tsx?|jsx?)$/.test(file)) checkTsx(file, text);
}

if (violations.length) {
  console.error(`check-banned: ${violations.length} violation(s)\n`);
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}
console.log("check-banned: clean");
