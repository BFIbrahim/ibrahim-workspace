import { proxyProjectsRequest } from "@/lib/projects-proxy";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyProjectsRequest(request, [id, "restore"]);
}
