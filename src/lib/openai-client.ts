import "server-only";

import OpenAI from "openai";
import { readOpenAiApiKey } from "./openai-config";

let client: OpenAI | undefined;

export function getOpenAiClient(): OpenAI {
  if (client) return client;

  const apiKey = readOpenAiApiKey();
  if (!apiKey) throw new Error("OpenAI is not configured.");

  client = new OpenAI({
    apiKey,
    baseURL: "https://api.openai.com/v1",
    logLevel: "off",
    maxRetries: 0,
    fetchOptions: { redirect: "error" },
  });
  return client;
}
