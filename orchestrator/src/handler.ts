/**
 * handler.ts — Lambda Function URL entry point
 *
 * Lambda Function URLs always use the HTTP API v2 payload format,
 * so we only need to handle one event shape — keeping this simple.
 *
 * CORS is configured on the Lambda URL directly (no need to set headers here).
 */

import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { graph } from "./graph";

interface ChatRequest {
  sessionId?: string;
  message:    string;
}

function respond(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export const handler = async (
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> => {

  // Parse body
  let req: ChatRequest;
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body ?? "", "base64").toString("utf-8")
      : (event.body ?? "");
    req = JSON.parse(raw) as ChatRequest;
  } catch {
    return respond(400, { error: "Invalid JSON body", sessionId: "", text: "", products: [], followUpQuestions: [] });
  }

  if (!req.message?.trim()) {
    return respond(400, { error: "Request body must contain a non-empty 'message' field.", sessionId: "", text: "", products: [], followUpQuestions: [] });
  }

  console.log("[handler]", { sessionId: req.sessionId ?? "(new)", message: req.message.slice(0, 80) });

  try {
    const finalState = await graph.invoke({
      sessionId:   req.sessionId ?? "",
      userMessage: req.message.trim(),
    });

    return respond(finalState.error ? 500 : 200, {
      sessionId:         finalState.sessionId,
      text:              finalState.responseText,
      products:          finalState.responseProducts,
      followUpQuestions: finalState.followUpQuestions,
      error:             finalState.error,
    });

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[handler] Unhandled error:", msg);
    return respond(500, {
      sessionId: req.sessionId ?? "",
      text:      "An unexpected error occurred. Please try again.",
      products:  [], followUpQuestions: [], error: msg,
    });
  }
};
