import { useState, type JSX } from 'react'

import { Copy, DevicePhone, Icon } from '@linagora/twake-icons'
import { Avatar, Button, Stack, Typography } from '@linagora/twake-mui'
import { useI18n } from 'twake-i18n'

import { SnackbarAlert } from '@common/components/Loading/SnackBarAlert'
import { handleCopyLink } from '@common/utils/handleCopyLink'

interface OtherAppsSettingsProps {
  /** Page where the user creates an application account */
  creationURL: string
  /** CalDAV server of the platform, null when calendar has none */
  davURL: string | null
  maxWidth: string | number
}

const OtherAppsSettings = ({
  creationURL,
  davURL,
  maxWidth
}: OtherAppsSettingsProps): JSX.Element => {
  const { t } = useI18n()
  const [isCopied, setIsCopied] = useState(false)

  return (
    <Stack spacing={2} className="u-mb-2" sx={{ maxWidth }}>
      <Avatar
        variant="rounded"
        size="m"
        color="var(--twake-palette-background-default)"
        textColor="var(--twake-palette-primary-main)"
      >
        <Icon icon={DevicePhone} />
      </Avatar>
      <Typography variant="h6" component="h2">
        {t('settings.otherApps.title')}
      </Typography>
      <Typography variant="body1">
        {t('settings.otherApps.description')}
      </Typography>
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Button
          variant="contained"
          component="a"
          href={creationURL}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('settings.otherApps.connect')}
        </Button>
        {davURL !== null && (
          <Button
            variant="text"
            startIcon={<Icon icon={Copy} />}
            onClick={event =>
              handleCopyLink(
                new URL(davURL, window.location.origin),
                setIsCopied,
                event.currentTarget
              )
            }
          >
            {t('calendar.copyCaldavAccess')}
          </Button>
        )}
      </Stack>
      <SnackbarAlert
        open={isCopied}
        setOpen={setIsCopied}
        message={t('common.link_copied')}
      />
    </Stack>
  )
}

export default OtherAppsSettings
