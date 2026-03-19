/**
 * state.ts — OrchestratorState definition using LangGraph Annotation API
 */

import { Annotation } from "@langchain/langgraph";
import { BaseMessage } from "@langchain/core/messages";

// ── Supporting types ───────────────────────────────────────────────────────

export interface ChatMessage {
  role:    "user" | "assistant";
  content: string;
  ts:      string;
}

export interface RetrievedProduct {
  productId: string;
  name:      string;
  score:     number;
  metadata:  Record<string, string | number | string[]>;
}

export interface ProductCard {
  productId:   string;
  name:        string;
  category:    string;
  subCategory: string;
  price:       number;
  imageUrl:    string;
  colors:      string[];
  sizes:       string[];
  tags:        string[];
  reason:      string;
}

// ── LangGraph state annotation ─────────────────────────────────────────────

export const StateAnnotation = Annotation.Root({
  // Input
  sessionId: Annotation<string>({
    default: () => "",
    reducer:  (_, next) => next,
  }),
  userMessage: Annotation<string>({
    default: () => "",
    reducer:  (_, next) => next,
  }),

  // Loaded from DynamoDB
  sessionHistory: Annotation<ChatMessage[]>({
    default: () => [],
    reducer:  (_, next) => next,
  }),

  // Agent loop — tracks the ongoing LLM + tool call conversation for this request.
  // Appended to by each node, then discarded after the request completes.
  agentMessages: Annotation<BaseMessage[]>({
    default: () => [],
    reducer:  (current, next) => current.concat(next), // accumulate messages through the loop
  }),

  // Guards against infinite tool-call loops
  iterationCount: Annotation<number>({
    default: () => 0,
    reducer:  (current, next) => current + next,
  }),

  // Accumulated from all search_products tool calls in this request
  retrievedProducts: Annotation<RetrievedProduct[]>({
    default: () => [],
    reducer:  (current, next) => {
      // De-duplicate by productId so repeated searches don't inflate the list
      const seen = new Set(current.map(p => p.productId));
      return current.concat(next.filter(p => !seen.has(p.productId)));
    },
  }),

  // Final structured output (set when LLM calls structured_response tool)
  responseText: Annotation<string>({
    default: () => "",
    reducer:  (_, next) => next,
  }),
  responseProducts: Annotation<ProductCard[]>({
    default: () => [],
    reducer:  (_, next) => next,
  }),
  followUpQuestions: Annotation<string[]>({
    default: () => [],
    reducer:  (_, next) => next,
  }),

  // Error
  error: Annotation<string | null>({
    default: () => null,
    reducer:  (_, next) => next,
  }),
});

export type OrchestratorState = typeof StateAnnotation.State;

