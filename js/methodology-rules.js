// Parses policies.html for both the main page assistant and the cross-origin action bridge.
// Uses runtime/trusted-types.js so parsing succeeds under require-trusted-types-for 'script'.

import { trustedHtml } from "../runtime/trusted-types.js";

export class MethodologyRules {
  static URL = new URL("../policies.html", import.meta.url).href;

  static async read() {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading methodology rules requires a browser DOMParser.");
    }
    const resp = await fetch(MethodologyRules.URL);
    if (!resp.ok) {
      throw new Error(`policies.html answered HTTP ${resp.status}.`);
    }
    const doc = new DOMParser().parseFromString(
      trustedHtml(await resp.text()),
      "text/html"
    );
    const base = doc.createElement("base");
    base.href = MethodologyRules.URL;
    doc.head.prepend(base);

    const sections = [];
    const articles = doc.getElementsByTagName("section");
    for (const sec of articles) {
      const h2 = sec.getElementsByTagName("h2")[0];
      if (!h2) continue;
      const paragraphs = Array.from(sec.getElementsByTagName("p")).map((p) =>
        p.textContent.trim()
      );
      const items = Array.from(sec.getElementsByTagName("li")).map((li) =>
        li.textContent.trim()
      );
      const links = Array.from(sec.getElementsByTagName("a")).map((a) => ({
        label: a.textContent.trim(),
        href: a.href,
      }));
      sections.push({
        id: sec.id || "",
        heading: h2.textContent.trim(),
        paragraphs,
        items,
        links,
      });
    }
    return {
      title: doc.title || "VerdictSLA Methodology & Privacy Boundaries",
      sections,
    };
  }
}
