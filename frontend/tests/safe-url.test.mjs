import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("M3 safe URL & openRepositoryFile", () => {
  it("allows only http/https external URLs and replaces raw file links", () => {
    const src = fs.readFileSync(path.join(ROOT, "src/utils/utils.js"), "utf8");
    const match = src.match(/export const isSafeHttpUrl = [\s\S]*?\n\}/);
    assert.ok(match, "isSafeHttpUrl helper must exist");
    const isSafeHttpUrl = new Function(
      `${match[0].replace("export const ", "const ")}; return isSafeHttpUrl;`
    )();

    assert.equal(isSafeHttpUrl("https://tte.polibatam.ac.id/abc"), true);
    assert.equal(isSafeHttpUrl("http://localhost:4005/repository/a.pdf"), true);
    assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
    assert.equal(isSafeHttpUrl("data:text/html,<script>alert(1)</script>"), false);
    assert.equal(isSafeHttpUrl("vbscript:msgbox(1)"), false);
    assert.equal(isSafeHttpUrl("file:///etc/passwd"), false);
    assert.equal(isSafeHttpUrl(""), false);

    for (const rel of [
      "src/pages/setup/template.vue",
      "src/components/organisms/document/document-detail-modal.vue",
      "src/pages/submission/form.vue",
    ]) {
      const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
      assert.ok(content.includes("openRepositoryFile("), `${rel} must use openRepositoryFile`);
      assert.ok(!content.includes(':href="item.filepath"'));
      assert.ok(!content.includes(':href="report?.filepath"'));
      assert.ok(!content.includes("window.open(filepath.value"));
    }
  });
});
