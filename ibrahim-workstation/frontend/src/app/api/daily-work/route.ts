import { proxyDailyWorkRequest } from "@/lib/daily-work-proxy";

export function GET(request: Request) {
  return proxyDailyWorkRequest(request);
}
