// Works out who is calling an AI route. Uses Google's public keys, so no Firebase admin key is needed.
import { createRemoteJWKSet, decodeJwt, errors, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { firebaseConfig, localEmulators } from "@/lib/firebase/config";

export type Caller = { kind: "guest" } | { kind: "member"; uid: string };
export class IdentityError extends Error {
  constructor(public code: "invalid" | "unavailable") {
    super(code);
  }
}

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

function toCaller(claims: JWTPayload): Caller {
  if (!claims.sub) throw new IdentityError("invalid");
  // Same rule as firestore.rules: an unverified email is treated as a guest.
  return claims.email_verified === true ? { kind: "member", uid: claims.sub } : { kind: "guest" };
}

export async function identify(request: Request, projectId = firebaseConfig.projectId, keys: JWTVerifyGetKey = googleKeys): Promise<Caller> {
  const header = request.headers.get("authorization");
  if (!header) return { kind: "guest" };
  const token = header.match(/^Bearer (\S+)$/)?.[1];
  if (!token || !projectId) throw new IdentityError("invalid");
  try {
    // The local emulator issues unsigned tokens. localEmulators is always false in production.
    if (localEmulators) {
      const claims = decodeJwt(token);
      if (claims.aud !== projectId || (claims.exp ?? 0) * 1000 < Date.now()) throw new IdentityError("invalid");
      return toCaller(claims);
    }
    const { payload } = await jwtVerify(token, keys, { algorithms: ["RS256"], audience: projectId, issuer: `https://securetoken.google.com/${projectId}`, requiredClaims: ["sub", "exp", "iat"] });
    return toCaller(payload);
  } catch (err) {
    if (err instanceof IdentityError) throw err;
    // A token that fails its check is invalid. Failing to fetch Google's keys is not the caller's fault.
    const rejected = err instanceof errors.JOSEError && !(err instanceof errors.JWKSTimeout) && err.code !== "ERR_JOSE_GENERIC";
    throw new IdentityError(rejected ? "invalid" : "unavailable");
  }
}
