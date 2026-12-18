import { CloseOnComposeMail } from '@common/features/MailComposer/CloseOnComposeMail'
import {
  MailComposerContext,
  useMailComposer
} from '@common/features/MailComposer/useMailComposer'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'

const Compose = (): React.JSX.Element => {
  const { composeMail } = useMailComposer()
  return (
    <button type="button" onClick={() => composeMail({ to: ['a@b.c'] })}>
      compose
    </button>
  )
}

describe('CloseOnComposeMail', () => {
  it('closes what holds its children, then opens the email', () => {
    const calls: string[] = []
    const composeMail = vi.fn(() => calls.push('compose'))
    renderWithProviders(
      <MailComposerContext.Provider
        value={{ canComposeMail: true, composeMail }}
      >
        <CloseOnComposeMail onClose={() => calls.push('close')}>
          <Compose />
        </CloseOnComposeMail>
      </MailComposerContext.Provider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'compose' }))

    expect(calls).toEqual(['close', 'compose'])
    expect(composeMail).toHaveBeenCalledWith({ to: ['a@b.c'] })
  })
})
