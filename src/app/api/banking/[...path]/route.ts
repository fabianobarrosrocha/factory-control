import { auth } from "@/auth";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

async function handler(req: NextRequest, { params }: { params: { path: string[] } }) {
  const session = await auth();
  if (!session?.user?.accessToken) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  if (session.user.access_level !== "administrator") {
    return NextResponse.json({ message: "Acesso restrito a administradores." }, { status: 403 });
  }
  if (req.method !== "GET" && req.headers.get("origin") && req.headers.get("origin") !== req.nextUrl.origin) {
    return NextResponse.json({ message: "Origem inválida." }, { status: 403 });
  }
  if (params.path.some((part) => !/^[a-zA-Z0-9-]+$/.test(part))) {
    return NextResponse.json({ message: "Rota inválida." }, { status: 400 });
  }
  try {
    const base = (process.env.CORE_API_URL ?? "http://localhost:3001/api/v1").replace(/\/$/, "");
    const result = await fetch(`${base}/banking/${params.path.join("/")}${req.nextUrl.search}`, {
      method: req.method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.user.accessToken}`
      },
      body: req.method === "GET" ? undefined : await req.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(120000)
    });
    return NextResponse.json(await result.json(), {
      status: result.status,
      headers: { "Cache-Control": "no-store" }
    });
  } catch {
    return NextResponse.json(
      {
        message: "A API não respondeu. Atualize a operação financeira para conferir o resultado antes de repetir."
      },
      { status: 502 }
    );
  }
}

export { handler as GET, handler as POST, handler as PATCH, handler as PUT };
