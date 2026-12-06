import { proxyDailyWorkRequest } from "@/lib/daily-work-proxy";

type RouteContext = { params: Promise<{ segments: string[] }> };

export async function POST(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyDailyWorkRequest(request, segments);
}

export async function PATCH(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyDailyWorkRequest(request, segments);
}
