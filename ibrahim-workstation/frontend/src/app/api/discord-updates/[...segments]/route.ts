import { proxyDiscordUpdatesRequest } from "@/lib/discord-updates-proxy";

type RouteContext = { params: Promise<{ segments: string[] }> };

async function handle(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyDiscordUpdatesRequest(request, segments);
}

export const GET = handle;
export const POST = handle;
