import { readFileSync } from 'fs'
import path from 'path'
import { defineConfig } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginStylus } from '@rsbuild/plugin-stylus'
import { pluginSvgr } from '@rsbuild/plugin-svgr'

import { getInjectedAliases } from '../../common/injectedAliases'
import {
  isSentryConfigured,
  setupSentryPlugin
} from '../../common/sentryBuildUtils'
import { injectedAliases } from './injectedAliases'

// The logo of the loader, inlined in callback.html: it needs no request, so it
// paints while the scripts of the page download. An <svg>, not an image with a
// data URI: Chromium keeps the document of the latter in memory once the frame
// is closed
const loaderLogo = readFileSync(
  path.resolve(__dirname, '../../common/src/static/twake-workplace.svg'),
  'utf8'
)

export default defineConfig(() => ({
  plugins: [pluginReact(), pluginStylus(), pluginSvgr()],
  html: {
    template: './index.html',
    templateParameters: (defaultValue, { entryName }) => ({
      ...defaultValue,
      loaderLogo: entryName === 'callback' ? loaderLogo : ''
    })
  },
  server: {
    port: 5002,
    // As nginx.conf: /intents and every path under it is the page, its
    // callback the page of the callback. The dev
    // server serves it at the root, with the runtime files of the calendar
    // (public/), which the build leaves to the calendar.
    historyApiFallback: {
      rewrites: [
        { from: /^\/intents\/callback\/?$/i, to: '/callback.html' },
        { from: /^\/intents(\/|$)/i, to: '/index.html' }
      ]
    },
    publicDir: [{ name: '../../public', copyOnBuild: false }]
  },
  // The dev server sits behind the calendar's (proxy of apps/private): its
  // assets under /intents/ too
  dev: {
    assetPrefix: '/intents/'
  },
  source: {
    entry: {
      index: './src/index.tsx',
      // callback.html, the page of /intents/callback: the entry above, then
      // the whole app, as scripts of the page (callback.tsx)
      callback: './src/callback.tsx'
    }
  },
  output: {
    distPath: {
      root: 'dist'
    },
    // The build is copied under /intents/ of the image of the calendar: its
    // assets are at /intents/static/
    assetPrefix: '/intents/',
    minify: true,
    sourceMap: {
      js: isSentryConfigured() ? 'source-map' : false
    }
  },
  performance: {
    chunkSplit: {
      strategy: 'split-by-experience',
      forceSplitting: {
        mui: /node_modules\/(@mui|@emotion)/,
        sentry: /node_modules\/@sentry/,
        date: /node_modules\/(moment|date-fns|dayjs)/
      }
    }
  },
  resolve: {
    aliasStrategy: 'prefer-alias',
    alias: {
      ...getInjectedAliases(__dirname, injectedAliases),
      '@': path.resolve(__dirname, './src'),
      '@common': path.resolve(__dirname, '../../common/src'),
      react: require.resolve('react'),
      'react-dom': require.resolve('react-dom')
    }
  },
  tools: {
    // callback.html runs the entry of /intents first: it starts the exchange
    // of the code while the scripts of the app, listed after it, download
    htmlPlugin(config, { entryName }) {
      if (entryName !== 'callback') return
      config.chunks = ['index', 'callback']
      config.chunksSortMode = 'manual'
    },
    rspack(config, { appendPlugins }) {
      // One runtime for both entries: they share their modules on that page
      config.optimization = { ...config.optimization, runtimeChunk: 'single' }
      setupSentryPlugin(appendPlugins, 'dist')
    }
  }
}))
