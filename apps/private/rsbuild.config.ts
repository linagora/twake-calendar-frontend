import { defineConfig, mergeRsbuildConfig } from '@rsbuild/core'

import { getCalendarRsbuildConfig } from '../../common/rsbuildBase'
import { injectedAliases } from './injectedAliases'

const lottiePlayerWasm =
  require.resolve('@lottiefiles/dotlottie-web/dotlottie-player.wasm')

export default defineConfig(
  mergeRsbuildConfig(
    getCalendarRsbuildConfig(__dirname, injectedAliases, {
      splitFullCalendar: true
    }),
    {
      html: {
        template: '../../public/index.html'
      },
      server: {
        port: 5000,
        // The intents app (npm run start:intents, port 5002) behind the calendar's
        // origin, as nginx serves it: its sign-in comes back to
        // <SSO_REDIRECT_URI origin>/intents/callback
        proxy: { '/intents': 'http://localhost:5002' },
        publicDir: [{ name: '../../public' }, { name: 'public' }]
      },
      output: {
        // The Lottie player runtime, served locally rather than from its CDN
        copy: [{ from: lottiePlayerWasm, to: 'dotlottie-player.wasm' }]
      }
    }
  )
)
