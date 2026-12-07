import { proxyPerformanceRequest } from "@/lib/performance-proxy";

type RouteContext = { params: Promise<{ segments: string[] }> };

export async function GET(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyPerformanceRequest(request, segments);
}

export async function PATCH(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyPerformanceRequest(request, segments);
}
