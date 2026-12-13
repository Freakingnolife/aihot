// LLM_SEND_TEMPERATURE=false leaves `temperature` out of the request: current Claude models reject it on
// Anthropic's OpenAI-compatible endpoint. Unset, the request still carries it (unchanged behaviour).
import { stub, tag } from "./setup.ts";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { z } from "zod";
import { closeDb } from "@aihot/backend/db";
import { chatJson } from "@aihot/backend/providers/llm";

const T = tag();
const bodies: Array<Record<string, unknown>> = [];
const provider = await stub((_hit, req) => {
  bodies.push(JSON.parse(req.body) as Record<string, unknown>);
  return { id: `stub-${bodies.length}`, choices: [{ message: { content: JSON.stringify({ ok: true }) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } };
});
Object.assign(process.env, { LLM_BASE_URL: `${provider.url}/v1`, LLM_API_KEY: "test-key", LLM_MODEL: "one-model", MODEL_CALLS_ENABLED: "true" });

after(async () => {
  await provider.close();
  await closeDb();
});

const call = (subject: string) =>
  chatJson({ model: "default", purpose: "test", subject, promptVersion: "t1", system: "Answer in JSON.", user: `Say ok ${subject}`, schema: z.object({ ok: z.boolean() }), temperature: 0.2 });

test("temperature is sent by default", async () => {
  delete process.env.LLM_SEND_TEMPERATURE;
  await call(`temp-default-${T}`);
  assert.equal(bodies.at(-1)!.temperature, 0.2);
});

test("LLM_SEND_TEMPERATURE=false leaves temperature out", async () => {
  process.env.LLM_SEND_TEMPERATURE = "false";
  try {
    await call(`temp-off-${T}`);
    assert.ok(!("temperature" in bodies.at(-1)!), "no temperature field in the request body");
  } finally {
    delete process.env.LLM_SEND_TEMPERATURE;
  }
});
