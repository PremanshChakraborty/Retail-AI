/**
 * nodes/persistNode.ts
 * Appends the current turn to DynamoDB Session table with a 30-day TTL.
 * Non-fatal — a write failure logs a warning but does not surface an error to the user.
 */

import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { dynamoDb, SESSION_TABLE } from "../clients/dynamodb";
import { ChatMessage, OrchestratorState } from "../state";

const TTL_30_DAYS_SECONDS = 30 * 24 * 60 * 60;

export async function persistNode(
  state: OrchestratorState
): Promise<Partial<OrchestratorState>> {
  // Always persist even if there was a recoverable error — helps with debugging
  try {
    const now = new Date().toISOString();

    const newTurns: ChatMessage[] = [
      { role: "user",      content: state.userMessage,  ts: now },
      { role: "assistant", content: state.responseText, ts: now },
    ];

    // Merge with existing history (keep last 20 total turns)
    const updatedHistory = [
      ...state.sessionHistory,
      ...newTurns,
    ].slice(-20);

    const ttl = Math.floor(Date.now() / 1000) + TTL_30_DAYS_SECONDS;

    await dynamoDb.send(
      new PutCommand({
        TableName: SESSION_TABLE,
        Item: {
          sessionId:   state.sessionId,
          history:     updatedHistory,
          lastUpdated: now,
          ttl,
        },
      })
    );

    console.log(`[persistNode] Session ${state.sessionId} saved (${updatedHistory.length} turns)`);
  } catch (err) {
    console.warn("[persistNode] Failed to persist session:", err);
  }

  return {}; // always continue — session write failure is non-fatal
}
