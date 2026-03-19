/**
 * nodes/inputNode.ts
 * Validates and normalises the incoming request payload.
 * Generates a new sessionId if one was not provided.
 */

import { v4 as uuidv4 } from "uuid";
import { OrchestratorState } from "../state";

export async function inputNode(
  state: OrchestratorState
): Promise<Partial<OrchestratorState>> {
  try {
    if (!state.userMessage || state.userMessage.trim() === "") {
      return { error: "userMessage is required and cannot be empty." };
    }

    const sessionId = state.sessionId && state.sessionId.trim() !== ""
      ? state.sessionId
      : `ses_${uuidv4()}`;

    return {
      sessionId,
      userMessage: state.userMessage.trim(),
      error: null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { error: `inputNode: ${msg}` };
  }
}
