import { ResponsiveDialog } from '@common/components/Dialog'
import * as dynamicPosition from '@common/components/Dialog/useDynamicPosition'
import { Button, TextField, TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import React from 'react'

vi.mock('twake-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))

describe('ResponsiveDialog', () => {
  const mockOnClose = vi.fn()
  const mockOnExpandToggle = vi.fn()

  const renderWithTheme = (ui: React.ReactElement) => {
    return render(<TwakeMuiThemeProvider>{ui}</TwakeMuiThemeProvider>)
  }

  beforeEach(() => {
    mockOnClose.mockClear()
    mockOnExpandToggle.mockClear()
  })

  it('renders in normal mode by default', () => {
    renderWithTheme(
      <ResponsiveDialog open={true} onClose={mockOnClose} title="Test Dialog">
        <TextField label="Name" />
      </ResponsiveDialog>
    )

    expect(screen.getByText('Test Dialog')).toBeInTheDocument()
    expect(screen.getByLabelText(/name/i)).toBeInTheDocument()
  })

  it.each([
    { edge: 'top', top: 120, left: 280 },
    { edge: 'bottom', bottom: 120, left: 280 }
  ])(
    'makes the full viewport height between insets available to $edge-anchored dialogs',
    anchor => {
      const position = vi
        .spyOn(dynamicPosition, 'default')
        .mockReturnValue(anchor)

      try {
        renderWithTheme(
          <ResponsiveDialog
            open={true}
            onClose={mockOnClose}
            title="Edit event"
            dynamicPositioning
          >
            <div>Event details</div>
          </ResponsiveDialog>
        )

        expect(screen.getByRole('dialog', { name: 'Edit event' })).toHaveStyle({
          top: '70px',
          'max-height': `${window.innerHeight - 70 - 28}px`
        })
      } finally {
        position.mockRestore()
      }
    }
  )

  it('renders title in normal mode', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="My Title"
        isExpanded={false}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('My Title')).toBeInTheDocument()
    expect(
      screen.queryByLabelText('eventPreview.showLess')
    ).not.toBeInTheDocument()
  })

  it('renders back arrow in extended mode', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="My Title"
        isExpanded={true}
        onExpandToggle={mockOnExpandToggle}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByLabelText('eventPreview.showLess')).toBeInTheDocument()
  })

  it('keeps the title as the name of the expanded dialog (#1713)', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="My Title"
        isExpanded={true}
        onExpandToggle={mockOnExpandToggle}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByRole('dialog', { name: 'My Title' })).toBeInTheDocument()
  })

  it('names the dialog after its title only, not its header buttons', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="My Title"
        onExpandToggle={mockOnExpandToggle}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByRole('dialog', { name: 'My Title' })).toBeInTheDocument()
  })

  it('keeps the header buttons out of the title heading (#1787)', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="My Title"
        onExpandToggle={mockOnExpandToggle}
        headerRightAction={<button>Export</button>}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    const heading = screen.getByRole('heading', { level: 2 })
    expect(heading).toHaveAccessibleName('My Title')
    expect(heading.querySelector('button')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'tooltip.expand' })
    ).toBeInTheDocument()
  })

  it('renders no heading without a text title (#1787)', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title=""
        ariaLabel="Weekly sync"
        showHeaderActions={false}
        headerRightAction={<button>Export</button>}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(
      screen.getByRole('dialog', { name: 'Weekly sync' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })

  it('calls onExpandToggle when back arrow is clicked', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        isExpanded={true}
        onExpandToggle={mockOnExpandToggle}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    const backButton = screen.getByLabelText('eventPreview.showLess')
    fireEvent.click(backButton)

    expect(mockOnExpandToggle).toHaveBeenCalledTimes(1)
  })

  it('renders actions when provided', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        actions={<Button>Custom Action</Button>}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Custom Action')).toBeInTheDocument()
  })

  it('does not render actions when not provided', () => {
    const { container } = renderWithTheme(
      <ResponsiveDialog open={true} onClose={mockOnClose} title="Test">
        <div>Content</div>
      </ResponsiveDialog>
    )

    const dialogActions = container.querySelector('.MuiDialogActions-root')
    expect(dialogActions).not.toBeInTheDocument()
  })

  it('calls onClose when backdrop is clicked', () => {
    renderWithTheme(
      <ResponsiveDialog open={true} onClose={mockOnClose} title="Test">
        <div>Content</div>
      </ResponsiveDialog>
    )

    const backdrop = document.querySelector('.MuiBackdrop-root')
    if (backdrop) {
      fireEvent.click(backdrop)
    }

    expect(mockOnClose).toHaveBeenCalled()
  })

  it('applies custom normalMaxWidth', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        normalMaxWidth="800px"
      >
        <div>Normal Width Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Normal Width Content')).toBeInTheDocument()
  })

  it('wraps children in Stack component', () => {
    renderWithTheme(
      <ResponsiveDialog open={true} onClose={mockOnClose} title="Test">
        <TextField label="Field 1" />
        <TextField label="Field 2" />
      </ResponsiveDialog>
    )

    expect(screen.getByLabelText('Field 1')).toBeInTheDocument()
    expect(screen.getByLabelText('Field 2')).toBeInTheDocument()
  })

  it('uses correct spacing in normal mode', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        isExpanded={false}
        normalSpacing={2}
      >
        <div>Normal Spacing Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Normal Spacing Content')).toBeInTheDocument()
  })

  it('uses correct spacing in extended mode', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        isExpanded={true}
        expandedSpacing={3}
      >
        <div>Extended Spacing Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Extended Spacing Content')).toBeInTheDocument()
  })

  it('applies contentSx custom styles', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        contentSx={{ padding: 4 }}
      >
        <div>Custom Styled Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Custom Styled Content')).toBeInTheDocument()
  })

  it('applies titleSx custom styles', () => {
    const { container } = renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        titleSx={{ color: 'red' }}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    const title = screen.getByText('Test')
    expect(title).toBeInTheDocument()
  })

  it('shows dividers when dividers prop is true', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        dividers={true}
      >
        <div>Content with Dividers</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Content with Dividers')).toBeInTheDocument()
  })

  it('does not show back arrow when onExpandToggle is not provided', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test Title"
        isExpanded={true}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(
      screen.queryByLabelText('eventPreview.showLess')
    ).not.toBeInTheDocument()
    expect(screen.getByText('Test Title')).toBeInTheDocument()
  })

  it('accepts custom headerHeight', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        isExpanded={true}
        headerHeight="70px"
      >
        <div>Custom Header Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Custom Header Content')).toBeInTheDocument()
  })

  it('renders with custom expandedContentMaxWidth', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        isExpanded={true}
        expandedContentMaxWidth="1200px"
      >
        <div>Wide Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Wide Content')).toBeInTheDocument()
  })

  it('does not render dialog content when open is false', () => {
    renderWithTheme(
      <ResponsiveDialog open={false} onClose={mockOnClose} title="Test">
        <div>Test Content</div>
      </ResponsiveDialog>
    )

    expect(screen.queryByText('Test Content')).not.toBeInTheDocument()
  })

  it('renders correctly in extended mode', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        isExpanded={true}
        onExpandToggle={mockOnExpandToggle}
      >
        <div>Extended Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Extended Content')).toBeInTheDocument()
    expect(screen.getByLabelText('eventPreview.showLess')).toBeInTheDocument()
  })

  it('renders expand and close icons in normal mode when showHeaderActions is true', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        isExpanded={false}
        onExpandToggle={mockOnExpandToggle}
        showHeaderActions={true}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByLabelText('tooltip.expand')).toBeInTheDocument()
    expect(screen.getByLabelText('actions.close')).toBeInTheDocument()
  })

  it('does not render header icons when showHeaderActions is false', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test Title"
        isExpanded={false}
        onExpandToggle={mockOnExpandToggle}
        showHeaderActions={false}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(screen.queryByLabelText('tooltip.expand')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('actions.close')).not.toBeInTheDocument()
    expect(screen.getByText('Test Title')).toBeInTheDocument()
  })

  it('calls onClose when close icon is clicked', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        isExpanded={false}
        showHeaderActions={true}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    const closeButton = screen.getByLabelText('actions.close')
    fireEvent.click(closeButton)

    expect(mockOnClose).toHaveBeenCalledTimes(1)
  })

  it('calls onExpandToggle when expand icon is clicked', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        isExpanded={false}
        onExpandToggle={mockOnExpandToggle}
        showHeaderActions={true}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    const expandButton = screen.getByLabelText('tooltip.expand')
    fireEvent.click(expandButton)

    expect(mockOnExpandToggle).toHaveBeenCalledTimes(1)
  })

  it('renders headerRightAction when showHeaderActions is false', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        showHeaderActions={false}
        headerRightAction={<button>Custom Right Action</button>}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Custom Right Action')).toBeInTheDocument()
    expect(screen.queryByLabelText('actions.close')).not.toBeInTheDocument()
  })

  it('renders headerRightAction in desktop expanded mode', () => {
    renderWithTheme(
      <ResponsiveDialog
        open={true}
        onClose={mockOnClose}
        title="Test"
        isExpanded={true}
        onExpandToggle={mockOnExpandToggle}
        headerRightAction={<button>Custom Right Action</button>}
      >
        <div>Content</div>
      </ResponsiveDialog>
    )

    expect(screen.getByText('Custom Right Action')).toBeInTheDocument()
    expect(screen.getByLabelText('eventPreview.showLess')).toBeInTheDocument()
  })

  describe('dragging (#1805)', () => {
    const paperOf = (title: string): HTMLElement =>
      screen.getByText(title).closest('.MuiDialog-paper') as HTMLElement

    const titleOf = (title: string): HTMLElement =>
      screen.getByText(title).closest('.draggable-dialog-title') as HTMLElement

    // jsdom has no PointerEvent, whose coordinates come from MouseEvent anyway
    const pointer = (
      type: string,
      element: HTMLElement,
      init: MouseEventInit = {}
    ): void => {
      fireEvent(element, new MouseEvent(type, { bubbles: true, ...init }))
    }

    const press = (element: HTMLElement): void => {
      pointer('pointerdown', element, {
        buttons: 1,
        clientX: 100,
        clientY: 100
      })
    }

    const moveTo = (
      element: HTMLElement,
      clientX: number,
      buttons = 1
    ): void => {
      pointer('pointermove', element, { buttons, clientX, clientY: 120 })
    }

    beforeEach(() => {
      HTMLElement.prototype.setPointerCapture = vi.fn()
    })

    const renderNestedDialogs = (): void => {
      renderWithTheme(
        <ResponsiveDialog
          open={true}
          onClose={mockOnClose}
          title="Outer"
          draggable
          actions={
            <ResponsiveDialog
              open={true}
              onClose={mockOnClose}
              title="Inner"
              draggable
            >
              <div>Inner content</div>
            </ResponsiveDialog>
          }
        >
          <div>Outer content</div>
        </ResponsiveDialog>
      )
    }

    it('moves only the dialog whose title is dragged', () => {
      renderNestedDialogs()
      const inner = paperOf('Inner')
      const outer = paperOf('Outer')

      press(titleOf('Inner'))
      moveTo(inner, 150)
      pointer('pointerup', inner)

      expect(inner.style.transform).toBe('translate(50px, 20px)')
      expect(outer.style.transform).toBe('')
      expect(HTMLElement.prototype.setPointerCapture).toHaveBeenCalledTimes(1)
    })

    it('stops following the cursor after the release', () => {
      renderNestedDialogs()
      const inner = paperOf('Inner')

      press(titleOf('Inner'))
      moveTo(inner, 150)
      pointer('pointerup', inner)
      moveTo(inner, 300, 0)

      expect(inner.style.transform).toBe('translate(50px, 20px)')
    })

    it.each([
      ['no button is pressed anymore', (p: HTMLElement) => moveTo(p, 200, 0)],
      [
        'the pointer is cancelled',
        (p: HTMLElement) => pointer('pointercancel', p)
      ],
      [
        'the pointer capture is lost',
        (p: HTMLElement) => pointer('lostpointercapture', p)
      ]
    ])('stops dragging when %s', (_, interrupt) => {
      renderNestedDialogs()
      const inner = paperOf('Inner')

      press(titleOf('Inner'))
      moveTo(inner, 150)
      interrupt(inner)
      moveTo(inner, 300)

      expect(inner.style.transform).toBe('translate(50px, 20px)')
    })

    it('keeps its dragged place while it closes', () => {
      const dialog = (open: boolean): React.JSX.Element => (
        <TwakeMuiThemeProvider>
          <ResponsiveDialog
            open={open}
            onClose={mockOnClose}
            title="Moved"
            draggable
          >
            <div>Content</div>
          </ResponsiveDialog>
        </TwakeMuiThemeProvider>
      )
      const { rerender } = render(dialog(true))
      const paper = paperOf('Moved')

      press(titleOf('Moved'))
      moveTo(paper, 150)
      pointer('pointerup', paper)
      rerender(dialog(false))

      expect(paper.style.transform).toBe('translate(50px, 20px)')
    })
  })

  describe('fullscreen-view body class', () => {
    const expandableDialog = (props: {
      open: boolean
      isExpanded: boolean
    }) => (
      <TwakeMuiThemeProvider>
        <ResponsiveDialog
          onClose={mockOnClose}
          title="Test"
          onExpandToggle={mockOnExpandToggle}
          {...props}
        >
          <div>Content</div>
        </ResponsiveDialog>
      </TwakeMuiThemeProvider>
    )

    afterEach(() => {
      document.body.classList.remove('fullscreen-view')
    })

    it('is set while the dialog is expanded', () => {
      render(expandableDialog({ open: true, isExpanded: true }))

      expect(document.body).toHaveClass('fullscreen-view')
    })

    it('is released when the dialog collapses', () => {
      const { rerender } = render(
        expandableDialog({ open: true, isExpanded: true })
      )

      rerender(expandableDialog({ open: true, isExpanded: false }))

      expect(document.body).not.toHaveClass('fullscreen-view')
    })

    it('is released when the expanded dialog is unmounted', () => {
      const { unmount } = render(
        expandableDialog({ open: true, isExpanded: true })
      )

      unmount()

      expect(document.body).not.toHaveClass('fullscreen-view')
    })

    it('is not set by a closed dialog left expanded', () => {
      render(expandableDialog({ open: false, isExpanded: true }))

      expect(document.body).not.toHaveClass('fullscreen-view')
    })

    it('is not dropped by a collapsed dialog mounting alongside', () => {
      render(expandableDialog({ open: true, isExpanded: true }))
      render(expandableDialog({ open: true, isExpanded: false }))

      expect(document.body).toHaveClass('fullscreen-view')
    })

    it('is kept while another expanded dialog remains when one is unmounted', () => {
      render(expandableDialog({ open: true, isExpanded: true }))
      const { unmount } = render(
        expandableDialog({ open: true, isExpanded: true })
      )

      unmount()

      expect(document.body).toHaveClass('fullscreen-view')
    })

    it('is kept while another expanded dialog remains when one collapses', () => {
      render(expandableDialog({ open: true, isExpanded: true }))
      const { rerender } = render(
        expandableDialog({ open: true, isExpanded: true })
      )

      rerender(expandableDialog({ open: true, isExpanded: false }))

      expect(document.body).toHaveClass('fullscreen-view')
    })

    it('is released once every expanded dialog is gone', () => {
      const first = render(expandableDialog({ open: true, isExpanded: true }))
      const second = render(expandableDialog({ open: true, isExpanded: true }))

      second.unmount()
      first.rerender(expandableDialog({ open: true, isExpanded: false }))

      expect(document.body).not.toHaveClass('fullscreen-view')
    })
  })
  it('closes where it stands when closing clears its anchor', async () => {
    const position = vi
      .spyOn(dynamicPosition, 'default')
      .mockReturnValue({ top: 120, left: 280 })
    // The calendar closes the new event form by clearing its anchor, which
    // turns the dynamic positioning off in the same render
    const dialog = (open: boolean): React.JSX.Element => (
      <TwakeMuiThemeProvider>
        <ResponsiveDialog
          open={open}
          onClose={mockOnClose}
          title="New event"
          dynamicPositioning={open}
        >
          <div>Event details</div>
        </ResponsiveDialog>
      </TwakeMuiThemeProvider>
    )

    try {
      const { rerender } = render(dialog(true))
      const paper = screen.getByRole('dialog', { name: 'New event' })
      expect(paper).toHaveStyle({ left: '280px' })

      rerender(dialog(false))

      // No fade out from the centre of the screen: it leaves at once
      await waitFor(() => expect(paper).not.toBeInTheDocument(), {
        timeout: 100
      })
    } finally {
      position.mockRestore()
    }
  })

  it('takes the focus and closes on Escape while its position is pending', () => {
    // Positions come from an animation frame: the dialog opens without one
    const position = vi.spyOn(dynamicPosition, 'default').mockReturnValue(null)

    try {
      renderWithTheme(
        <ResponsiveDialog
          open={true}
          onClose={mockOnClose}
          title="Event preview"
          dynamicPositioning
        >
          <div>Event details</div>
        </ResponsiveDialog>
      )

      const dialog = screen.getByRole('dialog', { name: 'Event preview' })
      // A paper with hidden visibility cannot take the focus in a browser
      expect(dialog).not.toHaveStyle({ visibility: 'hidden' })
      expect(dialog).toHaveFocus()

      fireEvent.keyDown(dialog, { key: 'Escape' })

      expect(mockOnClose).toHaveBeenCalledTimes(1)
    } finally {
      position.mockRestore()
    }
  })
})
