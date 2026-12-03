// JavaScript string length counts UTF-16 code units, not bytes.
export const MAX_MERMAID_INPUT_LENGTH = 100_000;

export const validateMermaidInput = (definition: string): void => {
  if (definition.length > MAX_MERMAID_INPUT_LENGTH) {
    throw new Error(
      `Mermaid definition exceeds the maximum length of ${MAX_MERMAID_INPUT_LENGTH} characters.`,
    );
  }
};
