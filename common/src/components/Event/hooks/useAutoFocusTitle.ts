import React, { useEffect, useRef } from 'react'

// Effects that auto-focus the title input must not run in the test environment
// because jsdom has no layout engine and focus() calls produce false positives.
const isNotTestEnv = process.env.NODE_ENV !== 'test'

// A field or a menu: not the container the dialog focuses itself on opening
// (tabindex -1), nor the body
function isUserFocusTarget(element: Element | null): boolean {
  return (
    element instanceof HTMLElement &&
    element !== document.body &&
    (element.tabIndex >= 0 ||
      element.closest('[role="menu"], [role="listbox"]') !== null)
  )
}

// Focuses the title later, unless the user has put the focus elsewhere in the
// meantime (a menu opened right after the form): the title would take it from them
function focusTitleLater(
  titleInputRef: React.RefObject<HTMLInputElement | null>,
  delay: number
): () => void {
  const focusedBefore = document.activeElement
  const timer = setTimeout(() => {
    const focused = document.activeElement
    const userMovedFocus =
      focused !== focusedBefore && isUserFocusTarget(focused)
    if (!userMovedFocus) titleInputRef.current?.focus()
  }, delay)
  return (): void => clearTimeout(timer)
}

export const useFocusTitleOnOpen = (
  isOpen: boolean,
  eventId: string | null | undefined,
  titleInputRef: React.RefObject<HTMLInputElement | null>
): void => {
  useEffect(() => {
    const isNewEventOpen = isOpen && !eventId
    if (!isNewEventOpen || !isNotTestEnv) return
    return focusTitleLater(titleInputRef, 100)
  }, [isOpen, eventId, titleInputRef])
}

function useFocusTitleOnToggle(
  isOpen: boolean,
  showMore: boolean,
  titleInputRef: React.RefObject<HTMLInputElement | null>
): void {
  const prevShowMoreRef = useRef<boolean | undefined>(undefined)

  useEffect(() => {
    const isFirstRender = prevShowMoreRef.current === undefined
    const hasChanged = prevShowMoreRef.current !== showMore
    prevShowMoreRef.current = showMore

    const shouldFocusOnToggle =
      !isFirstRender && isOpen && isNotTestEnv && hasChanged
    if (!shouldFocusOnToggle) return
    return focusTitleLater(titleInputRef, 150)
  }, [showMore, isOpen, titleInputRef])
}

export const useAutoFocusTitle = ({
  isOpen,
  eventId,
  titleInputRef,
  showMore
}: {
  isOpen: boolean
  eventId?: string | null
  titleInputRef: React.RefObject<HTMLInputElement | null>
  showMore: boolean
}): void => {
  useFocusTitleOnOpen(isOpen, eventId, titleInputRef)
  useFocusTitleOnToggle(isOpen, showMore, titleInputRef)
}
