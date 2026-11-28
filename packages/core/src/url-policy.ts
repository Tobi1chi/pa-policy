import { isIP } from "node:net";
import type { Policy } from "./config.ts";

export type UrlDecision =
  | { kind: "allow"; url: string }
  | { kind: "ask"; url: string; reason: "unknown-url" | "unknown-url-with-params" }
  | { kind: "block"; reason: "invalid-url" | "private-network" };

/** WHATWG URL parsing canonicalizes hex, octal, shortened and integer IPv4. */
export function parseHttpUrl(input: string): URL | undefined {
  const url = URL.parse(input);
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) return;
  return url;
}

function privateV4(a: number, b: number, c: number): boolean {
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && (b === 168 || (b === 0 && c === 0)))
    || (a === 198 && (b === 18 || b === 19));
}

function privateV6(ip: string): boolean {
  const [left, right] = ip.split("::");
  const prefix = left ? left.split(":") : [];
  const suffix = right ? right.split(":") : [];
  const expanded = right === undefined ? prefix : [...prefix, ...Array(8 - prefix.length - suffix.length).fill("0"), ...suffix];
  const words = expanded.map((word) => Number.parseInt(word, 16));
  const [a, b, , , , f, g, h] = words;
  if (words.slice(0, 5).every((word) => word === 0) && (f === 0 || f === 0xffff)) {
    return privateV4(g >> 8, g & 255, h >> 8);
  }
  // Reject scoped addresses and transition prefixes that can encode internal IPv4.
  return (a & 0xe000) !== 0x2000 || a === 0x2002 || (a === 0x2001 && b === 0);
}

export function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  const ipVersion = isIP(host);
  if (ipVersion === 4) {
    const [a, b, c] = host.split(".").map(Number);
    return privateV4(a, b, c);
  }
  if (ipVersion === 6) {
    // URL serializes an IPv4 tail as hexadecimal words.
    const normalized = new URL(`http://[${host}]/`).hostname.slice(1, -1);
    return privateV6(normalized);
  }
  return !host.includes(".") || /(?:^|\.)(?:localhost|local|internal|localdomain|home\.arpa)$/.test(host)
    || host === "metadata.google.com";
}

export function provenanceKey(url: URL): string {
  return url.href;
}

export function checkUrl(input: string, policy: Readonly<Policy>, knownUrls: ReadonlySet<string> = new Set()): UrlDecision {
  const url = parseHttpUrl(input);
  if (!url) return { kind: "block", reason: "invalid-url" };
  if (policy.blockPrivateNetwork && isPrivateHostname(url.hostname)) return { kind: "block", reason: "private-network" };
  const allowed = { kind: "allow", url: url.href } as const;
  if (policy.urlProvenance === "off") return allowed;

  const host = url.hostname.replace(/\.+$/, "");
  const trusted = policy.trustedDomains.some((entry) => {
    const domain = entry.trim().toLowerCase().replace(/^\.+|\.+$/g, "");
    return domain !== "" && (host === domain || host.endsWith(`.${domain}`));
  });
  if (trusted || knownUrls.has(provenanceKey(url))) return allowed;
  if (policy.urlProvenance === "ask-unknown") return { kind: "ask", url: url.href, reason: "unknown-url" };
  if (url.search.slice(1).length + url.hash.slice(1).length > policy.urlParamThreshold) {
    return { kind: "ask", url: url.href, reason: "unknown-url-with-params" };
  }
  return allowed;
}
