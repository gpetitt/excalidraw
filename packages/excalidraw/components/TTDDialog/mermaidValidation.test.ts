import { describe, expect, it } from "vitest";

import { validateMermaidInput } from "./mermaidValidation";

describe("validateMermaidInput", () => {
  it.each(["", "graph TD\nA --> B", "a".repeat(100_000)])(
    "accepts input up to and including 100,000 characters",
    (definition) => {
      expect(() => validateMermaidInput(definition)).not.toThrow();
    },
  );

  it.each([100_001, 200_000])("rejects %i characters", (length) => {
    expect(() => validateMermaidInput("a".repeat(length))).toThrow(
      "Mermaid definition exceeds the maximum length of 100000 characters.",
    );
  });
});
