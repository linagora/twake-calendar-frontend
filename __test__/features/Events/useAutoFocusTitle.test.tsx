import { Dialog, TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { act, render, renderHook } from '@testing-library/react'
import { useRef, type RefObject } from 'react'

// The hook skips its timers under NODE_ENV=test: load it as the app does
async function loadHook(): Promise<
  typeof import('@common/components/Event/hooks/useAutoFocusTitle')
> {
  vi.stubEnv('NODE_ENV', 'development')
  vi.resetModules()
  return import('@common/components/Event/hooks/useAutoFocusTitle')
}

// Opens the form of a new event (eventId null) or of an existing one, with the
// title and another field in the page
async function openForm(eventId: string | null): Promise<{
  titleInputRef: RefObject<HTMLInputElement>
  otherField: HTMLButtonElement
  expand: () => void
}> {
  const { useAutoFocusTitle } = await loadHook()
  const title = document.createElement('input')
  const otherField = document.createElement('button')
  document.body.append(title, otherField)
  const titleInputRef = { current: title }
  const { rerender } = renderHook(
    ({ showMore }) =>
      useAutoFocusTitle({ isOpen: true, eventId, titleInputRef, showMore }),
    { initialProps: { showMore: false } }
  )
  return {
    titleInputRef,
    otherField,
    expand: () => rerender({ showMore: true })
  }
}

describe('useAutoFocusTitle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    document.body.innerHTML = ''
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('focuses the title of a new event once the form is expanded', async () => {
    const { titleInputRef, expand } = await openForm('e1')

    expand()
    vi.advanceTimersByTime(200)

    expect(document.activeElement).toBe(titleInputRef.current)
  })

  it('leaves the focus where the user put it after expanding the form', async () => {
    const { otherField, expand } = await openForm('e1')

    expand()
    otherField.focus()
    vi.advanceTimersByTime(200)

    expect(document.activeElement).toBe(otherField)
  })

  it('still focuses the title when the expand button that had the focus goes away', async () => {
    const {
      titleInputRef,
      otherField: expandButton,
      expand
    } = await openForm('e1')
    expandButton.focus()

    expand()
    expandButton.remove()
    vi.advanceTimersByTime(200)

    expect(document.activeElement).toBe(titleInputRef.current)
  })

  it('leaves the focus where the user put it after opening a new event', async () => {
    const { otherField } = await openForm(null)

    otherField.focus()
    vi.advanceTimersByTime(200)

    expect(document.activeElement).toBe(otherField)
  })

  it('leaves the focus on a menu the user opened after opening a new event', async () => {
    await openForm(null)
    const menu = document.createElement('ul')
    menu.setAttribute('role', 'menu')
    menu.tabIndex = -1
    document.body.append(menu)

    menu.focus()
    vi.advanceTimersByTime(200)

    expect(document.activeElement).toBe(menu)
  })

  it('focuses the title of a new event opened in a dialog, which takes the focus first', async () => {
    const { useAutoFocusTitle } = await loadHook()
    const opener = document.createElement('button')
    document.body.append(opener)
    opener.focus()
    const Form = ({ showMore }: { showMore: boolean }): JSX.Element => {
      const titleInputRef = useRef<HTMLInputElement>(null)
      useAutoFocusTitle({
        isOpen: true,
        eventId: null,
        titleInputRef,
        showMore
      })
      return <input data-testid="title" ref={titleInputRef} />
    }
    const inDialog = (showMore: boolean): JSX.Element => (
      <TwakeMuiThemeProvider>
        <Dialog open>
          <Form showMore={showMore} />
        </Dialog>
      </TwakeMuiThemeProvider>
    )

    const { getByTestId, rerender } = render(inDialog(false))
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(document.activeElement).toBe(getByTestId('title'))

    rerender(inDialog(true))
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(document.activeElement).toBe(getByTestId('title'))
  })
})
