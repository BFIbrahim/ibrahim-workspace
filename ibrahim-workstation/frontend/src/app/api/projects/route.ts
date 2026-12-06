import { proxyProjectsRequest } from "@/lib/projects-proxy";

export function GET(request: Request) {
  return proxyProjectsRequest(request);
}

export function POST(request: Request) {
  return proxyProjectsRequest(request);
}
