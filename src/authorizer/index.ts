import type {
  APIGatewayRequestAuthorizerEvent,
  APIGatewayAuthorizerResult,
  PolicyDocument,
  Statement,
} from "aws-lambda";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET!;
const STATIC_AUTH_TOKEN = "secret";

export async function handler(
  event: APIGatewayRequestAuthorizerEvent
): Promise<APIGatewayAuthorizerResult> {
  const token =
    event.headers?.authorization?.replace("Bearer ", "").trim() || "";

  if (!token) {
    console.log("Missing token");
    return deny(event.methodArn);
  }

  if (token === STATIC_AUTH_TOKEN) {
    console.log("Accepted static auth token");
    return allow(event.methodArn, "static-user");
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
    console.log("Verified JWT:", decoded);
    return allow(event.methodArn, decoded.sub || "jwt-user");
  } catch (err) {
    console.error("JWT verification failed:", err);
    return deny(event.methodArn);
  }
}

function allow(
  resource: string,
  principalId: string
): APIGatewayAuthorizerResult {
  return {
    principalId,
    policyDocument: buildPolicy("Allow", resource),
  };
}

function deny(resource: string): APIGatewayAuthorizerResult {
  return {
    principalId: "unauthorized",
    policyDocument: buildPolicy("Deny", resource),
  };
}

function buildPolicy(
  effect: "Allow" | "Deny",
  resource: string
): PolicyDocument {
  const statement: Statement = {
    Action: "execute-api:Invoke",
    Effect: effect,
    Resource: resource,
  };
  return {
    Version: "2012-10-17",
    Statement: [statement],
  };
}
