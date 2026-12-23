import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { FinderActionsHost } from './FindMeetingSlot'

/**
 * What the update dialog changes while the meeting slot finder is open: the
 * title, a back button and the footer, which the finder fills through a host
 * element. Holds the open state and the host with useState, and closes the
 * finder when the dialog closes, so a search never outlives the dialog it was
 * opened in.
 * Used by EventUpdateModal.
 */
export function useFinderDialog(
  open: boolean,
  normal: { title: string; actions: ReactNode },
  event: { uid: string; typeOfAction?: 'solo' | 'all' }
): {
  dialogProps: {
    title: string
    onBack: (() => void) | undefined
    backLabel: string
    actions: ReactNode
  }
  formProps: {
    finderOpen: boolean
    onFinderOpenChange: (open: boolean) => void
    finderActionsHost: HTMLElement | null
    finderEventUid: string | null
  }
} {
  const { t } = useI18n()
  const [isFinding, setIsFinding] = useState(false)
  const [actionsHost, setActionsHost] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) setIsFinding(false)
  }, [open])

  return {
    dialogProps: {
      title: isFinding ? t('findSlot.title') : normal.title,
      onBack: isFinding ? (): void => setIsFinding(false) : undefined,
      backLabel: t('findSlot.back'),
      actions: isFinding ? (
        <FinderActionsHost hostRef={setActionsHost} />
      ) : (
        normal.actions
      )
    },
    formProps: {
      finderOpen: isFinding,
      onFinderOpenChange: setIsFinding,
      finderActionsHost: actionsHost,
      // A single occurrence is searched without excluding the whole series
      finderEventUid: event.typeOfAction === 'solo' ? null : event.uid
    }
  }
}
