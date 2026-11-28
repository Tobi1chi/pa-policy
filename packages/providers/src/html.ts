import TurndownService from "turndown";
import { gfm } from "@joplin/turndown-plugin-gfm";
import type { IngestOptions } from "@pa-policy/core";

// Match the DSH web tool's Markdown settings and use Turndown's Node-side Domino DOM.
const turndown = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-" });
turndown.use(gfm);
turndown.addRule("tableCellWithoutSpanExpansion", {
  filter: ["th", "td"],
  replacement(content, node) {
    const cell = node as unknown as HTMLTableCellElement;
    const first = (cell.parentElement as HTMLTableRowElement | null)?.cells[0] === cell;
    return `${first ? "| " : " "}${content.trim().replace(/\r?\n/g, "<br>").replace(/\|+/g, "\\|").padEnd(3, " ")} |`;
  },
});
turndown.addRule("tableRowWithoutSpanExpansion", {
  filter: "tr",
  replacement(content, node) {
    const row = node as unknown as HTMLTableRowElement;
    const section = row.parentElement;
    const heading = (section?.nodeName === "THEAD" || (section?.parentElement as HTMLTableElement | null)?.rows?.[0] === row)
      && Array.from(row.cells).every((cell) => cell.nodeName === "TH");
    const border = heading ? Array.from(row.cells, (cell) => {
      const alignment = (cell.getAttribute("align") || cell.style.textAlign || "").toLowerCase();
      if (alignment === "left") return ":--";
      if (alignment === "center") return ":-:";
      if (alignment === "right") return "--:";
      return "---";
    }) : [];
    return `\n${content}${border.length ? `\n|${border.join("|")}|` : ""}`;
  },
});

const omitted = {
  text: "[HTML content omitted: unable to convert safely.]",
  findings: [{ kind: "html-conversion-omitted", count: 1 }],
};

export const renderHtml: NonNullable<IngestOptions["renderHtml"]> = ({ html, maxDepth }) => {
  if (maxDepth > 512 || html.length > 200_000) return omitted;
  try {
    return { text: turndown.turndown(html) };
  } catch {
    return omitted;
  }
};
