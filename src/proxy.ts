import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "tb_session";

/**
 * Primeira camada de proteção das rotas internas (Next.js 16 Proxy):
 * redireciona imediatamente com HTTP 307 se não houver cookie de sessão.
 * A validação criptográfica e de perfil continua sendo feita no banco via requireStaffUser().
 */
export function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/agenda/:path*",
    "/lista-espera/:path*",
    "/clientes/:path*",
    "/pacotes/:path*",
    "/financeiro/:path*",
    "/configuracoes/:path*",
    "/dashboards/:path*",
  ],
};
