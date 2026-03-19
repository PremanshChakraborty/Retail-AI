/**
 * graph.ts — LangGraph StateGraph: ReAct agent pattern
 *
 * Flow:
 *   START → input → session → llm ──[search_products called]──→ tool → llm (loop)
 *                               └──[structured_response called]──→ persist → END
 *                               └──[error]────────────────────────→ error  → END
 */

import { StateGraph, END } from "@langchain/langgraph";
import { StateAnnotation } from "./state";
import { inputNode }   from "./nodes/inputNode";
import { sessionNode } from "./nodes/sessionNode";
import { llmNode }     from "./nodes/llmNode";
import { toolNode }    from "./nodes/toolNode";
import { persistNode } from "./nodes/persistNode";

// ── Routing functions ──────────────────────────────────────────────────────

type RouteResult = "tool" | "persist" | "error";

function routeAfterInput(state: typeof StateAnnotation.State): "session" | "error" {
  return state.error ? "error" : "session";
}

function routeAfterLlm(state: typeof StateAnnotation.State): RouteResult {
  if (state.error) return "error";

  // responseText being set means LLM called structured_response → we're done
  if (state.responseText) return "persist";

  // Otherwise LLM called search_products → run toolNode
  return "tool";
}

// ── Error node ─────────────────────────────────────────────────────────────

async function errorNode(
  state: typeof StateAnnotation.State
): Promise<Partial<typeof StateAnnotation.State>> {
  console.error("[errorNode]", state.error);
  return {
    responseText:      "I'm sorry, something went wrong. Please try again.",
    responseProducts:  [],
    followUpQuestions: ["Can you rephrase your question?", "What are you looking for today?"],
  };
}

// ── Build and compile ──────────────────────────────────────────────────────

const builder = new StateGraph(StateAnnotation)
  .addNode("input",   inputNode)
  .addNode("session", sessionNode)
  .addNode("llm",     llmNode)
  .addNode("tool",    toolNode)
  .addNode("persist", persistNode)
  .addNode("errorHandler", errorNode)

  .addEdge("__start__", "input")

  .addConditionalEdges("input", routeAfterInput, {
    session: "session",
    error:   "errorHandler",
  })

  .addEdge("session", "llm")

  .addConditionalEdges("llm", routeAfterLlm, {
    tool:    "tool",
    persist: "persist",
    error:   "errorHandler",
  })

  // After tool execution always loop back to LLM
  .addEdge("tool", "llm")

  .addEdge("persist", END)
  .addEdge("errorHandler", END);

export const graph = builder.compile();
