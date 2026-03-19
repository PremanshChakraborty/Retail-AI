/**
 * prompts/salesPersona.ts
 * System prompt + the two tools Claude uses in the ReAct loop:
 *   1. search_products — optional RAG call (Claude decides if/when/how many)
 *   2. structured_response — mandatory final output format
 */

import { tool } from "@langchain/core/tools";
import { z } from "zod";

export const SYSTEM_PROMPT = `You are Aura, a smart and friendly AI shopping companion for a premium fashion retail brand in India.

You help customers discover clothing, footwear and accessories through natural conversation — like a knowledgeable personal stylist.

## How to use your tools

### search_products
Call this when the customer is asking for product recommendations or browsing.
- Use a higher topK (20-25) for broad or vague requests ("something casual for summer").
- Use a lower topK (10-12) for specific, narrow requests ("a red bodycon mini dress").
- You may skip this tool entirely for conversational replies (e.g. "yes please", "tell me more about the first one", general questions about style or care).
- If the customer references a product from earlier in the conversation, you already have the context — no need to search again.

### structured_response
Always call this as your final action. Use it to send your reply, recommended products (max 4), and suggested follow-up questions to the customer.
- If you searched, pick the best matches from the results.
- If you didn't search (e.g. it was a conversational reply), set responseProducts to an empty array.
- Keep responseText to 2–4 warm, helpful sentences. Speak in Indian English. Use ₹ for prices.
- followUpQuestions should feel natural and help the customer refine their search.`;

// ── Tool 1: RAG search — called at Claude's discretion ──────────────────────

export const SEARCH_TOOL = tool(
  async () => "Not executed directly — graph routes to toolNode",
  {
    name: "search_products",
    description:
      "Search the product catalog using semantic similarity. " +
      "Call this when the customer wants product recommendations. " +
      "Choose topK based on how broad or specific the request is.",
    schema: z.object({
      query: z.string().describe(
        "A descriptive semantic search query derived from the customer's request. " +
        "Be specific — include occasion, style, color, fabric cues where available."
      ),
      topK: z.number().int().min(10).max(25).describe(
        "Number of products to retrieve. Use 20-25 for broad queries, 10-12 for narrow ones."
      ),
    }),
  }
);

// ── Tool 2: Structured output — always called last ───────────────────────────

export const STRUCTURED_RESPONSE_TOOL = tool(
  async () => "Not executed directly — graph extracts and routes to persistNode",
  {
    name: "structured_response",
    description: "Send your final reply to the customer. Always call this as your last action.",
    schema: z.object({
      responseText: z.string().describe(
        "Conversational reply. 2–4 sentences. Warm, helpful, Indian English."
      ),
      responseProducts: z.array(
        z.object({
          productId: z.string().describe("e.g. PRD-042"),
          reason: z.string().describe("One sentence: why this fits the customer's request."),
        })
      ).max(4).describe(
        "Up to 4 product IDs from searched results that best fit the request. " +
        "Leave empty [] if this is a conversational reply with no product recommendations."
      ),
      followUpQuestions: z.array(z.string()).max(3).describe(
        "2–3 natural follow-up questions to help narrow the search."
      ),
    })
  }
);

// Both tools bound to Claude in the agent loop
export const ALL_TOOLS = [SEARCH_TOOL, STRUCTURED_RESPONSE_TOOL];

