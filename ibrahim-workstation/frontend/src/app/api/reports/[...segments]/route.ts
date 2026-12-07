import { proxyReportsRequest } from "@/lib/reports-proxy";

type RouteContext = { params: Promise<{ segments: string[] }> };

async function handle(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyReportsRequest(request, segments);
}

export const GET = handle;
