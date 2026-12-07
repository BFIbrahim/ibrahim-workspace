import { proxySettingsRequest } from "@/lib/settings-proxy";

type RouteContext = { params: Promise<{ segments: string[] }> };

async function handle(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxySettingsRequest(request, segments);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
