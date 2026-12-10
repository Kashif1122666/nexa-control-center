import { describe, expect, it } from "vitest";

import { fileDownloadResponse } from "@/lib/files/serve";

describe("fileDownloadResponse", () => {
  it("returns the bytes as an attachment with safe headers", async () => {
    const response = fileDownloadResponse(new Uint8Array([1, 2, 3, 4]), {
      filename: 'quarterly "report"\\final.pdf',
      mimeType: "application/pdf",
    });

    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-length")).toBe("4");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename=/);
    expect(response.headers.get("content-disposition")).not.toContain('"report"');
    expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual([1, 2, 3, 4]);
  });
});
