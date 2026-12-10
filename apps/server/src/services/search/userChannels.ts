import type { LobeChatDatabase } from '@lobechat/database';
import type { UserChannelPreferences, UserToolConfig } from '@lobechat/types';

import { UserModel } from '@/database/models/user';

/**
 * Read the caller's saved Tavily key from user settings (`keyVaults.tavily`,
 * entered on the 4LE Keys settings page). The column is decrypted by
 * `UserModel.getUserSettings()`; a missing key degrades to `undefined` (the
 * server env var then applies) rather than breaking search.
 */
export const getUserTavilyApiKey = async (
  serverDB: LobeChatDatabase,
  userId: string,
): Promise<string | undefined> => {
  try {
    const settings = await new UserModel(serverDB, userId).getUserSettings();
    const apiKey = settings?.keyVaults?.tavily?.apiKey;
    return apiKey?.trim() || undefined;
  } catch (e) {
    console.error('[SearchService] failed to read user Tavily key:', (e as Error).message);
    return undefined;
  }
};

/**
 * Read the caller's search / crawl channel preferences (ordered search providers
 * / crawler impls) from user settings.
 *
 * Read failures degrade to `undefined` (i.e. "no preference") rather than
 * throwing, so a settings hiccup never breaks search/crawl — the service then
 * falls back to the server default channel order.
 */
export const getUserChannelPreferences = async (
  serverDB: LobeChatDatabase,
  userId: string,
): Promise<UserChannelPreferences | undefined> => {
  try {
    const settings = await new UserModel(serverDB, userId).getUserSettings();
    // `userSettings.tool` is an untyped jsonb column.
    const tool = settings?.tool as UserToolConfig | undefined;
    if (!tool) return undefined;

    return { crawlerImpls: tool.crawlerImpls, searchProviders: tool.searchProviders };
  } catch (e) {
    console.error('[SearchService] failed to read user channel preferences:', (e as Error).message);
    return undefined;
  }
};
