import { Loading } from '@common/components/Loading/Loading'
import { render, screen, waitFor } from '@testing-library/react'
import { ErrorBoundary } from 'react-error-boundary'

// The chunk of the animation lost: a flaky network, or a file gone after a
// deployment
vi.mock('@common/components/Loading/LoadingAnimation', () => {
  throw new Error('chunk lost')
})

describe('the loader when its animation cannot be loaded', () => {
  it('stays, without the animation and without crashing the page', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    render(
      <ErrorBoundary fallback={<p>crashed</p>}>
        <Loading />
      </ErrorBoundary>
    )

    await waitFor(() => expect(warn).toHaveBeenCalled())
    expect(screen.getByTestId('loading')).toBeInTheDocument()
    expect(screen.queryByText('crashed')).not.toBeInTheDocument()
  })
})
