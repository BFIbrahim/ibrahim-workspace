import { proxyDevelopersRequest } from "@/lib/developers-proxy";

export function GET(request: Request) {
  return proxyDevelopersRequest(request);
}

export function POST(request: Request) {
  return proxyDevelopersRequest(request);
}
