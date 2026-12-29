import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SITE_ORIGIN = "https://zeusyxa-tech.github.io";
const SITE_PREFIX = "/geo-viet/";
const errors = [];
const warnings = [];
const htmlFiles = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if ([".git", "node_modules", "_site"].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".html")) htmlFiles.push(full);
  }
}
function rel(file) { return path.relative(ROOT, file).split(path.sep).join("/"); }
function fail(file, message) { errors.push({ file: rel(file), message }); }
function resolveLocal(file, rawUrl) {
  let url;
  try { url = new URL(rawUrl, SITE_ORIGIN + SITE_PREFIX + rel(file)); }
  catch { return null; }
  if (url.origin !== SITE_ORIGIN || !url.pathname.startsWith(SITE_PREFIX)) return null;
  let target = decodeURIComponent(url.pathname.slice(SITE_PREFIX.length));
  if (!target || target.endsWith("/")) target += "index.html";
  if (!path.extname(target)) target += ".html";
  return path.join(ROOT, target);
}

walk(ROOT);
if (!htmlFiles.length) {
  console.error("No HTML files found.");
  process.exit(1);
}

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, "utf8");
  const name = rel(file);

  if (name !== "404.html") {
    const ga4ConfigCount = [...html.matchAll(/gtag\(\s*["']config["']\s*,\s*["']G-KJ9N4F729R["']\s*\)/g)].length;
    const ga4LoaderCount = [...html.matchAll(/<script\b[^>]*src=["']https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-KJ9N4F729R["'][^>]*>/gi)].length;
    if (ga4ConfigCount !== 1) fail(file, "Expected exactly one GA4 config for G-KJ9N4F729R; found " + ga4ConfigCount + ".");
    if (ga4LoaderCount !== 1) fail(file, "Expected exactly one GA4 loader for G-KJ9N4F729R; found " + ga4LoaderCount + ".");
  }

  const jsonLd = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (let i = 0; i < jsonLd.length; i++) {
    try { JSON.parse(jsonLd[i][1]); }
    catch (error) { fail(file, "JSON-LD block " + (i + 1) + " is invalid: " + error.message); }
  }

  if (!/<html\b[^>]*\blang=["'][^"']+["']/i.test(html)) warnings.push({ file: name, message: "Missing html lang attribute." });
  if (!/<link\b[^>]*\brel=["']canonical["'][^>]*>/i.test(html)) warnings.push({ file: name, message: "Missing canonical link." });
  if (!/<title>[\s\S]*?<\/title>/i.test(html)) warnings.push({ file: name, message: "Missing title element." });

  const refs = [
    ...html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>/gi),
    ...html.matchAll(/<(?:img|script|source)\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi),
    ...html.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/gi)
  ];
  for (const match of refs) {
    const raw = match[1].trim();
    if (!raw || /^(?:mailto:|tel:|javascript:|data:|blob:)/i.test(raw)) continue;
    const target = resolveLocal(file, raw);
    if (target && !fs.existsSync(target)) fail(file, "Broken internal resource: " + raw + " -> " + path.relative(ROOT, target));
  }
}

const mustExist = ["favicon.svg", "logo.svg", "og-image.png", "sitemap.xml", "robots.txt", "llms.txt"];
for (const item of mustExist) if (!fs.existsSync(path.join(ROOT, item))) errors.push({ file: item, message: "Required site asset/file is missing." });

const report = {
  htmlFiles: htmlFiles.length,
  jsonLdBlocks: htmlFiles.reduce((n, file) => n + [...fs.readFileSync(file, "utf8").matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>/gi)].length, 0),
  errors: errors.length,
  warnings: warnings.length,
  errorDetails: errors,
  warningDetails: warnings
};
console.log(JSON.stringify(report, null, 2));
if (errors.length) process.exit(1);  if (name === "index.html") {
    const quickAnswerStart = html.indexOf("<h2>Quick answer</h2>");
    if (quickAnswerStart >= 0) {
      const quickAnswerEnd = html.indexOf("</aside>", quickAnswerStart);
      const quickAnswerHtml = html.slice(quickAnswerStart, quickAnswerEnd < 0 ? undefined : quickAnswerEnd);
      if (quickAnswerHtml.includes("<p") && !quickAnswerHtml.includes("</p>")) {
        fail(file, "Quick answer paragraph is missing its closing </p> tag.");
      }
    }
  }

  if (name !== "404.html") {
    const ga4ConfigCount = [...html.matchAll(/gtag\(\s*["']config["']\s*,\s*["']G-KJ9N4F729R["']\s*\)/g)].length;
    const ga4LoaderCount = [...html.matchAll(/<script\b[^>]*src=["']https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-KJ9N4F729R["'][^>]*>/gi)].length;
    if (ga4ConfigCount !== 1) fail(file, "Expected exactly one GA4 config for G-KJ9N4F729R; found " + ga4ConfigCount + ".");
    if (ga4LoaderCount !== 1) fail(file, "Expected exactly one GA4 loader for G-KJ9N4F729R; found " + ga4LoaderCount + ".");
  }

  const jsonLd = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (let i = 0; i < jsonLd.length; i++) {
    try { JSON.parse(jsonLd[i][1]); }
    catch (error) { fail(file, "JSON-LD block " + (i + 1) + " is invalid: " + error.message); }
  }

  if (!/<html\b[^>]*\blang=["'][^"']+["']/i.test(html)) warnings.push({ file: name, message: "Missing html lang attribute." });
  if (!/<link\b[^>]*\brel=["']canonical["'][^>]*>/i.test(html)) warnings.push({ file: name, message: "Missing canonical link." });
  if (!/<title>[\s\S]*?<\/title>/i.test(html)) warnings.push({ file: name, message: "Missing title element." });

  const refs = [
    ...html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>/gi),
    ...html.matchAll(/<(?:img|script|source)\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi),
    ...html.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/gi)
  ];
  for (const match of refs) {
    const raw = match[1].trim();
    if (!raw || /^(?:mailto:|tel:|javascript:|data:|blob:)/i.test(raw)) continue;
    const target = resolveLocal(file, raw);
    if (target && !fs.existsSync(target)) fail(file, "Broken internal resource: " + raw + " -> " + path.relative(ROOT, target));
  }
}

const mustExist = ["favicon.svg", "logo.svg", "og-image.png", "sitemap.xml", "robots.txt", "llms.txt"];
for (const item of mustExist) if (!fs.existsSync(path.join(ROOT, item))) errors.push({ file: item, message: "Required site asset/file is missing." });

const report = {
  htmlFiles: htmlFiles.length,
  jsonLdBlocks: htmlFiles.reduce((n, file) => n + [...fs.readFileSync(file, "utf8").matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>/gi)].length, 0),
  errors: errors.length,
  warnings: warnings.length,
  errorDetails: errors,
  warningDetails: warnings
};
console.log(JSON.stringify(report, null, 2));
if (errors.length) process.exit(1);
