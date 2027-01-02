import { defineConfig, mergeRsbuildConfig } from '@rsbuild/core'

import { getCalendarRsbuildConfig } from '../../common/rsbuildBase'
import { injectedAliases } from './injectedAliases'

export default defineConfig(() =>
  mergeRsbuildConfig(
    getCalendarRsbuildConfig(__dirname, injectedAliases, {
      splitFullCalendar: false
    }),
    {
      html: {
        template: './index.html'
      },
      server: {
        port: 5002,
        // As nginx.conf: /intents and every path under it is the page. The dev
        // server serves it at the root, with the runtime files of the calendar
        // (public/), which the build leaves to the calendar.
        historyApiFallback: {
          rewrites: [{ from: /^\/intents(\/|$)/i, to: '/index.html' }]
        },
        publicDir: [{ name: '../../public', copyOnBuild: false }]
      },
      // The dev server sits behind the calendar's (proxy of apps/private): its
      // assets under /intents/ too
      dev: {
        assetPrefix: '/intents/'
      },
      output: {
        // The build is copied under /intents/ of the image of the calendar: its
        // assets are at /intents/static/
        assetPrefix: '/intents/'
      }
    }
  )
)
