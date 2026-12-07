import { proxyPerformanceRequest } from "@/lib/performance-proxy";

export function GET(request: Request) {
  return proxyPerformanceRequest(request);
}

export function POST(request: Request) {
  return proxyPerformanceRequest(request);
}
