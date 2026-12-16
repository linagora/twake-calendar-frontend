import type { JSX } from 'react'
import { DotLottieReact, setWasmUrl } from '@lottiefiles/dotlottie-react'

// The player runtime is served by the application itself (copied at build
// time, see rsbuild.config.ts): by default it is fetched from a public CDN,
// which would disclose every loading screen to a third party and run code
// nobody reviewed.
setWasmUrl('/dotlottie-player.wasm')

/**
 * The animation of the loader: its player and its 1.2 MB WebAssembly runtime
 * load apart from the page (a lazy import of Loading).
 */
export default function LoadingAnimation(): JSX.Element {
  return (
    <DotLottieReact
      src="/loadercalendar.lottie"
      autoplay
      style={{ width: '175px' }}
    />
  )
}
