const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function proxyProjectsRequest(request: Request, segments: string[] = []) {
  const isId = segments.length >= 1 && idPattern.test(segments[0]);
  const isCollection = segments.length === 0;
  const isArchiveAction = isId && segments.length === 2 && (segments[1] === "archive" || segments[1] === "restore");
  const isDetail = isId && segments.length === 1;
  const isAssignmentCollection = isId && segments.length === 2 && segments[1] === "assignments";
  const isUnassignAction = isId && segments.length === 4 &&
    segments[1] === "assignments" &&
    idPattern.test(segments[2]) &&
    segments[3] === "unassign";
  const allowed =
    (isCollection && ["GET", "POST"].includes(request.method)) ||
    (isDetail && ["GET", "PATCH"].includes(request.method)) ||
    (isArchiveAction && request.method === "POST") ||
    (isAssignmentCollection && ["GET", "POST"].includes(request.method)) ||
    (isUnassignAction && request.method === "POST");
  if (!allowed) return Response.json({ message: "Not found." }, { status: 404 });

  const headers = new Headers();
  for (const name of ["cookie", "origin", "x-csrf-token", "content-type"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const path = ["projects", ...segments].join("/");
  const query = new URL(request.url).search;
  try {
    const baseUrl = (process.env.API_BASE_URL ?? "http://localhost:4000/api").replace(/\/$/, "");
    const response = await fetch(`${baseUrl}/${path}${query}`, {
      method: request.method,
      headers,
      body: ["POST", "PATCH"].includes(request.method) ? await request.text() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      redirect: "manual",
    });
    const responseHeaders = new Headers();
    const contentType = response.headers.get("content-type");
    const cacheControl = response.headers.get("cache-control");
    if (contentType) responseHeaders.set("content-type", contentType);
    if (cacheControl) responseHeaders.set("cache-control", cacheControl);
    for (const cookie of response.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie);
    return new Response(response.status === 204 ? null : await response.arrayBuffer(), {
      status: response.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      { message: "Project service is unavailable." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
