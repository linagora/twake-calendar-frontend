import { Box, Button, radius } from '@linagora/twake-mui'
import React, { useEffect, useRef } from 'react'
import { useI18n } from 'twake-i18n'

export type MonthSelectorProps = {
  currentDate: Date
  onMonthChange: (monthIndex: number) => void
}

export const MonthSelector: React.FC<MonthSelectorProps> = ({
  currentDate,
  onMonthChange
}) => {
  const { t } = useI18n()
  const monthScrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = monthScrollRef.current
    if (!container) return
    const selectedIndex = currentDate.getMonth()
    const button = container.children[selectedIndex] as HTMLElement | undefined
    if (button) {
      button.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center'
      })
    }
  }, [currentDate])

  return (
    <Box
      ref={monthScrollRef}
      className="u-ph-1 u-pv-half"
      sx={{
        display: 'flex',
        overflowX: 'auto',
        gap: 2,
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': { display: 'none' },
        backgroundColor: 'background.paper',
        minHeight: '48px'
      }}
    >
      {Array.from({ length: 12 }).map((_, i) => {
        const isSelected = currentDate.getMonth() === i
        return (
          <Button
            key={i}
            size="medium"
            variant={isSelected ? 'contained' : 'outlined'}
            color={isSelected ? 'primary' : 'secondary'}
            aria-pressed={isSelected}
            sx={{
              borderRadius: radius.md
            }}
            onClick={() => onMonthChange(i)}
          >
            {t(`months.short.${i}`)}
          </Button>
        )
      })}
    </Box>
  )
}
