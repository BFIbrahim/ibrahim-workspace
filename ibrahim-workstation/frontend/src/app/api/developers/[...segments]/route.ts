import { proxyDevelopersRequest } from "@/lib/developers-proxy";

type RouteContext = { params: Promise<{ segments: string[] }> };

async function proxy(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyDevelopersRequest(request, segments);
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
