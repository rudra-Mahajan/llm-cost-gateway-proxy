const MODEL_PRICING_PER_1M = {
  "gpt-4o": { input: 2.5, output: 10.0 },
  "gpt-4o-mini": { input: 0.15, output: 0.6 },
  "claude-3-5-sonnet": { input: 3.0, output: 15.0 },
};

class LlmGateway {
  constructor({ maxReqPerMin = 60 } = {}) {
    this.cache = new Map();
    this.rateWindows = new Map();
    this.maxReqPerMin = maxReqPerMin;
  }

  estimateCostUsd(model, inputTokens, outputTokens) {
    const p = MODEL_PRICING_PER_1M[model];
    if (!p) throw new Error(`Unsupported model: ${model}`);
    return Number(((inputTokens / 1e6) * p.input + (outputTokens / 1e6) * p.output).toFixed(6));
  }

  normalizeKey(model, prompt) {
    return `${model}::${prompt.trim().toLowerCase().replace(/\s+/g, " ")}`;
  }

  checkRateLimit(tenantId, nowMs = Date.now()) {
    const windowStart = nowMs - 60_000;
    const timestamps = (this.rateWindows.get(tenantId) || []).filter((t) => t >= windowStart);
    if (timestamps.length >= this.maxReqPerMin) return false;
    timestamps.push(nowMs);
    this.rateWindows.set(tenantId, timestamps);
    return true;
  }

  async complete({ tenantId, model, prompt, providers }) {
    if (!this.checkRateLimit(tenantId)) throw new Error("Rate limit exceeded");
    const key = this.normalizeKey(model, prompt);
    if (this.cache.has(key)) return { cached: true, ...this.cache.get(key) };

    let lastErr;
    for (const provider of providers) {
      try {
        const res = await provider(prompt);
        const costUsd = this.estimateCostUsd(model, res.inputTokens, res.outputTokens);
        const payload = { text: res.text, costUsd };
        this.cache.set(key, payload);
        return { cached: false, ...payload };
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("All providers failed");
  }
}

module.exports = { LlmGateway };
