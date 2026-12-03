import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

async function proxyToBackend(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { path } = await context.params;
  const backendOrigin = (
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_ORIGIN ||
    "http://127.0.0.1:8000"
  ).replace(/\/$/, "");

  const targetUrl = `${backendOrigin}/api/v1/${path.join("/")}${req.nextUrl.search}`;

  const forwardHeaders = new Headers();
  const auth = req.headers.get("authorization");
  const contentType = req.headers.get("content-type");
  if (auth) forwardHeaders.set("authorization", auth);
  if (contentType) forwardHeaders.set("content-type", contentType);

  const hasBody = !["GET", "HEAD"].includes(req.method.toUpperCase());
  const bodyBuffer = hasBody ? await req.arrayBuffer() : undefined;

  const upstream = await fetch(targetUrl, {
    method: req.method,
    headers: forwardHeaders,
    body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
    cache: "no-store",
  });

  if (upstream.status === 204) {
    return new Response(null, { status: 204 });
  }

  const respHeaders = new Headers();
  const upstreamCT = upstream.headers.get("content-type");
  if (upstreamCT) respHeaders.set("content-type", upstreamCT);

  const data = await upstream.arrayBuffer();
  return new Response(data, {
    status: upstream.status,
    headers: respHeaders,
  });
}

export const GET = proxyToBackend;
export const POST = proxyToBackend;
export const PUT = proxyToBackend;
export const PATCH = proxyToBackend;
export const DELETE = proxyToBackend;
