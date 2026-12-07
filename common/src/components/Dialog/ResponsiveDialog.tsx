import {
  Box,
  DialogActions,
  DialogContent,
  DialogContentProps,
  DialogProps,
  DialogTitle,
  DialogTitleProps,
  IconButton,
  Paper,
  PaperProps,
  Stack,
  SxProps,
  Theme,
  Typography,
  useMediaQuery,
  useTheme
} from '@linagora/twake-mui'
import { Dialog } from '@common/ds/Dialog/Dialog'
import Tooltip from '@common/components/Tooltip'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CloseIcon from '@mui/icons-material/Close'
import OpenInFullIcon from '@mui/icons-material/OpenInFull'
import React, {
  ReactNode,
  useContext,
  useId,
  useMemo,
  useRef,
  useState
} from 'react'
import { useI18n } from 'twake-i18n'
import { DialogFileDropProvider, useDialogFileDropArea } from './DialogFileDrop'
import useDynamicPosition, {
  DIALOG_BOTTOM_INSET,
  getDialogTopInset
} from './useDynamicPosition'

const visuallyHidden: SxProps<Theme> = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap'
}

/** Open expanded dialogs sharing the fullscreen-view body class. */
let expandedDialogCount = 0

/**
 * ResponsiveDialog - A reusable dialog component that can switch between normal and expanded modes
 *
 * Features:
 * - Normal mode: Dialog with customizable max-width (default 570px)
 * - Expanded mode: Full height dialog (excluding app header) with centered content container
 * - Fully customizable with sx props for Dialog, DialogTitle, and DialogContent
 * - Preserves app header visibility in expanded mode
 *
 * @example
 * ```tsx
 * <ResponsiveDialog
 *   open={open}
 *   onClose={handleClose}
 *   title="My Dialog"
 *   isExpanded={showMore}
 *   actions={<Button onClick={handleSave}>Save</Button>}
 *   contentSx={{ padding: 3 }}
 * >
 *   <TextField label="Name" />
 * </ResponsiveDialog>
 * ```
 */
interface ResponsiveDialogProps extends Omit<
  DialogProps,
  'maxWidth' | 'title'
> {
  /** Whether the dialog is open */
  open: boolean
  /** Callback fired when the dialog should be closed */
  onClose: () => void
  /** Dialog title - can be string or custom ReactNode */
  title: string | ReactNode
  /** Dialog content - form fields, text, etc. */
  children: ReactNode
  /** Optional actions rendered in DialogActions (buttons, etc.) */
  actions?: ReactNode
  /** Toggle between normal and expanded (fullscreen) mode */
  isExpanded?: boolean
  /** Callback when expand/collapse button is clicked (required if using isExpanded) */
  onExpandToggle?: () => void
  /** Max width in normal mode (default: "570px") */
  normalMaxWidth?: string
  /** Max width of content container in expanded mode (default: "990px") */
  expandedContentMaxWidth?: string
  /** Height of app header to preserve visibility (default: "90px") */
  headerHeight?: string
  /** Spacing between children in normal mode (default: 2 = 16px) */
  normalSpacing?: number
  /** Spacing between children in expanded mode (default: 2 = 16px) */
  expandedSpacing?: number
  /** Custom styles for DialogContent - merged with base styles */
  contentSx?: SxProps<Theme>
  /** Custom styles for DialogTitle */
  titleSx?: SxProps<Theme>
  /** Additional props for DialogContent (excluding sx) */
  dialogContentProps?: Omit<DialogContentProps, 'sx'>
  /** Additional props for DialogTitle (excluding sx) */
  dialogTitleProps?: Omit<DialogTitleProps, 'sx'>
  /** Whether to display dividers between title/content/actions */
  dividers?: boolean
  /** Whether to show header action icons (expand/close) in normal mode (default: true) */
  showHeaderActions?: boolean
  /** Whether to add border-top to DialogActions */
  actionsBorderTop?: boolean
  /** Justify content alignment for DialogActions */
  actionsJustifyContent?: 'flex-start' | 'center' | 'flex-end' | 'space-between'
  expandText?: string
  draggable?: boolean
  /** Element to align the dialog next to (e.g. event chip) */
  anchorEl?: HTMLElement | null
  /** Names the dialog when its title is no name for it, e.g. tabs */
  ariaLabel?: string
  /** Enable dynamic positioning relative to anchor element (default: false) */
  dynamicPositioning?: boolean
  /** Optional action element rendered on the right side of header title bar next to header action icons */
  headerRightAction?: ReactNode
}

// Context is the only channel that works here: @linagora/twake-mui's Dialog
// does not forward PaperProps to PaperComponent, and the linter forbids
// writing/passing refs during render. Context is set by ResponsiveDialog and
// read by DraggablePaper without any of those constraints.
interface DragContextValue {
  isDraggable: boolean
  isExpanded: boolean
}

const DragContext = React.createContext<DragContextValue>({
  isDraggable: false,
  isExpanded: false
})

// Stable module-level component — never recreated, so MUI never unmounts the Paper.
const DraggablePaper = React.forwardRef<HTMLDivElement, PaperProps>(
  function DraggablePaper(props, forwardedRef) {
    const { isDraggable, isExpanded } = useContext(DragContext)
    const pos = React.useRef({ x: 0, y: 0 })
    const origin = React.useRef<{ mx: number; my: number } | null>(null)
    const el = React.useRef<HTMLDivElement>(null)

    // Merge MUI's forwarded ref (needed for Dialog transitions) with local ref.
    React.useImperativeHandle(forwardedRef, () => el.current as HTMLDivElement)

    // Reset transform when entering expanded mode so the dialog re-centres.
    // A closing dialog keeps its place while it fades out: the paper unmounts
    // once closed, and opens again at its initial position.
    React.useEffect(() => {
      if (isExpanded) {
        pos.current = { x: 0, y: 0 }
        origin.current = null
        if (el.current) el.current.style.transform = ''
      }
    }, [isExpanded])

    const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
      if (!isDraggable) return
      const target = e.target as HTMLElement
      // React events bubble through portals: a dialog opened from this one's
      // subtree reaches this handler, but its title is not in this Paper.
      const title = target.closest('.draggable-dialog-title')
      if (!title || !el.current?.contains(title)) return
      if (target.closest('button')) return

      // Re-sync pos with reality if useDynamicPosition cleared the transform
      if (!el.current?.style.transform) {
        pos.current = { x: 0, y: 0 }
      }

      origin.current = {
        mx: e.clientX - pos.current.x,
        my: e.clientY - pos.current.y
      }
      el.current?.setPointerCapture(e.pointerId)
    }

    const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
      if (!origin.current || !el.current) return
      // No button pressed: the release was missed, never follow the cursor.
      if (e.buttons === 0) {
        origin.current = null
        return
      }
      pos.current = {
        x: e.clientX - origin.current.mx,
        y: e.clientY - origin.current.my
      }
      el.current.style.transform = `translate(${pos.current.x}px, ${pos.current.y}px)`
    }

    const stopDragging = (): void => {
      origin.current = null
    }

    return (
      <Paper
        {...props}
        ref={el}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onLostPointerCapture={stopDragging}
      />
    )
  }
)

function ResponsiveDialog({
  open,
  onClose,
  title,
  children,
  actions,
  isExpanded = false,
  onExpandToggle,
  normalMaxWidth = '570px',
  expandedContentMaxWidth = '990px',
  headerHeight = '70px',
  normalSpacing = 2,
  expandedSpacing = 2,
  contentSx,
  titleSx,
  dialogContentProps,
  dialogTitleProps,
  dividers = false,
  showHeaderActions = true,
  actionsBorderTop = false,
  actionsJustifyContent = 'flex-end',
  sx,
  expandText,
  draggable = false,
  anchorEl,
  dynamicPositioning = false,
  headerRightAction,
  ariaLabel,
  ...otherDialogProps
}: ResponsiveDialogProps): React.JSX.Element {
  const { t } = useI18n()
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'))

  const uid = useId()
  const titleId = `responsive-dialog-title-${uid}`
  // Names the dialog: the title only, without the header buttons
  const titleTextId = `${titleId}-text`
  const showsBackButton = isExpanded && !!onExpandToggle && !isMobile

  const isDraggable = draggable && !isMobile && !isExpanded

  const dragContextValue = useMemo<DragContextValue>(
    () => ({ isDraggable, isExpanded }),
    [isDraggable, isExpanded]
  )

  const position = useDynamicPosition({
    open,
    isExpanded,
    isMobile,
    dynamicPositioning,
    anchorEl,
    headerHeight,
    dialogId: titleId
  })

  // Keep the initial vertical anchor for this open session, even if the event chip moves.
  const [lockedPosition, setLockedPosition] = useState<{
    top?: number
    bottom?: number
    left: number
  } | null>(null)

  React.useEffect(() => {
    if (!open) {
      setLockedPosition(null)
    }
  }, [open])

  React.useEffect(() => {
    if (open && position && !lockedPosition) {
      setLockedPosition(position)
    }
  }, [open, position, lockedPosition])

  const wantsDynamic = !isExpanded && !isMobile && Boolean(dynamicPositioning)
  // Some callers close the dialog by clearing its anchor, which also turns
  // the dynamic positioning off: a closing dialog keeps the layout it had
  // open, instead of fading out from the centre of the screen.
  const [openedDynamic, setOpenedDynamic] = useState(wantsDynamic)
  if (open && openedDynamic !== wantsDynamic) {
    setOpenedDynamic(wantsDynamic)
  }
  const isDynamic = open ? wantsDynamic : openedDynamic
  const anchoredPosition = isDynamic ? lockedPosition : null
  const isPendingPosition = isDynamic && !anchoredPosition
  const hideBackdrop = isExpanded || isPendingPosition

  const topInset = getDialogTopInset(headerHeight)
  const availableHeight = `100dvh - ${topInset + DIALOG_BOTTOM_INSET}px`
  const preferredOffset =
    anchoredPosition?.bottom === undefined
      ? `${(anchoredPosition?.top ?? topInset) - topInset}px`
      : `calc(100dvh - ${topInset + anchoredPosition.bottom}px - 100%)`
  // Translate from the top inset. The percentages in translate refer to the
  // paper's own height, so the bounds adjust when the form grows.
  const anchoredPaperSx = anchoredPosition
    ? {
        position: 'fixed' as const,
        left: `${anchoredPosition.left}px`,
        top: `${topInset}px`,
        maxHeight: `calc(${availableHeight})`,
        translate: `0 clamp(0px, ${preferredOffset}, calc(${availableHeight} - 100%))`
      }
    : {}

  const baseSx: SxProps<Theme> | undefined = isMobile
    ? undefined
    : {
        '& .MuiBackdrop-root': {
          opacity: hideBackdrop ? '0 !important' : undefined,
          transition: hideBackdrop ? 'none !important' : undefined,
          pointerEvents: hideBackdrop ? 'none' : undefined
        },
        ...(anchoredPosition
          ? {
              '& .MuiDialog-container': {
                display: 'flex',
                justifyContent: 'flex-start',
                alignItems: 'flex-start'
              }
            }
          : {}),
        '& .MuiDialog-paper': {
          overflowY: 'visible',
          maxWidth: isExpanded ? '100%' : normalMaxWidth,
          width: '100%',
          height: isExpanded
            ? 'calc(100vh - var(--twake-bar-height, 0px))'
            : undefined,
          maxHeight: isExpanded ? '100%' : undefined,
          margin: isExpanded
            ? 'var(--twake-bar-height, 0px) 0 0 0'
            : anchoredPosition
              ? '0 !important'
              : '32px',
          ...anchoredPaperSx,
          // Hidden by opacity, not visibility: MUI focuses the paper as it
          // opens, and a paper with hidden visibility cannot take the focus,
          // which leaves Escape outside the dialog
          opacity: isPendingPosition ? 0 : undefined,
          pointerEvents: isPendingPosition ? 'none' : undefined,
          boxShadow: isExpanded ? 'none !important' : undefined,
          transition:
            isPendingPosition || isExpanded ? 'none !important' : undefined,
          zIndex: isExpanded ? 1200 : 1300
        },
        '& .MuiDialogActions-root .MuiBox-root': {
          maxWidth: isExpanded ? expandedContentMaxWidth : undefined,
          margin: isExpanded ? '0 auto' : undefined,
          padding: '0',
          width: isExpanded ? '100%' : undefined,
          justifyContent: isExpanded ? 'flex-end' : undefined
        }
      }

  const baseContentSx: SxProps<Theme> = {
    width: '100%',
    // twake-mui keeps the top padding after a title, too loose under the
    // header buttons
    '.MuiDialogTitle-root + &': { pt: 0 },
    px: isMobile ? 2 : undefined
  }

  const contentWrapperSx: SxProps<Theme> = {
    maxWidth: isExpanded ? expandedContentMaxWidth : '100%',
    margin: isExpanded ? '0 auto' : '0',
    width: '100%'
  }

  // The menubar hides its controls while an expanded dialog covers the page.
  // Release them through the cleanup: an expanded dialog is often closed by
  // unmounting it (save, close all), and would otherwise leave them hidden.
  // Several expanded dialogs can be open at once: count them so that the
  // first one to go does not release the controls from under the others.
  React.useEffect(() => {
    if (!open || !isExpanded) return

    expandedDialogCount++
    document.body.classList.add('fullscreen-view')
    return (): void => {
      expandedDialogCount--
      if (expandedDialogCount === 0) {
        document.body.classList.remove('fullscreen-view')
      }
    }
  }, [open, isExpanded])

  const handleClose = (
    event: unknown,
    reason: 'backdropClick' | 'escapeKeyDown'
  ): void => {
    // Expanded, or without a backdrop (framed, the form is the whole page),
    // a click beside the dialog is no request to close it
    const hasNoBackdrop = isExpanded || otherDialogProps.hideBackdrop
    if (hasNoBackdrop && reason === 'backdropClick') {
      return
    }
    onClose()
  }

  const currentSpacing = isExpanded ? expandedSpacing : normalSpacing

  // The body takes the files dropped on it, when something inside asks for
  // them (event attachments)
  const contentRef = useRef<HTMLDivElement>(null)
  const fileDrop = useDialogFileDropArea({ open, contentRef })

  return (
    <DragContext.Provider value={dragContextValue}>
      <DialogFileDropProvider value={fileDrop.register}>
        <Dialog
          open={open}
          onClose={handleClose}
          maxWidth={false}
          fullScreen={isMobile}
          fullWidth
          transitionDuration={isPendingPosition || isExpanded ? 0 : 300}
          {...otherDialogProps}
          slotProps={{
            ...otherDialogProps.slotProps,
            // MUI hands aria-labelledby to the dialog element, not aria-label
            ...(ariaLabel
              ? {
                  paper: {
                    ...otherDialogProps.slotProps?.paper,
                    'aria-label': ariaLabel
                  }
                }
              : {}),
            ...(isDynamic || isExpanded
              ? {
                  transition: {
                    ...otherDialogProps.slotProps?.transition,
                    timeout: 0
                  }
                }
              : {})
          }}
          sx={
            [
              ...(baseSx ? [baseSx] : []),
              ...(Array.isArray(sx) ? (sx as SxProps<Theme>[]) : sx ? [sx] : [])
            ] as SxProps<Theme>
          }
          style={isExpanded ? { zIndex: 1200 } : undefined}
          PaperComponent={DraggablePaper}
          aria-labelledby={ariaLabel ? undefined : titleTextId}
        >
          {/* Only the title is the heading: the header buttons stay out of it */}
          <DialogTitle
            component="div"
            {...dialogTitleProps}
            id={titleId}
            className="draggable-dialog-title"
            sx={
              [
                // twake-mui pads titles with 24px, too loose for the header buttons
                { py: 1.5 },
                titleSx,
                isDraggable ? { cursor: 'move', userSelect: 'none' } : {},
                isMobile ? { px: 2 } : {}
              ] as SxProps<Theme>
            }
          >
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%'
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                {showsBackButton && (
                  <IconButton
                    onClick={onExpandToggle}
                    aria-label={t('eventPreview.showLess')}
                    size="xsmall"
                    sx={{ marginLeft: '-8px' }}
                  >
                    <ArrowBackIcon sx={{ fontSize: 30 }} />
                  </IconButton>
                )}
                {/* The back button replaces the title on screen, but the
                  dialog keeps it as its name */}
                {/* A text title is the dialog's heading; other titles (e.g.
                  tabs) are no heading */}
                {title && (
                  <Typography
                    component={typeof title === 'string' ? 'h2' : 'span'}
                    variant="inherit"
                    id={titleTextId}
                    sx={
                      showsBackButton ? visuallyHidden : { display: 'contents' }
                    }
                  >
                    {title}
                  </Typography>
                )}
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                {headerRightAction}
                {showHeaderActions && !showsBackButton && (
                  <>
                    {onExpandToggle && !isMobile && (
                      <Tooltip title={expandText}>
                        <IconButton
                          onClick={onExpandToggle}
                          aria-label={t('tooltip.expand')}
                          size="xsmall"
                          sx={{ marginRight: 1 }}
                        >
                          <OpenInFullIcon sx={{ padding: '2px' }} />
                        </IconButton>
                      </Tooltip>
                    )}
                    <IconButton
                      onClick={onClose}
                      aria-label={t('actions.close')}
                      size="xsmall"
                    >
                      <CloseIcon />
                    </IconButton>
                  </>
                )}
              </Box>
            </Box>
          </DialogTitle>
          <DialogContent
            ref={contentRef}
            {...fileDrop.contentHandlers}
            dividers={dividers}
            sx={
              [
                baseContentSx,
                ...(Array.isArray(contentSx)
                  ? (contentSx as SxProps<Theme>[])
                  : contentSx
                    ? [contentSx]
                    : [])
              ] as SxProps<Theme>
            }
            {...dialogContentProps}
          >
            {isExpanded ? (
              <Stack spacing={currentSpacing} sx={contentWrapperSx}>
                {children}
              </Stack>
            ) : (
              <Stack spacing={currentSpacing}>{children}</Stack>
            )}
          </DialogContent>
          {fileDrop.overlay}
          {actions && (
            <DialogActions
              sx={{
                borderTop: actionsBorderTop
                  ? (theme: Theme): string =>
                      `1px solid ${theme.vars.palette.divider}`
                  : undefined,
                justifyContent: actionsJustifyContent,
                px: isMobile ? 2 : undefined,
                // twake-mui spaces the actions with a margin, which leaves the
                // border flush with the buttons: space them inside it instead
                ...(actionsBorderTop && {
                  m: 0,
                  py: '22px',
                  px: isMobile ? 2 : 4
                })
              }}
            >
              {actions}
            </DialogActions>
          )}
        </Dialog>
      </DialogFileDropProvider>
    </DragContext.Provider>
  )
}

export default ResponsiveDialog
