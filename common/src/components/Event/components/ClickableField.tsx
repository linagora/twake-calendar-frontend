import { Box, Typography, useTheme } from '@linagora/twake-mui'
import React from 'react'

interface ClickableFieldProps {
  icon: React.ReactNode
  text?: string
  onClick: () => void
  iconColor?: string
  children?: React.ReactNode
  ariaLabel?: string
}

export const ClickableField: React.FC<ClickableFieldProps> = ({
  icon,
  text,
  onClick,
  iconColor,
  children,
  ariaLabel
}) => {
  const theme = useTheme()

  return (
    <Box
      onClick={onClick}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel ?? text}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
      className="u-flex u-c-pointer u-bdrs-3"
      sx={{
        alignItems: children ? 'flex-start' : 'center',
        padding: '8px 12px',
        '&:hover': {
          backgroundColor: 'action.hover'
        },
        '&:focus-visible': {
          outline: `2px solid ${theme.vars.palette.primary.main}`,
          outlineOffset: '2px'
        }
      }}
    >
      <Box
        className="u-flex u-flex-items-center u-flex-justify-center u-maw-1-half u-mah-1-half"
        sx={{
          marginRight: '12px',
          color: iconColor || theme.vars.palette.text.primary,
          '& svg': {
            width: '24px',
            height: '24px'
          },
          '& img': {
            width: '24px',
            height: '24px'
          }
        }}
      >
        {icon}
      </Box>
      {children ? (
        <Box sx={{ flex: 1 }}>{children}</Box>
      ) : (
        <Typography
          sx={{
            fontSize: '14px',
            color: theme.vars.palette.text.primary,
            fontWeight: 500
          }}
        >
          {text}
        </Typography>
      )}
    </Box>
  )
}
