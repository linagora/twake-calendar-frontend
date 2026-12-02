import type { Sdk } from '@linagora/twake-sdk'

const APP_ACCOUNTS_CREATION_PATH = '#/app-accounts/new'

/**
 * Where the user creates an application account: the creation page of
 * Settings, or the page set by `settings.applicative-accounts.url` while the
 * platform still manages them elsewhere.
 *
 * @returns null when the platform does not offer application accounts
 */
export const fetchAppAccountsCreationURL = async (
  sdk: Pick<Sdk, 'getFlags' | 'getAppURL'>
): Promise<string | null> => {
  const flags = await sdk.getFlags()
  if (!flags['settings.applicative-accounts.enabled']) return null

  const externalURL = flags['settings.applicative-accounts.url']
  if (typeof externalURL === 'string' && externalURL !== '') return externalURL

  return sdk.getAppURL('settings', APP_ACCOUNTS_CREATION_PATH)
}
