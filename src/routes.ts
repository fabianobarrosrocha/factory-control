/**
 * An array with routes that are used for authentication
 * @type { string[] }
 * */
export const authRoutes = ["/auth/login", "/auth/reset"];

/**
 * Prefix for API authentication.
 * Cobre as rotas internas do NextAuth (/api/auth/*) e o proxy de login do
 * core-api (/api/authentication/*) — o middleware não pode interceptá-las,
 * senão o SessionProvider recebe HTML no lugar do JSON da sessão.
 * @type { string }
 * */
export const apiAuthPrefix = "/api/auth";

/**
 * Default redirect path after logging in
 * @type { string }
 * */
export const DEFAULT_LOGIN_REDIRECT = "/register/customers";
