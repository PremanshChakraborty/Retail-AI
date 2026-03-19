/**
 * nodes/llmNode.ts — ReAct agent LLM node
 *
 * Called once per iteration of the agent loop:
 *   1. Builds full message context (system + session history + user query + agent loop so far)
 *   2. Calls Claude 3.5 Sonnet with both tools bound (search_products + structured_response)
 *   3. Appends Claude's response to agentMessages
 *   4. If Claude called search_products    → returns, graph routes to toolNode
 *   5. If Claude called structured_response → extracts + enriches output, graph routes to persistNode
 */

import { ChatBedrockConverse } from "@langchain/aws";
import { HumanMessage, SystemMessage, AIMessage } from "@langchain/core/messages";
import { CLAUDE_MODEL } from "../clients/bedrock";
import { OrchestratorState, ProductCard, RetrievedProduct } from "../state";
import { SYSTEM_PROMPT, ALL_TOOLS } from "../prompts/salesPersona";

const MAX_ITERATIONS = 4; // safety cap — prevents runaway tool loops

// ── Metadata enrichment ────────────────────────────────────────────────────

/** Enrich LLM-returned {productId, reason} stubs with full metadata from retrieved products */
function enrichProducts(
  stubs: { productId: string; reason: string }[],
  retrieved: RetrievedProduct[]
): ProductCard[] {
  const byId = new Map(retrieved.map((p) => [p.productId, p]));
  const cards: ProductCard[] = [];

  for (const stub of stubs) {
    const r = byId.get(stub.productId);
    if (!r) {
      console.warn(`[llmNode] LLM returned unknown productId: ${stub.productId} — skipping`);
      continue;
    }
    const m = r.metadata;
    cards.push({
      productId:   r.productId,
      name:        String(m.name        ?? r.name),
      category:    String(m.category    ?? ""),
      subCategory: String(m.subCategory ?? ""),
      price:       Number(m.price       ?? 0),
      imageUrl:    String(m.imageUrl    ?? ""),
      colors:      Array.isArray(m.colors) ? m.colors as string[] : [],
      sizes:       Array.isArray(m.sizes)  ? m.sizes  as string[] : [],
      tags:        Array.isArray(m.tags)   ? m.tags   as string[] : [],
      reason:      stub.reason,
    });
  }
  return cards;
}

// ── Main node ──────────────────────────────────────────────────────────────

export async function llmNode(
  state: OrchestratorState
): Promise<Partial<OrchestratorState>> {
  if (state.error) return {};

  // Guard against infinite loops
  if (state.iterationCount >= MAX_ITERATIONS) {
    console.warn(`[llmNode] Max iterations reached (${MAX_ITERATIONS}), forcing termination`);
    return {
      responseText:      "I've had a bit of trouble finding the right products. Could you rephrase your request?",
      responseProducts:  [],
      followUpQuestions: ["What style are you looking for?", "Can you describe the occasion?"],
    };
  }

  try {
    const llm = new ChatBedrockConverse({
      model:       CLAUDE_MODEL,
      region:      process.env.BEDROCK_REGION ?? "us-east-1",
      temperature: 0.4,
    });

    const llmWithTools = llm.bindTools(ALL_TOOLS);

    // Build context: system + session history (last 6 turns) + current user query + agent loop so far
    const historyMessages = state.sessionHistory
      .slice(-6)
      .map((m) => m.role === "user" ? new HumanMessage(m.content) : new AIMessage(m.content));

    const messages = [
      new SystemMessage(SYSTEM_PROMPT),
      ...historyMessages,
      new HumanMessage(state.userMessage),
      ...state.agentMessages, // tool calls + results from prior iterations
    ];

    const response = await llmWithTools.invoke(messages);
    const toolCalls = response.tool_calls ?? [];

    console.log(
      `[llmNode] iter=${state.iterationCount + 1} toolCalls=[${toolCalls.map(tc => tc.name).join(", ") || "none"}]`
    );

    const searchCall     = toolCalls.find(tc => tc.name === "search_products");
    const structuredCall = toolCalls.find(tc => tc.name === "structured_response");

    // ── Case 1: Claude wants to search — let toolNode execute it ──────────────
    if (searchCall && !structuredCall) {
      return {
        agentMessages:  [response],
        iterationCount: 1,
      };
    }

    // ── Case 2: Claude is done — extract structured_response ──────────────────
    if (structuredCall) {
      const args = structuredCall.args as {
        responseText:      string;
        responseProducts:  { productId: string; reason: string }[];
        followUpQuestions: string[];
      };

      return {
        agentMessages:     [response],
        responseText:      args.responseText,
        responseProducts:  enrichProducts(args.responseProducts ?? [], state.retrievedProducts),
        followUpQuestions: args.followUpQuestions ?? [],
      };
    }

    // ── Case 3: No tool call at all (fallback — shouldn't normally occur) ─────
    console.warn("[llmNode] Claude produced no tool call — extracting text content as fallback");
    const textContent = typeof response.content === "string"
      ? response.content
      : (response.content as { type: string; text?: string }[])
          .filter(c => c.type === "text")
          .map(c => c.text ?? "")
          .join(" ");

    return {
      agentMessages:     [response],
      responseText:      textContent || "I'm sorry, I couldn't generate a proper response. Please try again.",
      responseProducts:  [],
      followUpQuestions: ["What are you looking for today?"],
    };

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { error: `llmNode: ${msg}` };
  }
}
