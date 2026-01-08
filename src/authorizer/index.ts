import type { APIGatewayRequestAuthorizerEventV2 } from "aws-lambda";
import jwt from "jsonwebtoken";



const JWT_SECRET = process.env.JWT_SECRET!;

export async function handler(event: APIGatewayRequestAuthorizerEventV2) {
  const authHeader =
    event.headers?.authorization || event.headers?.Authorization || "";

  const token = authHeader.replace("Bearer ", "").trim();

  if (!token) {
    return { isAuthorized: false };
  }

  try {
    console.log("valid")
    jwt.verify(token, JWT_SECRET);
    return { isAuthorized: true };
  } catch (err) {
    console.log("invalid")
    return { isAuthorized: false };
  }
}
