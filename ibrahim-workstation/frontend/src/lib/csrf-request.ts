export async function sendCsrfRequest(path: string, method: "POST" | "PATCH", body?: object) {
  const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
  if (!csrfResponse.ok) throw new Error("The workspace service is unavailable. Try again in a moment.");
  const csrfData: unknown = await csrfResponse.json();
  if (typeof csrfData !== "object" || csrfData === null || !("csrfToken" in csrfData) || typeof csrfData.csrfToken !== "string") {
    throw new Error("Could not verify this change. Reload and try again.");
  }
  return fetch(path, {
    method,
    headers: {
      "x-csrf-token": csrfData.csrfToken,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
