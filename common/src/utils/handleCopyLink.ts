import { Dispatch, SetStateAction } from 'react'

// Embedded in Twake Space, dialogs are drawn in the overlay frame while this
// code runs in the calendar frame. Only the frame that was clicked has the
// focus, and the browser refuses a write from any other one.
export function clipboardOf(element: Element): Clipboard {
  return (element.ownerDocument.defaultView ?? window).navigator.clipboard
}

export function handleCopyLink(
  url: URL,
  setCopySnackbarOpen: Dispatch<SetStateAction<boolean>>,
  clicked: Element
): void {
  void clipboardOf(clicked)
    .writeText(url.href)
    .then(() => setCopySnackbarOpen(true))
    .catch(err => console.error('Failed to copy booking link:', err))
}

/**
 * Copies text resolved asynchronously while preserving the user activation on
 * Safari/Chrome by passing a Promise into ClipboardItem when supported.
 */
export async function writeAsyncTextToClipboard(
  clicked: Element,
  getText: () => Promise<string>
): Promise<void> {
  const win = clicked.ownerDocument.defaultView ?? window
  const clipboard = win.navigator.clipboard
  const ClipboardItemCtor =
    (win as Window & { ClipboardItem?: typeof ClipboardItem }).ClipboardItem ??
    globalThis.ClipboardItem

  if (ClipboardItemCtor && typeof clipboard.write === 'function') {
    const textPromise = getText()
    const item = new ClipboardItemCtor({
      'text/plain': textPromise.then(
        text => new Blob([text], { type: 'text/plain' })
      )
    })
    await Promise.all([clipboard.write([item]), textPromise])
    return
  }

  const text = await getText()
  await clipboard.writeText(text)
}
