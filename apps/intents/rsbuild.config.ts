import path from 'path'
import { defineConfig, type RsbuildPlugin } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginStylus } from '@rsbuild/plugin-stylus'
import { pluginSvgr } from '@rsbuild/plugin-svgr'

import { getInjectedAliases } from '../../common/injectedAliases'
import {
  isSentryConfigured,
  setupSentryPlugin
} from '../../common/sentryBuildUtils'
import { injectedAliases } from './injectedAliases'

// The page of the callback (callback.html) is the entry of the intents page
// too, with preloads of the chunks of the app (the dynamic import of
// index.tsx): the browser downloads them as it reads the page, while the
// entry exchanges the code of the SSO. index.html has none: its frame leaves
// for the SSO at once, which would cut them short
const preloadAppInCallback = (): RsbuildPlugin => ({
  name: 'intents:preload-app-in-callback',
  setup(api) {
    api.modifyHTMLTags((tags, { compilation, filename, assetPrefix }) => {
      if (!filename.endsWith('callback.html')) return tags
      const app = compilation.namedChunkGroups.get('intents-app')
      if (!app) throw new Error('No chunk group intents-app in the build')
      const files = app.chunks.flatMap(chunk => [...chunk.files])
      const preload = (file: string, as: 'script' | 'style') => ({
        tag: 'link',
        attrs: { rel: 'preload', as, href: `${assetPrefix}${file}` }
      })
      return {
        ...tags,
        headTags: [
          ...tags.headTags,
          ...files
            .filter(f => f.endsWith('.css'))
            .map(f => preload(f, 'style')),
          ...files.filter(f => f.endsWith('.js')).map(f => preload(f, 'script'))
        ]
      }
    })
  }
})

export default defineConfig(() => ({
  plugins: [
    pluginReact(),
    pluginStylus(),
    pluginSvgr(),
    preloadAppInCallback()
  ],
  html: {
    template: './index.html'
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
      // callback.html, the page of /intents/callback: the same entry, which
      // preloads the app (preloadAppInCallback)
      callback: './src/index.tsx'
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
    rspack(_, { appendPlugins }) {
      setupSentryPlugin(appendPlugins, 'dist')
    }
  }
}))
