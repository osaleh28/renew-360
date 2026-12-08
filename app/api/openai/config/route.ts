import { isOpenAiConfigured } from "@/src/lib/openai-config";

const headers = { "Cache-Control": "no-store" };

export function GET() {
  if (process.env.NODE_ENV !== "development") {
    return new Response(null, { status: 404, headers });
  }

  const status = isOpenAiConfigured() ? "configured" : "not configured";
  return Response.json({ status }, { headers });
}
