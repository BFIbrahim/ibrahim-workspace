import { proxyDiscordUpdatesRequest } from "@/lib/discord-updates-proxy";

export async function GET(request: Request) {
  return proxyDiscordUpdatesRequest(request);
}

export async function POST(request: Request) {
  return proxyDiscordUpdatesRequest(request);
}
