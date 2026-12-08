import { Box, Typography } from '@linagora/twake-mui'
import { Avatar } from '@common/ds/Avatar/Avatar'
import { useI18n } from 'twake-i18n'
import { stringAvatar } from '@common/components/Event/utils/eventUtils'
import { UserWithAccess } from './CalendarAccessRights'

interface ResourceAdminProps {
  admin: UserWithAccess
}

export function ResourceAdmin({ admin }: ResourceAdminProps) {
  const { t } = useI18n()

  return (
    <Box
      className="u-flex u-flex-items-center u-flex-justify-between u-ph-half u-bdrs-4"
      sx={{
        py: 0.5,
        '&:hover': { backgroundColor: 'action.hover' }
      }}
    >
      <Box
        className="u-flex u-flex-items-center"
        sx={{ gap: 1.5, minWidth: 0 }}
      >
        <Avatar
          {...stringAvatar(admin.displayName)}
          sx={{ width: 28, height: 28, fontSize: '0.875rem' }}
        />
        <Box className="u-flex u-flex-column" sx={{ minWidth: 0, gap: 0 }}>
          <Typography noWrap>{admin.displayName}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {admin.email}
          </Typography>
        </Box>
      </Box>

      <Box
        className="u-flex u-flex-items-center u-flex-shrink-0"
        sx={{ gap: 0.5 }}
      >
        <Typography variant="caption">
          {t('calendarPopover.access.administrator')}
        </Typography>
      </Box>
    </Box>
  )
}
