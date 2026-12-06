import { proxyProjectsRequest } from "@/lib/projects-proxy";

type RouteContext = { params: Promise<{ id: string }> };

async function proxy(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyProjectsRequest(request, [id, "assignments"]);
}

export const GET = proxy;
export const POST = proxy;
