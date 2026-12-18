import type { ReactElement } from 'react'
import {
  Box,
  Button,
  IconButton,
  Typography,
  type SxProps,
  type Theme
} from '@linagora/twake-mui'
import { Cross, Icon } from '@linagora/twake-icons'
import { ChatConversationSkeleton } from '@linagora/twake-app-skeleton/chat'
import { visuallyHidden } from '@common/utils/visuallyHidden'
import { useI18n } from 'twake-i18n'
import {
  AVATAR_SIZE,
  AVATAR_STEP,
  DOCK_EDGE,
  type ChatRequest,
  type ChatStatus
} from './types'

export function chatPanelStyle(
  isMinimized: boolean,
  avatarIndex: number,
  status: ChatStatus
): SxProps<Theme> {
  return {
    flex: '0 0 auto',
    width: isMinimized ? AVATAR_SIZE : 'min(544px, calc(100vw - 32px))',
    maxHeight: 'calc(100dvh - 32px)',
    height: isMinimized
      ? AVATAR_SIZE
      : status === 'failed'
        ? undefined
        : 'min(560px, calc(100dvh - 32px))',
    position: isMinimized ? 'fixed' : 'relative',
    display: isMinimized && avatarIndex < 0 ? 'none' : 'flex',
    flexDirection: 'column',
    overflow: isMinimized ? 'visible' : 'hidden',
    ...(isMinimized && {
      right: DOCK_EDGE,
      bottom: DOCK_EDGE + avatarIndex * AVATAR_STEP,
      borderRadius: '50%',
      background: 'transparent',
      '&:hover .minimized-chat-close, &:focus-within .minimized-chat-close': {
        opacity: 1,
        pointerEvents: 'auto'
      }
    })
  }
}

export function ChatPanelPlaceholder({
  request,
  isMinimized,
  status,
  onClose,
  onRestore
}: {
  request: ChatRequest
  isMinimized: boolean
  status: ChatStatus
  onClose: () => void
  onRestore: () => void
}): ReactElement {
  const { t } = useI18n()
  return (
    <>
      <ChatPanelCloseButton
        isMinimized={isMinimized}
        status={status}
        onClose={onClose}
      />
      {!isMinimized && status === 'loading' && (
        <>
          <Typography role="status" sx={visuallyHidden}>
            {t('chatIntent.loading')}
          </Typography>
          <ChatConversationSkeleton
            conversationName={request.conversationName || request.email}
            data-testid="chat-conversation-skeleton"
          />
        </>
      )}
      {!isMinimized && status === 'failed' && (
        <Box className="u-p-1" role="alert">
          <Typography>{t('chatIntent.unavailable')}</Typography>
          {request.fallbackUrl && (
            <Button
              component="a"
              href={request.fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('chatIntent.openInNewTab')}
            </Button>
          )}
        </Box>
      )}
      {isMinimized && status !== 'ready' && (
        <Button
          aria-label={t('chatIntent.restore', { attendee: request.email })}
          onClick={() => onRestore()}
          variant="contained"
          sx={{
            minWidth: 0,
            width: '100%',
            height: '100%',
            borderRadius: '50%'
          }}
        >
          {request.email.charAt(0).toUpperCase()}
        </Button>
      )}
    </>
  )
}

function ChatPanelCloseButton({
  isMinimized,
  status,
  onClose
}: {
  isMinimized: boolean
  status: ChatStatus
  onClose: () => void
}): ReactElement {
  const { t } = useI18n()
  return (
    <>
      {isMinimized && (
        <IconButton
          className="minimized-chat-close"
          size="small"
          aria-label={t('actions.close')}
          onClick={() => onClose()}
          sx={{
            position: 'absolute',
            zIndex: 1,
            top: -5,
            right: -5,
            width: 22,
            height: 22,
            opacity: 0,
            pointerEvents: 'none',
            borderRadius: '50%',
            bgcolor: 'background.paper',
            boxShadow: 2,
            '&:hover': { bgcolor: 'background.default' },
            '@media (hover: none)': { opacity: 1, pointerEvents: 'auto' }
          }}
        >
          <Icon icon={Cross} size={12} />
        </IconButton>
      )}
      {!isMinimized && status !== 'ready' && (
        <Box
          className={
            status === 'failed' ? 'u-flex u-flex-justify-end u-ph-1' : undefined
          }
          sx={
            status === 'loading'
              ? {
                  // Cover the skeleton's decorative close icon with a working button.
                  position: 'absolute',
                  top: '9px',
                  right: 'clamp(8px, 2.6%, 14px)'
                }
              : undefined
          }
        >
          <IconButton
            size="small"
            aria-label={t('actions.close')}
            onClick={() => onClose()}
            sx={
              status === 'loading'
                ? {
                    width: 36,
                    height: 38,
                    bgcolor: 'background.paper',
                    '&:hover': { bgcolor: 'background.default' }
                  }
                : undefined
            }
          >
            <Icon icon={Cross} />
          </IconButton>
        </Box>
      )}
    </>
  )
}
