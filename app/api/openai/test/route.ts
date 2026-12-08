import OpenAI from "openai";
import { isLocalDevelopment } from "@/src/lib/local-development-request";
import { getOpenAiClient } from "@/src/lib/openai-client";
import { isOpenAiConfigured } from "@/src/lib/openai-config";

const headers = { "Cache-Control": "no-store" };
const expectedReply = "RENEW 360 API connection successful";

function failure(error: string, status: number): Response {
  return Response.json({ success: false, error }, { status, headers });
}

function openAiFailure(error: unknown): Response {
  if (error instanceof OpenAI.APIConnectionError) return failure("network_error", 503);

  if (error instanceof OpenAI.APIError) {
    if (error.status === 401) return failure("invalid_api_key", 502);
    if (error.code === "model_not_found" || error.status === 403 || error.status === 404) {
      return failure("model_unavailable", 502);
    }
    if (error.code === "insufficient_quota" || error.type === "insufficient_quota" || error.status === 402) {
      return failure("insufficient_quota", 502);
    }
    if (error.status === 429) return failure("rate_limited", 429);
  }

  return failure("request_failed", 502);
}

export function GET(request: Request): Response {
  if (!isLocalDevelopment(request)) return new Response(null, { status: 404, headers });
  return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
}

export async function POST(request: Request): Promise<Response> {
  if (!isLocalDevelopment(request)) return new Response(null, { status: 404, headers });
  if (!isOpenAiConfigured()) return failure("not_configured", 503);

  try {
    const response = await getOpenAiClient().responses.create({
      model: process.env.OPENAI_TEST_MODEL?.trim() || "gpt-5.6-luna",
      input: `Reply with exactly: ${expectedReply}`,
      max_output_tokens: 24,
      reasoning: { effort: "none" },
      store: false,
    }, { timeout: 15_000 });

    if (response.status !== "completed" || response.output_text !== expectedReply) {
      return failure("unexpected_response", 502);
    }
    return Response.json({ success: true }, { headers });
  } catch (error) {
    return openAiFailure(error);
  }
}
