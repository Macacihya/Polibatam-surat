import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { replaceNumberPlaceholders } from "../utils/docx-editor";

describe("Document numbering placeholder replacement", () => {
  it("replaces raw and HTML-escaped SK number placeholders safely", () => {
    const code = "012/PL29/SK/XII/2026";
    assert.equal(
      replaceNumberPlaceholders("NOMOR <<NO SK>>", code),
      `NOMOR ${code}`
    );
    assert.equal(
      replaceNumberPlaceholders("<p>NOMOR &lt;&lt;NO SK&gt;&gt;</p><p>NOMOR: &lt;&lt;NO SK&gt;&gt;</p>", code, {
        escapeHtml: true,
      }),
      `<p>NOMOR ${code}</p><p>NOMOR: ${code}</p>`
    );
    assert.equal(
      replaceNumberPlaceholders("Nomor: {code} | {nomor_surat} | .../PL29/.../2026", code),
      `Nomor: ${code} | ${code} | ${code}`
    );
    assert.equal(
      replaceNumberPlaceholders("<p>NOMOR &lt;&lt;NO SK&gt;&gt;</p>", "001/<script>", {
        escapeHtml: true,
      }),
      "<p>NOMOR 001/&lt;script&gt;</p>"
    );
  });
});
