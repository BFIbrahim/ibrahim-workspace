const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function proxyPerformanceRequest(request: Request, segments: string[] = []) {
  const isCollection = segments.length === 0;
  const isOptions = segments.length === 1 && segments[0] === "options";
  const isEvaluation = segments.length === 1 && idPattern.test(segments[0]);
  const isRevisions = segments.length === 2 && idPattern.test(segments[0]) && segments[1] === "revisions";
  const allowed =
    (isCollection && ["GET", "POST"].includes(request.method)) ||
    (isOptions && request.method === "GET") ||
    (isEvaluation && request.method === "PATCH") ||
    (isRevisions && request.method === "GET");
  if (!allowed) return Response.json({ message: "Not found." }, { status: 404 });

  const headers = new Headers();
  for (const name of ["cookie", "origin", "x-csrf-token", "content-type"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const path = ["performance", ...segments].join("/");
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
      { message: "Performance service is unavailable." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
