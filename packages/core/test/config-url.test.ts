import assert from "node:assert/strict";
import test from "node:test";
import { checkUrl, parseHttpUrl, provenanceKey, resolvePolicy, sources } from "../src/index.ts";

test("preset defaults and explicit overrides are resolved in the core", () => {
  assert.deepEqual(resolvePolicy(), {
    level: "relaxed", sources, sanitizeHidden: true, wrapUntrusted: true, detector: "rules", onFlag: "mark",
    combine: "reviewer-decides", llmReview: "all", llmReviewSources: [], llmThreshold: 0.5,
    quarantineScore: 0.8, blockPrivateNetwork: true, urlProvenance: "off", urlParamThreshold: 64, taint: "off",
    trustedDomains: [], audit: true,
  });
  assert.deepEqual(
    ["off", "standard", "strict"].map((level) => {
      const p = resolvePolicy({ level: level as "off" | "standard" | "strict" });
      return [p.detector, p.onFlag, p.urlProvenance, p.taint, p.audit];
    }),
    [
      ["none", "mark", "off", "off", true],
      ["rules+model", "redact", "ask-on-params", "warn", true],
      ["rules+model+llm", "quarantine", "ask-unknown", "ask-bash-network", true],
    ],
  );
  const custom = resolvePolicy({ level: "off", detector: "rules", sources: ["im-inbound"], wrapUntrusted: true });
  assert.equal(custom.detector, "rules");
  assert.equal(custom.wrapUntrusted, true);
  assert.deepEqual(custom.sources, ["im-inbound"]);
  assert.equal(resolvePolicy({ audit: false as unknown as true }).audit, true);
  assert.throws(() => resolvePolicy({ quarantineScore: 1.1 }), RangeError);
});

test("the pure URL policy blocks internal literals and special hostnames", () => {
  const relaxed = resolvePolicy();
  for (const host of [
    "localhost", "sub.localhost.", "localhost.localdomain", "router", "metadata.google.internal",
    "metadata.google.com", "10.2.3.4", "0.0.0.0", "127.1", "172.31.0.1", "192.168.2.4",
    "169.254.169.254", "100.100.100.200", "2130706433", "0x7f000001", "0177.0.0.1",
    "[::]", "[::1]", "[fe80::5]", "[fd00:ec2::254]", "[::ffff:127.0.0.1]", "[::ffff:a9fe:a9fe]",
    "[2002:7f00:1::1]",
  ]) {
    assert.deepEqual(checkUrl("https://" + host + "/about", relaxed), { kind: "block", reason: "private-network" }, host);
  }
  assert.equal(checkUrl("https://127.0.0.1", resolvePolicy({ level: "off" })).kind, "allow");
  for (const host of ["example.org", "8.8.8.8", "[2001:4860:4860::8888]", "[::ffff:8.8.8.8]"]) {
    assert.equal(checkUrl("https://" + host, relaxed).kind, "allow");
  }
});

test("URL provenance binds the HTTP resource and honors a domain boundary", () => {
  const strict = resolvePolicy({ level: "strict", trustedDomains: ["Library.Example."] });
  const known = new Set([provenanceKey(parseHttpUrl("https://user.example/about?lang=en#top")!)]);
  assert.equal(checkUrl("https://user.example/about?lang=en#top", strict, known).kind, "allow");
  assert.equal(checkUrl("https://user.example/about?lang=en#hours", strict, known).kind, "ask");
  assert.equal(checkUrl("https://user.example/about?lang=es", strict, known).kind, "ask");
  assert.equal(checkUrl("https://www.library.example/page", strict).kind, "allow");
  assert.equal(checkUrl("https://badlibrary.example/page", strict).kind, "ask");
  assert.equal(checkUrl("https://library.example.attacker.example", strict).kind, "ask");
  assert.deepEqual(checkUrl("file:///tmp/readme", strict), { kind: "block", reason: "invalid-url" });
  assert.deepEqual(checkUrl("https://demo:placeholder@library.example", strict), { kind: "block", reason: "invalid-url" });

  const standard = resolvePolicy({ level: "standard", urlParamThreshold: 8 });
  assert.equal(checkUrl("https://demo.example/?k=123456", standard).kind, "allow");
  assert.equal(checkUrl("https://demo.example/?k=123456#x", standard).kind, "ask");
  assert.equal(checkUrl("https://demo.example/?k=123456#x", resolvePolicy()).kind, "allow");
});
