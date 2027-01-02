import path from 'path'
import { mergeRsbuildConfig, type RsbuildConfig } from '@rsbuild/core'
import { pluginStylus } from '@rsbuild/plugin-stylus'
import { pluginSvgr } from '@rsbuild/plugin-svgr'
import { getTwakeRsbuildConfig } from '@linagora/twake-rsbuild-config'

import { getInjectedAliases } from './injectedAliases'
import { isSentryConfigured, setupSentryPlugin } from './sentryBuildUtils'

// What the three apps build with; each merges its html, server and output
// settings on top. appDir is the __dirname of the app's rsbuild.config.ts.
export function getCalendarRsbuildConfig(
  appDir: string,
  injectedAliases: string[],
  { splitFullCalendar }: { splitFullCalendar: boolean }
): RsbuildConfig {
  return mergeRsbuildConfig(getTwakeRsbuildConfig(), {
    plugins: [pluginStylus(), pluginSvgr()],
    source: {
      entry: {
        index: './src/index.tsx'
      }
    },
    output: {
      distPath: {
        root: 'dist'
      },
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
          ...(splitFullCalendar && {
            fullcalendar: /node_modules\/@fullcalendar/
          }),
          sentry: /node_modules\/@sentry/,
          date: /node_modules\/(moment|date-fns|dayjs)/
        }
      }
    },
    resolve: {
      aliasStrategy: 'prefer-alias',
      alias: {
        ...getInjectedAliases(appDir, injectedAliases),
        '@': path.resolve(appDir, './src'),
        '@common': path.resolve(appDir, '../../common/src'),
        react: require.resolve('react'),
        'react-dom': require.resolve('react-dom')
      }
    },
    tools: {
      rspack(_, { appendPlugins }) {
        setupSentryPlugin(appendPlugins, 'dist')
      }
    }
  })
}
