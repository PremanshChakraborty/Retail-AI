/**
 * clients/bedrock.ts — Bedrock Runtime client for embeddings
 * The LangChain ChatBedrockConverse model manages its own connection,
 * so this client is only used directly for Titan Embeddings calls.
 */

import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";

export const bedrockClient = new BedrockRuntimeClient({
  region: process.env.BEDROCK_REGION ?? "us-east-1",
});

export const TITAN_EMBED_MODEL = "amazon.titan-embed-text-v2:0";
export const CLAUDE_MODEL      = "amazon.nova-pro-v1:0";
export const EMBED_DIM         = 1024;
