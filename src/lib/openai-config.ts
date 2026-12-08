import "server-only";

export function readOpenAiApiKey(): string | undefined {
  return process.env.OPENAI_API_KEY?.trim() || undefined;
}

export function isOpenAiConfigured(): boolean {
  return readOpenAiApiKey() !== undefined;
}
