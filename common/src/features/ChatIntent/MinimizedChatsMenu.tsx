import { useId, useState, type ReactElement } from 'react'
import { Button, Menu, MenuItem } from '@linagora/twake-mui'
import { useI18n } from 'twake-i18n'
import {
  AVATAR_SIZE,
  AVATAR_STEP,
  DOCK_EDGE,
  VISIBLE_AVATARS,
  type DockedChat
} from './types'

export function MinimizedChatsMenu({
  chats,
  onRestore
}: {
  chats: DockedChat[]
  onRestore: (email: string) => void
}): ReactElement {
  const { t } = useI18n()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const menuId = useId()
  return (
    <>
      <Button
        variant="contained"
        aria-label={t('chatIntent.moreMinimized', { count: chats.length })}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        aria-controls={anchor ? menuId : undefined}
        onClick={event => setAnchor(event.currentTarget)}
        sx={{
          position: 'fixed',
          right: DOCK_EDGE,
          bottom: DOCK_EDGE + VISIBLE_AVATARS * AVATAR_STEP,
          width: AVATAR_SIZE,
          height: AVATAR_SIZE,
          minWidth: 0,
          borderRadius: '50%'
        }}
      >
        +{chats.length}
      </Button>
      <Menu
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        slotProps={{ list: { id: menuId } }}
        sx={theme => ({ zIndex: theme.zIndex.modal + 3 })}
      >
        {chats.map(({ request }) => (
          <MenuItem
            key={request.email}
            onClick={() => {
              setAnchor(null)
              onRestore(request.email)
            }}
          >
            {request.email}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
