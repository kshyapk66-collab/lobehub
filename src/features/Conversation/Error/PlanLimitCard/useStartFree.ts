'use client';

import { isDesktop } from '@lobechat/const';
import { toast } from '@lobehub/ui';
import { t } from 'i18next';
import { useCallback, useState } from 'react';

import { useAgentModelSelection } from '@/features/ChatInput/hooks/useAgentModelSelection';
import { useSelectExecutionTarget } from '@/features/ChatInput/hooks/useSelectExecutionTarget';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { aiProviderSelectors, useAiInfraStore } from '@/store/aiInfra';
import { useChatStore } from '@/store/chat';

/**
 * Free model on the user's own OpenRouter key — the `:free` variant costs
 * nothing per call. Verified in the model bank:
 * `packages/model-bank/src/aiModels/openrouter/legacyChat.ts` ("Llama 3.3 70B
 * Instruct (Free)", in the exported `allModels` list).
 */
const FREE_OPENROUTER_MODEL_ID = 'meta-llama/llama-3.3-70b-instruct:free';

/**
 * Free-tier Gemini model on the user's own Google key. The free tier is a
 * property of the API key, not a separate model id — this is the standard
 * Gemini flash id. Verified in the model bank:
 * `packages/model-bank/src/aiModels/google/gemini25.ts` ("Gemini 2.5 Flash").
 */
const FREE_GEMINI_MODEL_ID = 'gemini-2.5-flash';

interface FreeModelSelection {
  model: string;
  provider: string;
}

interface UseStartFreeParams {
  agentId?: string;
  onRetry: () => void;
  topicId?: string;
}

/**
 * "Start Free" recovery for the insufficient-balance card
 * (`PlanLimitCard`, rendered by `ErrorMessageExtra` for
 * `ChatErrorType.InsufficientBudgetForModel`).
 *
 * One click moves this chat off LobeHub Cloud billing and retries the failed
 * request:
 *
 * 1. If neither an OpenRouter nor a Gemini key is saved yet, there is nothing
 *    free to switch to — go to the 4LE Keys page (`/settings/fourle-keys`)
 *    instead, where the user saves one.
 * 2. Otherwise switch the agent's execution target to `local` (this PC), via
 *    the same `useSelectExecutionTarget` the device switcher and the 4LE
 *    desktop auto-default use. Best effort only: a refused or failed switch
 *    (fixed policy, no resolvable local device) must not block the model
 *    switch, which is what unblocks the retry — and it stays silent for the
 *    same reason, so a device hiccup never toasts over a retry that succeeds.
 *    NOTE: like the 4LE auto-default, this writes the agent-level target; a
 *    topic already pinned to another machine keeps that pin (moving it would
 *    need the switcher's confirm-modal move, which drops its cwd and CLI
 *    session — wrong for a one-click recovery).
 * 3. Switch the model through the existing model-selection path: pin the free
 *    model to this topic (`updateTopicModel`, the same write the Model control
 *    makes — generation resolves the topic pin first), or, with no topic yet,
 *    the agent-level selection (`useAgentModelSelection().selectModel`, which
 *    honours workspace member overrides). OpenRouter's free model wins when
 *    its key is set, else Gemini's free tier.
 * 4. Retry the failed request (`onRetry` — the card's delete-and-regenerate),
 *    which now dispatches to the free model on the user's own key.
 *
 * For a heterogeneous (CLI) agent the topic pin is inert for subscription /
 * local auth — the runtime only accepts a pin whose provider matches its own
 * (`resolveHeterogeneousModelOverride`) — so the free model does not steer the
 * CLI there; the local-device switch is what moves that run off the cloud.
 *
 * Desktop only: on web there is no "this PC" to run on, so the button stays
 * hidden and the card keeps its previous behaviour.
 */
export const useStartFree = ({ agentId, onRetry, topicId }: UseStartFreeParams) => {
  const [isStartingFree, setIsStartingFree] = useState(false);
  const navigate = useWorkspaceAwareNavigate();

  // The same selector the 4LE Keys page reads: a saved key means
  // `keyVaults.apiKey` is a non-empty string. Read side-effect-free from the
  // runtime config, which embeds the decrypted vaults.
  const openRouterApiKey = useAiInfraStore(
    (s) => aiProviderSelectors.providerKeyVaults('openrouter')(s)?.apiKey,
  );
  const googleApiKey = useAiInfraStore(
    (s) => aiProviderSelectors.providerKeyVaults('google')(s)?.apiKey,
  );

  const selectExecutionTarget = useSelectExecutionTarget(agentId ?? '');
  const { canSelectModel, selectModel } = useAgentModelSelection(agentId ?? '');
  const updateTopicModel = useChatStore((s) => s.updateTopicModel);

  const canStartFree = isDesktop && !!agentId && canSelectModel;

  const handleStartFree = useCallback(async () => {
    if (!canStartFree || isStartingFree || !agentId) return;

    // No key at all means there is nothing free to switch to yet.
    const freeModel: FreeModelSelection | undefined = openRouterApiKey
      ? { model: FREE_OPENROUTER_MODEL_ID, provider: 'openrouter' }
      : googleApiKey
        ? { model: FREE_GEMINI_MODEL_ID, provider: 'google' }
        : undefined;
    if (!freeModel) {
      navigate('/settings/fourle-keys');
      return;
    }

    setIsStartingFree(true);
    try {
      // Best effort (see the docblock): never let the device switch block the
      // model switch + retry that unblock the user.
      await selectExecutionTarget('local', undefined, { silent: true });

      try {
        if (topicId) await updateTopicModel(topicId, freeModel);
        else {
          const switched = await selectModel(freeModel, { rethrow: true });
          if (!switched) {
            toast.error(t('saveAgentConfigFail', { ns: 'common' }));
            return;
          }
        }
      } catch {
        toast.error(t('saveAgentConfigFail', { ns: 'common' }));
        return;
      }

      onRetry();
    } finally {
      setIsStartingFree(false);
    }
  }, [
    agentId,
    canStartFree,
    googleApiKey,
    isStartingFree,
    navigate,
    onRetry,
    openRouterApiKey,
    selectExecutionTarget,
    selectModel,
    topicId,
    updateTopicModel,
  ]);

  return { canStartFree, handleStartFree, isStartingFree };
};
