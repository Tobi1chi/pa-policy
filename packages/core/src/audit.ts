import { createHash, randomUUID } from "node:crypto";
import { appendFile, mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Level } from "./config.ts";
import type { AuditVerdict, Finding, IngestMeta } from "./types.ts";

export function contentHash(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

type AuditMeta = Pick<IngestMeta, "sessionId" | "source" | "url">;

function auditUrl(input: string | undefined): string | null {
  const url = input === undefined ? null : URL.parse(input);
  if (!url?.host) return null;
  url.username = "";
  url.password = "";
  url.search = "";
  url.hash = "";
  return url.href;
}

export class AuditLog {
  readonly directory: string;

  constructor(directory: string) {
    this.directory = directory;
  }

  async append(
    meta: AuditMeta, level: Level, verdict: AuditVerdict, findings: readonly Finding[], sha256: string, raw?: string,
  ): Promise<void> {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    if (verdict === "quarantined" && raw !== undefined) {
      const directory = join(this.directory, "quarantine");
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const temp = join(directory, `.${randomUUID()}.tmp`);
      await writeFile(temp, raw, { flag: "wx", mode: 0o600 });
      await rename(temp, join(directory, `${sha256}.txt`));
    }

    const summaries = new Map<string, { kind: string; count: number; score?: number; advisory?: true }>();
    for (const { kind, count, score, advisory } of findings) {
      const key = advisory ? kind + ":advisory" : kind;
      const earlier = summaries.get(key);
      const maxScore = Math.max(earlier?.score ?? 0, score ?? 0);
      summaries.set(key, {
        kind, count: (earlier?.count ?? 0) + count,
        ...(score !== undefined || earlier?.score !== undefined ? { score: maxScore } : {}),
        ...(advisory ? { advisory } : {}),
      });
    }
    const entry = {
      time: new Date().toISOString(), sessionId: meta.sessionId ?? null, source: meta.source,
      url: auditUrl(meta.url), sha256, level, verdict, findings: [...summaries.values()],
    };
    await appendFile(join(this.directory, "audit.jsonl"), JSON.stringify(entry) + "\n", { mode: 0o600 });
  }
}
