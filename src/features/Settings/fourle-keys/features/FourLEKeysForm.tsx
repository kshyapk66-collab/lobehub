'use client';

import { Alert, Block, Button, Flexbox, InputPassword, Text } from '@lobehub/ui';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { usePermission } from '@/hooks/usePermission';
import { aiProviderSelectors, useAiInfraStore } from '@/store/aiInfra';
import { keyVaultsSettings } from '@/store/user/slices/settings/selectors/keyVaults';
import { useUserStore } from '@/store/user';

/**
 * 4LE Keys — the four keys this 4LE setup needs, in one place.
 *
 * Storage (no parallel key store — the Providers page's stores are reused):
 * - OpenRouter / Gemini / HuggingFace: the per-provider row in `ai_providers`
 *   (`keyVaults.apiKey`), written with the same `updateAiProviderConfig` call
 *   the Settings → Providers page uses. The server reads that row (decrypted)
 *   in `initModelRuntimeFromDB` for every chat / embedding call, so a key
 *   saved here is live for those providers' models immediately.
 * - Tavily: `user_settings.keyVaults.tavily` (the existing search-engine key
 *   slot — see `SearchEngineKeyVaults`), read server-side by the search
 *   service. There is no Tavily model provider, so the provider store cannot
 *   hold it; the user-settings keyVaults column is the existing home for
 *   search keys.
 *
 * SECURITY — this fork is PUBLIC: keys are stored encrypted on this device
 * only (provider rows + user settings are encrypted at rest) and must NEVER
 * be written into the repo, a doc, or a screenshot. The fields below start
 * empty and are filled in by the user, on their own PC, in Settings.
 */

type FourLEKeyId = 'openrouter' | 'google' | 'huggingface' | 'tavily';

const PROVIDER_IDS: Record<Exclude<FourLEKeyId, 'tavily'>, string> = {
  google: 'google',
  huggingface: 'huggingface',
  openrouter: 'openrouter',
};

interface KeyFieldProps {
  desc: string;
  disabled?: boolean;
  label: string;
  onChange: (value: string) => void;
  saved: boolean;
  savedLabel: string;
  notSetLabel: string;
  value: string;
}

const KeyField = memo<KeyFieldProps>(
  ({ desc, disabled, label, notSetLabel, onChange, saved, savedLabel, value }) => (
    <Block gap={6} variant={'outlined'} padding={16}>
      <Flexbox horizontal align={'center'} justify={'space-between'}>
        <Text strong>{label}</Text>
        {saved ? <Text strong>{savedLabel}</Text> : <Text type={'secondary'}>{notSetLabel}</Text>}
      </Flexbox>
      <Text type={'secondary'}>{desc}</Text>
      <InputPassword
        autoComplete={'new-password'}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={'••••••••'}
        value={value}
      />
    </Block>
  ),
);

KeyField.displayName = 'FourLEKeyField';

const FourLEKeysForm = () => {
  const { t } = useTranslation('setting');
  // Same permission gate the Providers page uses for key editing.
  const { allowed: canManageProvider } = usePermission('manage_provider_key');

  // Saved provider keys, read side-effect-free from the runtime config
  // (which embeds the decrypted keyVaults). Unlike the provider detail map,
  // this does not adopt an "active provider".
  const [openRouterVault, googleVault, huggingFaceVault, updateAiProviderConfig] =
    useAiInfraStore((s) => [
      aiProviderSelectors.providerKeyVaults(PROVIDER_IDS.openrouter)(s),
      aiProviderSelectors.providerKeyVaults(PROVIDER_IDS.google)(s),
      aiProviderSelectors.providerKeyVaults(PROVIDER_IDS.huggingface)(s),
      s.updateAiProviderConfig,
    ]);
  const [updateKeyVaults] = useUserStore((s) => [s.updateKeyVaults]);
  const tavilyApiKey = useUserStore((s) => keyVaultsSettings(s).tavily?.apiKey);

  const saved = useMemo(
    () => ({
      google: googleVault?.apiKey || '',
      huggingface: huggingFaceVault?.apiKey || '',
      openrouter: openRouterVault?.apiKey || '',
      tavily: tavilyApiKey || '',
    }),
    [googleVault?.apiKey, huggingFaceVault?.apiKey, openRouterVault?.apiKey, tavilyApiKey],
  );

  const [values, setValues] = useState<Record<FourLEKeyId, string>>({
    google: '',
    huggingface: '',
    openrouter: '',
    tavily: '',
  });
  const [edited, setEdited] = useState<Record<FourLEKeyId, boolean>>({
    google: false,
    huggingface: false,
    openrouter: false,
    tavily: false,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [savedMessage, setSavedMessage] = useState(false);

  // Fill each field once from the stored value when it first arrives, and
  // never again afterwards: keys load after first paint (the persisted
  // runtime snapshot strips keyVaults), but a later refill must never
  // clobber what the user is typing, or what they just saved.
  const hydratedRef = useRef<Record<FourLEKeyId, boolean>>({
    google: false,
    huggingface: false,
    openrouter: false,
    tavily: false,
  });
  useEffect(() => {
    (Object.keys(values) as FourLEKeyId[]).forEach((id) => {
      if (!hydratedRef.current[id] && !edited[id] && saved[id]) {
        setValues((prev) => ({ ...prev, [id]: saved[id] }));
        hydratedRef.current[id] = true;
      }
    });
  }, [
    edited.google,
    edited.huggingface,
    edited.openrouter,
    edited.tavily,
    saved.google,
    saved.huggingface,
    saved.openrouter,
    saved.tavily,
  ]);

  const handleChange = useCallback((id: FourLEKeyId) => (value: string) => {
    setValues((prev) => ({ ...prev, [id]: value }));
    setEdited((prev) => ({ ...prev, [id]: true }));
    setSavedMessage(false);
  }, []);

  const isDirty = (Object.keys(values) as FourLEKeyId[]).some(
    (id) => edited[id] && values[id] !== saved[id],
  );

  const handleSave = useCallback(async () => {
    if (!isDirty || isSaving) return;
    setIsSaving(true);
    setSaveError(false);
    setSavedMessage(false);
    try {
      // Only changed fields are written, so an untouched key is never
      // re-sent (and a late-loading stored key is never cleared).
      await Promise.all([
        ...(
          (Object.keys(PROVIDER_IDS) as (keyof typeof PROVIDER_IDS)[]).filter(
            (id) => edited[id] && values[id] !== saved[id],
          ) as FourLEKeyId[]
        ).map((id) =>
          updateAiProviderConfig(PROVIDER_IDS[id as keyof typeof PROVIDER_IDS], {
            keyVaults: { apiKey: values[id] },
          }),
        ),
        ...(edited.tavily && values.tavily !== saved.tavily
          ? [updateKeyVaults({ tavily: { apiKey: values.tavily } })]
          : []),
      ]);
      setEdited((prev) => {
        const next = { ...prev };
        (Object.keys(values) as FourLEKeyId[]).forEach((id) => {
          if (edited[id] && values[id] !== saved[id]) {
            next[id] = false;
            // The store value is stale until its refresh lands; mark the
            // field hydrated so the fill-once effect cannot repaint the
            // just-saved key with the old stored one.
            hydratedRef.current[id] = true;
          }
        });
        return next;
      });
      setSavedMessage(true);
    } catch {
      setSaveError(true);
    } finally {
      setIsSaving(false);
    }
  }, [edited, isDirty, isSaving, saved, updateAiProviderConfig, updateKeyVaults, values]);

  const savedLabel = t('fourleKeys.saved');
  const notSetLabel = t('fourleKeys.notSet');

  return (
    <Flexbox gap={16} style={{ maxWidth: 640, width: '100%' }}>
      <Text type={'secondary'}>{t('fourleKeys.desc')}</Text>
      <Alert description={t('fourleKeys.localOnlyNote')} type={'info'} />
      <KeyField
        desc={t('fourleKeys.openrouter.desc')}
        disabled={!canManageProvider}
        label={'OpenRouter'}
        notSetLabel={notSetLabel}
        onChange={handleChange('openrouter')}
        saved={Boolean(saved.openrouter)}
        savedLabel={savedLabel}
        value={values.openrouter}
      />
      <KeyField
        desc={t('fourleKeys.google.desc')}
        disabled={!canManageProvider}
        label={'Gemini'}
        notSetLabel={notSetLabel}
        onChange={handleChange('google')}
        saved={Boolean(saved.google)}
        savedLabel={savedLabel}
        value={values.google}
      />
      <KeyField
        desc={t('fourleKeys.huggingface.desc')}
        disabled={!canManageProvider}
        label={'HuggingFace'}
        notSetLabel={notSetLabel}
        onChange={handleChange('huggingface')}
        saved={Boolean(saved.huggingface)}
        savedLabel={savedLabel}
        value={values.huggingface}
      />
      <KeyField
        desc={t('fourleKeys.tavily.desc')}
        label={'Tavily'}
        notSetLabel={notSetLabel}
        onChange={handleChange('tavily')}
        saved={Boolean(saved.tavily)}
        savedLabel={savedLabel}
        value={values.tavily}
      />
      {saveError && <Alert description={t('fourleKeys.saveFailed')} type={'error'} />}
      {savedMessage && <Alert description={t('fourleKeys.savedMessage')} type={'success'} />}
      <Flexbox horizontal justify={'flex-end'}>
        <Button disabled={!isDirty} loading={isSaving} onClick={handleSave} type={'primary'}>
          {t('fourleKeys.save')}
        </Button>
      </Flexbox>
    </Flexbox>
  );
};

export default FourLEKeysForm;
