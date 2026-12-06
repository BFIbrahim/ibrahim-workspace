const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const stateActions = new Set(["deactivate", "reactivate", "archive", "restore"]);

export async function proxyDevelopersRequest(request: Request, segments: string[] = []) {
  const isCollection = segments.length === 0;
  const isDeveloperId = segments.length > 0 && idPattern.test(segments[0]);
  const isDetail = isDeveloperId && segments.length === 1;
  const isStateAction = isDeveloperId && segments.length === 2 && stateActions.has(segments[1]);
  const isHistory = isDeveloperId && segments.length === 2 && segments[1] === "assignment-history";
  const allowed =
    (isCollection && ["GET", "POST"].includes(request.method)) ||
    (isDetail && ["GET", "PATCH"].includes(request.method)) ||
    (isStateAction && request.method === "POST") ||
    (isHistory && request.method === "GET");
  if (!allowed) return Response.json({ message: "Not found." }, { status: 404 });

  const headers = new Headers();
  for (const name of ["cookie", "origin", "x-csrf-token", "content-type"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const path = ["developers", ...segments].join("/");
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
      { message: "Developer service is unavailable." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
