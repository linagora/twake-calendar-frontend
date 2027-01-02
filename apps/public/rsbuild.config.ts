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
        template: './index.html'
      },
      server: {
        port: 5001,
        historyApiFallback: true,
        publicDir: [{ name: '../../public' }, { name: 'public' }]
      },
      output: {
        // The Lottie player runtime, served locally rather than from its CDN
        copy: [{ from: lottiePlayerWasm, to: 'dotlottie-player.wasm' }]
      }
    }
  )
)
