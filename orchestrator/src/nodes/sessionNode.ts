/**
 * nodes/sessionNode.ts
 * Loads conversation history from DynamoDB Session table.
 * If no session exists yet, returns empty history.
 */

import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { dynamoDb, SESSION_TABLE } from "../clients/dynamodb";
import { ChatMessage, OrchestratorState } from "../state";

const MAX_HISTORY_TURNS = 10; // keep last 10 turns for context

export async function sessionNode(
  state: OrchestratorState
): Promise<Partial<OrchestratorState>> {
  if (state.error) return {}; // skip if upstream error

  try {
    const result = await dynamoDb.send(
      new GetCommand({
        TableName: SESSION_TABLE,
        Key: { sessionId: state.sessionId },
      })
    );

    const history: ChatMessage[] = result.Item?.history ?? [];
    const trimmed = history.slice(-MAX_HISTORY_TURNS);

    return { sessionHistory: trimmed };
  } catch (err) {
    // Non-fatal — continue without history rather than failing the request
    console.warn("[sessionNode] Failed to load session:", err);
    return { sessionHistory: [] };
  }
}
