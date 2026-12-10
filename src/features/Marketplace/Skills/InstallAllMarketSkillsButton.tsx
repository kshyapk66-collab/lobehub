import { Button, Flexbox, Tooltip } from '@lobehub/ui';
import { Download } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { usePermission } from '@/hooks/usePermission';
import { useToolStore } from '@/store/tool';

import { useInstallAllMarketSkills } from './useInstallAllMarketSkills';

/**
 * One-tap "Install all" for the Skills page: lists the whole Marketplace
 * catalog and installs every skill not yet in the library. While it runs the
 * button shows live progress and a Cancel button stops it between batches.
 * Desktop only — the web Marketplace keeps its one-by-one install.
 */
const InstallAllMarketSkillsButton = memo(() => {
  const { t } = useTranslation('setting');
  const { allowed: canCreate, reason } = usePermission('create_content');
  // The installed list must be loaded before the run filters against it.
  const useFetchAgentSkills = useToolStore((s) => s.useFetchAgentSkills);
  useFetchAgentSkills(true);

  const { cancel, done, phase, start, total } = useInstallAllMarketSkills();
  const running = phase !== 'idle';

  const label =
    phase === 'listing'
      ? t('market.skills.installAll.listing')
      : phase === 'installing'
        ? t('market.skills.installAll.installing', { done, total })
        : t('market.skills.installAll.install');

  const button = (
    <Button
      disabled={!canCreate || running}
      icon={Download}
      loading={running}
      title={!canCreate ? reason : undefined}
      variant={'secondary'}
      onClick={start}
    >
      {label}
    </Button>
  );

  return (
    <Flexbox horizontal gap={8}>
      {canCreate ? (
        button
      ) : (
        <Tooltip title={reason}>
          <span style={{ display: 'inline-flex' }}>{button}</span>
        </Tooltip>
      )}
      {running && (
        <Button variant={'secondary'} onClick={cancel}>
          {t('market.skills.installAll.cancel')}
        </Button>
      )}
    </Flexbox>
  );
});

InstallAllMarketSkillsButton.displayName = 'InstallAllMarketSkillsButton';

export default InstallAllMarketSkillsButton;
