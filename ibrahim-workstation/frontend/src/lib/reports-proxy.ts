const allowedEndpoints = new Set([
  "options",
  "monthly-summary",
  "my-work",
  "developer-performance",
  "project",
]);

export async function proxyReportsRequest(request: Request, segments: string[] = []) {
  if (request.method !== "GET" || segments.length !== 1 || !allowedEndpoints.has(segments[0])) {
    return Response.json({ message: "Not found." }, { status: 404 });
  }

  const headers = new Headers();
  const cookie = request.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  const endpoint = segments[0];
  const query = new URL(request.url).search;
  try {
    const baseUrl = (process.env.API_BASE_URL ?? "http://localhost:4000/api").replace(/\/$/, "");
    const response = await fetch(`${baseUrl}/reports/${endpoint}${query}`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      redirect: "manual",
    });
    const responseHeaders = new Headers();
    const contentType = response.headers.get("content-type");
    const cacheControl = response.headers.get("cache-control");
    if (contentType) responseHeaders.set("content-type", contentType);
    if (cacheControl) responseHeaders.set("cache-control", cacheControl);
    return new Response(response.status === 204 ? null : await response.arrayBuffer(), {
      status: response.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      { message: "The reports service is unavailable." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
