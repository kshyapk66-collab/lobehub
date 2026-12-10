'use client';

import { isDesktop } from '@lobechat/const';
import { Alert, Block, Button, Empty, Flexbox, Spin, Text, confirmModal } from '@lobehub/ui';
import { memo, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import useSWR from 'swr';

import SettingHeader from '@/features/Settings/features/SettingHeader';
import { agentQuotaService } from '@/services/agentQuota';
import { agentQuotaSelectors, useAgentQuotaStore, type QuotaAccount } from '@/store/agentQuota';

/**
 * Free-only balance card: there is no Cloud top-up in this app, so instead
 * of opening LobeHub Cloud billing in a browser, the button leads to the
 * 4LE Keys page where the user adds their own free provider keys.
 */
const BalanceSection = memo(() => {
  const { t } = useTranslation('setting');
  const navigate = useNavigate();

  return (
    <Block gap={8} padding={16} variant={'outlined'}>
      <Text strong>{t('usage.balance.title')}</Text>
      <Text type={'secondary'}>{t('usage.balance.desc')}</Text>
      <Text type={'secondary'}>{t('usage.balance.localNote')}</Text>
      <Flexbox horizontal justify={'flex-end'}>
        <Button onClick={() => navigate('/settings/fourle-keys')}>
          {t('usage.balance.freeSetup')}
        </Button>
      </Flexbox>
    </Block>
  );
});

BalanceSection.displayName = 'BalanceSection';

const accountName = (account: QuotaAccount) =>
  account.label || account.email || account.externalAccountId || account.id;

const formatTokens = (value: number) => value.toLocaleString();

const formatCost = (value: number) => `$${value.toFixed(2)}`;

interface UsageStatProps {
  label: string;
  value: string;
}

const UsageStat = memo<UsageStatProps>(({ label, value }) => (
  <Flexbox horizontal align={'center'} justify={'space-between'}>
    <Text type={'secondary'}>{label}</Text>
    <Text strong>{value}</Text>
  </Flexbox>
));

UsageStat.displayName = 'UsageStat';

interface UsageAccountCardProps {
  account: QuotaAccount;
}

const UsageAccountCard = memo<UsageAccountCardProps>(({ account }) => {
  const { t } = useTranslation('setting');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const {
    data: summary,
    error,
    isLoading,
    mutate,
  } = useSWR(['agent-quota-usage-summary', account.id], () =>
    agentQuotaService.getUsageSummary(account.id),
  );

  const handleReset = useCallback(() => {
    if (!summary) return;
    confirmModal({
      cancelText: t('cancel', { ns: 'common' }),
      content: t('usage.resetConfirm.content', {
        cost: summary.costUsd.toFixed(2),
        tokens: formatTokens(summary.totalTokens),
        turns: summary.turns,
      }),
      okButtonProps: { danger: true },
      okText: t('usage.resetConfirm.ok'),
      onOk: async () => {
        setResetting(true);
        setResetError(null);
        try {
          await agentQuotaService.resetUsage(account.id);
          await mutate();
        } catch {
          setResetError(t('usage.resetFailed'));
        } finally {
          setResetting(false);
        }
      },
      title: t('usage.resetConfirm.title'),
    });
  }, [account.id, mutate, summary, t]);

  return (
    <Block gap={12} padding={16} variant={'outlined'}>
      <Flexbox horizontal align={'center'} justify={'space-between'}>
        <Text strong>{accountName(account)}</Text>
        <Text type={'secondary'}>{account.provider}</Text>
      </Flexbox>

      {isLoading ? (
        <Spin />
      ) : error ? (
        <Alert description={t('usage.loadFailed')} type={'error'} />
      ) : summary ? (
        <Flexbox gap={8}>
          <UsageStat label={t('usage.inputTokens')} value={formatTokens(summary.inputTokens)} />
          <UsageStat label={t('usage.outputTokens')} value={formatTokens(summary.outputTokens)} />
          <UsageStat label={t('usage.totalTokens')} value={formatTokens(summary.totalTokens)} />
          <UsageStat label={t('usage.turns')} value={formatTokens(summary.turns)} />
          <UsageStat label={t('usage.costUsd')} value={formatCost(summary.costUsd)} />
          <UsageStat
            label={t('usage.lastUsed')}
            value={
              summary.lastTurnAt ? new Date(summary.lastTurnAt).toLocaleString() : t('usage.never')
            }
          />
        </Flexbox>
      ) : null}

      {resetError && <Alert description={resetError} type={'error'} />}

      <Flexbox horizontal justify={'flex-end'}>
        <Button
          danger
          disabled={!summary || isLoading}
          loading={resetting}
          onClick={handleReset}
        >
          {t('usage.reset')}
        </Button>
      </Flexbox>
    </Block>
  );
});

UsageAccountCard.displayName = 'UsageAccountCard';

/**
 * Desktop-only usage view. Web keeps the Cloud stub (null): the paid usage
 * pages there are supplied by the Cloud overlay, and this local ledger view
 * must not change web behaviour.
 *
 * Totals come from the server usage ledger (the same rows the Reset button
 * clears); the desktop itself stores no usage.
 */
const WorkspaceBillingUsage = () => {
  const { t } = useTranslation('setting');
  const [useFetchQuotaAccounts] = useAgentQuotaStore((s) => [s.useFetchQuotaAccounts]);
  const { error: accountsError } = useFetchQuotaAccounts(isDesktop);
  const accounts = useAgentQuotaStore(agentQuotaSelectors.accounts);

  if (!isDesktop) return null;

  return (
    <Flexbox gap={16}>
      <SettingHeader title={t('tab.usage')} />
      <BalanceSection />
      {accountsError ? (
        <Alert description={t('usage.loadFailed')} type={'error'} />
      ) : accounts === undefined ? (
        <Spin />
      ) : accounts.length === 0 ? (
        <Empty
          description={t('usage.empty.desc')}
          title={t('usage.empty.title')}
          type={'page'}
        />
      ) : (
        accounts.map((account) => <UsageAccountCard account={account} key={account.id} />)
      )}
    </Flexbox>
  );
};

export default WorkspaceBillingUsage;
