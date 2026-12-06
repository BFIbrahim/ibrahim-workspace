import { proxyProjectsRequest } from "@/lib/projects-proxy";

type RouteContext = { params: Promise<{ id: string; developerId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { id, developerId } = await context.params;
  return proxyProjectsRequest(request, [id, "assignments", developerId, "unassign"]);
}
