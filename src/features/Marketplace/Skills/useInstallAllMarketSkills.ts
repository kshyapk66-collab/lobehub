import { toast } from '@lobehub/ui';
import { confirmModal } from '@lobehub/ui/base-ui';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { discoverService } from '@/services/discover';
import {
  ensureAgentMarketSkills,
  MARKET_SKILL_ENSURE_BATCH_SIZE,
} from '@/services/ensureAgentMarketSkills';
import { useToolStore } from '@/store/tool';
import { agentSkillsSelectors } from '@/store/tool/selectors';
import { SkillSorts } from '@/types/discover';

/** How many market rows one catalog page asks for while listing everything. */
const LIST_PAGE_SIZE = 100;
/** Safety valve: the listing loop never walks more pages than this. */
const MAX_LIST_PAGES = 200;

export type InstallAllPhase = 'idle' | 'installing' | 'listing';

/**
 * Every Marketplace skill identifier, in install-count order, deduped. The
 * market is the only source of this list — skills are remote, there is no
 * bundled copy to read — so this pages the live catalog until the market
 * reports no more rows. A short page ends the walk even if `totalCount`
 * disagrees, so a server-side page-size cap cannot loop forever.
 */
const listAllMarketSkillIdentifiers = async (
  isCancelled: () => boolean,
): Promise<string[]> => {
  const identifiers: string[] = [];
  const seen = new Set<string>();
  let page = 1;
  let total = Number.POSITIVE_INFINITY;

  while (page <= MAX_LIST_PAGES && identifiers.length < total) {
    if (isCancelled()) return [];
    const response = await discoverService.getSkillList({
      page,
      pageSize: LIST_PAGE_SIZE,
      sort: SkillSorts.InstallCount,
    });
    total = response.totalCount ?? 0;
    const items = response.items ?? [];
    for (const item of items) {
      if (item.identifier && !seen.has(item.identifier)) {
        seen.add(item.identifier);
        identifiers.push(item.identifier);
      }
    }
    if (items.length < LIST_PAGE_SIZE) break;
    page += 1;
  }

  return identifiers;
};

interface InstallSummary {
  /** Decided without a server call: the local catalog already resolves them. */
  alreadyInstalled: number;
  cancelled: boolean;
  failed: number;
  installed: number;
  processed: number;
}

/**
 * Install `identifiers` in server-sized batches, reporting progress after
 * each one. `ensureAgentMarketSkills` never throws and skips what the local
 * catalog already resolves, so a batch's decided count is its full length and
 * the gap between a batch and its results is skills already installed.
 */
const installInBatches = async (
  identifiers: string[],
  isCancelled: () => boolean,
  onProgress: (done: number) => void,
): Promise<InstallSummary> => {
  let alreadyInstalled = 0;
  let installed = 0;
  let failed = 0;
  let processed = 0;

  for (let i = 0; i < identifiers.length; i += MARKET_SKILL_ENSURE_BATCH_SIZE) {
    if (isCancelled())
      return { alreadyInstalled, cancelled: true, failed, installed, processed };
    const batch = identifiers.slice(i, i + MARKET_SKILL_ENSURE_BATCH_SIZE);
    const results = await ensureAgentMarketSkills(batch);
    alreadyInstalled += batch.length - results.length;
    for (const result of results) {
      if (result.status === 'installed') installed += 1;
      else if (result.status === 'failed') failed += 1;
    }
    processed += batch.length;
    onProgress(processed);
  }

  return { alreadyInstalled, cancelled: false, failed, installed, processed };
};

/**
 * Install every skill the Marketplace offers, in one tap.
 *
 * Skills cannot be bundled: they live only in LobeHub's remote Market and the
 * server downloads each one (`agentSkills.ensureFromMarket`) at install time,
 * so "all skills" always means "everything the live catalog lists right now".
 * Installing only adds skills to the library — a library skill is opt-in per
 * assistant (`LIBRARY_SKILL_IMPLICIT_MODE` is `'disabled'`), so each assistant
 * still turns on the ones it wants. Built-in skills are already always present
 * and are not part of this run.
 *
 * Flow: list the whole catalog → confirm with the real count of skills not
 * yet installed → install in batches with progress → one summary toast.
 * Cancelling stops between batches; skills installed so far stay installed.
 */
export const useInstallAllMarketSkills = () => {
  const { t } = useTranslation('setting');
  const [phase, setPhase] = useState<InstallAllPhase>('idle');
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const cancelledRef = useRef(false);
  const runningRef = useRef(false);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
  }, []);

  const start = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    cancelledRef.current = false;
    setDone(0);
    setTotal(0);
    setPhase('listing');
    try {
      const all = await listAllMarketSkillIdentifiers(() => cancelledRef.current);
      if (cancelledRef.current) return;

      const installedIds = new Set(
        agentSkillsSelectors
          .getMarketAgentSkills(useToolStore.getState())
          .map((skill) => skill.identifier),
      );
      const missing = all.filter((identifier) => !installedIds.has(identifier));
      if (missing.length === 0) {
        toast.success(t('market.skills.installAll.nothingNew'));
        return;
      }

      setTotal(missing.length);
      const confirmed = await new Promise<boolean>((resolve) => {
        confirmModal({
          cancelText: t('cancel', { ns: 'common' }),
          content: t('market.skills.installAll.confirmContent', { count: missing.length }),
          okText: t('market.skills.installAll.confirmOk'),
          onCancel: () => resolve(false),
          onOk: () => resolve(true),
          title: t('market.skills.installAll.confirmTitle'),
        });
      });
      if (!confirmed || cancelledRef.current) return;

      setPhase('installing');
      const summary = await installInBatches(missing, () => cancelledRef.current, setDone);
      // Fresh installs plus ones the server already had: after the run, all
      // of these are in the library.
      const present = summary.installed + summary.alreadyInstalled;
      if (summary.cancelled) {
        toast.warning(
          t('market.skills.installAll.cancelled', { installed: present, total: missing.length }),
        );
        return;
      }
      if (summary.failed > 0) {
        toast.warning(
          t('market.skills.installAll.donePartial', {
            failed: summary.failed,
            installed: present,
            total: missing.length,
          }),
        );
        return;
      }
      toast.success(
        t('market.skills.installAll.done', { installed: present, total: missing.length }),
      );
    } catch (error) {
      console.warn('[Market] Failed to install all skills:', error);
      toast.error(t('market.skills.installAll.failed'));
    } finally {
      runningRef.current = false;
      setPhase('idle');
    }
  }, [t]);

  return { cancel, done, phase, start, total };
};
