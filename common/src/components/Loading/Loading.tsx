import React, {
  createContext,
  lazy,
  Suspense,
  useContext,
  useEffect,
  useState
} from 'react'
import { Box } from '@linagora/twake-mui'
import twakeLogo from '@common/static/twake-workplace.svg'

// The animation is decorative: a chunk that cannot be loaded (a flaky network,
// a file gone after a deployment) leaves the logo alone, never an error for the
// boundary around the page
const LoadingAnimation = lazy(() =>
  import('./LoadingAnimation').catch((error: unknown) => {
    console.warn('The animation of the loader cannot be loaded', error)
    return { default: (): null => null }
  })
)

/**
 * How long after the start of the document the loader waits before it shows
 * its animation: a page usable before then never loads the player nor its
 * runtime. Counted from the start of the document, not from the mount of a
 * loader, so that the loaders of the phases of one wait, mounted one after
 * the other, do not each wait again. 0 (the default): the animation at once.
 */
export const LoadingAnimationDelayContext = createContext(0)

// Whether the document is older than delayMs
function useIsPastDelay(delayMs: number): boolean {
  const remaining = (): number => delayMs - performance.now()
  const [isPast, setIsPast] = useState(() => remaining() <= 0)
  useEffect(() => {
    if (isPast) return
    const timer = window.setTimeout(() => setIsPast(true), remaining())
    return (): void => window.clearTimeout(timer)
  }, [isPast])
  return isPast
}

export const Loading: React.FC = () => {
  const delayMs = useContext(LoadingAnimationDelayContext)
  const isAnimated = useIsPastDelay(delayMs)
  return (
    <Box
      data-testid="loading"
      className="u-flex u-flex-justify-center u-flex-items-center u-pos-fixed"
      sx={{
        backgroundColor: 'background.paper',
        width: '100vw',
        height: '100vh',
        top: 0,
        left: 0,
        zIndex: 9999
      }}
    >
      {isAnimated && (
        <Suspense fallback={null}>
          <LoadingAnimation />
        </Suspense>
      )}
      <Box
        component="img"
        src={twakeLogo}
        alt="twake workplace"
        className="u-pos-absolute"
        sx={{
          bottom: '50px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '210px'
        }}
      />
    </Box>
  )
}
