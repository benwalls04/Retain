import {
  OAuthAuthorizationServer,
  OAuthError,
  OAuthResourceServer,
} from "@cloudflare/workers-oauth-provider";
import { encodeBase64 } from "hono/utils/encode";
import { keyFromPassword } from "../session.ts";

/** Kept, encrypted, with each connection. */
export interface Connection {
  /** Derived from the password that allowed the connection. */
  passwordKey: string;
}

export const connectionFor = async (password: string): Promise<Connection> => ({
  passwordKey: encodeBase64(await keyFromPassword(password, "retain claude connection")),
});

const isCurrent = async (connection: Connection, password: string) =>
  connection.passwordKey === (await connectionFor(password)).passwordKey;

/** Signs Claude in and issues its tokens, for the address the app is being served at. */
export const signInServer = (origin: string) =>
  new OAuthAuthorizationServer<Env>({
    issuer: origin,
    resources: [`${origin}/mcp`],
    // Clients are known by a document they publish. Without a registration address, a stranger
    // can't add any.
    clientIdMetadataDocumentEnabled: true,
    // Keeping copies would let a stranger's documents use up the store's daily writes.
    clientIdMetadataDocumentFallback: false,
    // Never expires. Changing the password is what ends a connection.
    refreshTokenTTL: undefined,
    async tokenExchangeCallback({ props, env }) {
      if (!env.APP_PASSWORD) {
        throw new OAuthError("temporarily_unavailable", {
          description: "The server has no password set",
          statusCode: 503,
        });
      }
      if (!(await isCurrent(props as Connection, env.APP_PASSWORD))) {
        throw new OAuthError("invalid_grant", { description: "The password has changed" });
      }
    },
  });

/** Lets a request through to `handler` only with a token from a connection that still holds. */
export const protectedServer = (
  origin: string,
  handler: (request: Request, env: Env) => Promise<Response>,
) =>
  new OAuthResourceServer<Env, Connection>({
    resourceMetadata: {
      resource: `${origin}/mcp`,
      authorization_servers: [origin],
      resource_name: "Retain",
    },
    validateToken: (env) => async (resource, token) => {
      if (!env.APP_PASSWORD) return null;
      const valid = await signInServer(origin).validateToken<Connection>(resource, token, env);
      return valid && (await isCurrent(valid.props, env.APP_PASSWORD)) ? valid : null;
    },
    handler: { fetch: (request, env) => handler(request, env) },
  });
