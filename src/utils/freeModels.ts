// 4LE AI — free-only model rules.
//
// The user ordered "only free": after filling his own keys, the app must show
// no paid model and no GLM model anywhere. These predicates are the single
// source of truth, used by the model-list builders (picker, agent settings)
// and by the provider-settings model list. Verified against the model bank
// (`packages/model-bank`), not guessed:
//
// - "Free" in the bank is signalled by ABSENT pricing: OpenRouter `:free`
//   cards (e.g. `meta-llama/llama-3.3-70b-instruct:free`), all Ollama local
//   models and all HuggingFace models carry no `pricing` field at all, while
//   their paid siblings do. Remote models fetched live from OpenRouter carry
//   the provider's own pricing, so all-zero rates count as free too.
// - Gemini is the exception: every Gemini card in the bank carries paid
//   rates, but Google's free tier covers the flash family, so the flash
//   models are allowlisted by pattern — Google provider only, never the
//   same ids served paid through OpenRouter.
// - GLM is removed by id substring (`glm`, case-insensitive) plus the bank
//   `family: 'glm'` marker. GLM is served by many providers in the bank
//   (ZhiPu, OpenRouter `z-ai/glm-*`, Higress, SiliconCloud, Qwen, ...), so
//   no provider list can catch them all — the id rule is the only robust one.
// - `openrouter/auto` is explicitly NOT free: it routes each prompt to
//   whatever model the router picks, paid included.
// - Non-chat types (embedding / image / video / ...) are NOT free-filtered:
//   the bank holds no free embedding, image or video model for the kept
//   providers, so filtering them would empty those pickers and break
//   knowledge / generation features with no free alternative. GLM is a chat
//   family and never appears there, so the GLM rule is a no-op safeguard.

import type { Pricing } from 'model-bank';

/** Model providers the 4LE AI build keeps: the user's 4 keys + local Ollama. */
export const FOURLE_ALLOWED_PROVIDER_IDS = ['openrouter', 'google', 'huggingface', 'ollama'];

/** True when the model is a GLM model, whichever provider serves it. */
export const isGlmModel = (id: string, family?: string): boolean =>
  family === 'glm' || id.toLowerCase().includes('glm');

/**
 * True for Gemini free-tier chat models on the direct Google provider:
 * the flash family (`gemini-*-flash*`, any generation, including lite and
 * image variants), never `pro`. Same ids through OpenRouter are paid, so
 * the provider check is part of the rule.
 */
export const isGeminiFreeTierModel = (id: string, providerId?: string): boolean => {
  if (providerId !== 'google') return false;
  const lower = id.toLowerCase();
  return lower.startsWith('gemini-') && lower.includes('flash') && !lower.includes('pro');
};

/**
 * True when the bank/provider pricing proves the model costs nothing:
 * no pricing object at all, no pricing units, or every fixed/tiered rate
 * is zero. `lookup` units carry no rate to inspect, so they cannot prove
 * free and count as paid.
 */
export const isZeroPricing = (pricing?: Pricing): boolean => {
  if (!pricing) return true;
  const units = pricing.units ?? [];
  if (units.length === 0) return true;
  return units.every((unit) => {
    if (unit.strategy === 'fixed') return unit.rate === 0;
    if (unit.strategy === 'tiered') return unit.tiers.every((tier) => tier.rate === 0);
    return false;
  });
};

export interface FourLeModelIdentity {
  family?: string;
  id: string;
  pricing?: Pricing;
  providerId?: string;
}

/** True when the model is free to run with the user's own keys. */
export const isFreeModel = (model: FourLeModelIdentity): boolean => {
  if (isGlmModel(model.id, model.family)) return false;
  if (model.id === 'openrouter/auto') return false;
  if (model.id.endsWith(':free')) return true;
  if (isGeminiFreeTierModel(model.id, model.providerId)) return true;
  return isZeroPricing(model.pricing);
};

/** Chat lists (picker, agent model, search model): free models only, never GLM. */
export const isFourLeChatModelAllowed = (
  model: FourLeModelIdentity,
  providerId?: string,
): boolean => isFreeModel({ ...model, providerId: providerId ?? model.providerId });

/** Non-chat lists (embedding / image / video / ...): keep the model, never GLM. */
export const isFourLeNonChatModelAllowed = (model: FourLeModelIdentity): boolean =>
  !isGlmModel(model.id, model.family);

/** Settings → Model Providers: only the 4LE providers, plus providers the user made. */
export const isFourLeProviderAllowed = (provider: { id: string; source: string }): boolean =>
  FOURLE_ALLOWED_PROVIDER_IDS.includes(provider.id) || provider.source === 'custom';
