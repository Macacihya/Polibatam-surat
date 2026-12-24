import { createRequire } from "node:module";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const pkg = require("../node_modules/xlsx/package.json");
const XLSX = require("../node_modules/xlsx");

describe("M4 xlsx official SheetJS upgrade", () => {
  it("uses xlsx >= 0.20.2 and parses worksheet rows cleanly", () => {
    const [major, minor, patch] = pkg.version.split(".").map(Number);
    assert.ok(
      major > 0 || minor > 20 || (minor === 20 && patch >= 2),
      `Expected xlsx >= 0.20.2, got ${pkg.version}`
    );

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([{ Regulation: "UU No. 12 Tahun 2012" }]);
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    const parsed = XLSX.read(buf, { type: "buffer" });
    const rows = XLSX.utils.sheet_to_json(parsed.Sheets[parsed.SheetNames[0]]);
    assert.deepEqual(rows, [{ Regulation: "UU No. 12 Tahun 2012" }]);
  });
});
