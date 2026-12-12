const assert = require("assert");
const { LlmGateway } = require("../src/gateway");

(async () => {
  const gw = new LlmGateway({ maxReqPerMin: 2 });
  const res = await gw.complete({
    tenantId: "t1",
    model: "gpt-4o-mini",
    prompt: "  Explain   RAG  ",
    providers: [
      async () => { throw new Error("Primary timeout"); },
      async (p) => ({ text: `Answer: ${p.trim()}`, inputTokens: 1000, outputTokens: 500 }),
    ],
  });
  assert.strictEqual(res.cached, false);
  assert.ok(res.costUsd > 0);

  const cached = await gw.complete({
    tenantId: "t1",
    model: "gpt-4o-mini",
    prompt: "explain rag",
    providers: [],
  });
  assert.strictEqual(cached.cached, true);

  await assert.rejects(() => gw.complete({ tenantId: "t1", model: "gpt-4o-mini", prompt: "x", providers: [] }), /Rate limit exceeded/);
  console.log("llm-cost-gateway-proxy tests passed!");
})();
