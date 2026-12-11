import type { App, Sdk } from '@linagora/twake-sdk'
import Intents from 'cozy-interapp'
import {
  computeMailComposeOutcome,
  hasMailComposeIntent,
  makeIntents,
  makeMailComposeData
} from '@common/features/MailComposer/mailComposeIntent'

vi.mock('cozy-interapp', () => ({ default: vi.fn() }))

const appWith = (intents: unknown): App =>
  ({ id: 'mailng', slug: 'mailng', intents }) as unknown as App

describe('hasMailComposeIntent', () => {
  it('finds an app serving CREATE io.cozy.mails, the action in any case', () => {
    expect(
      hasMailComposeIntent([
        appWith([{ action: 'PICK', type: ['io.cozy.files'] }]),
        appWith([{ action: 'create', type: ['io.cozy.mails'], href: '/i' }])
      ])
    ).toBe(true)
    expect(
      hasMailComposeIntent([
        appWith([{ action: 'CREATE', type: 'io.cozy.mails' }])
      ])
    ).toBe(true)
  })

  it('needs the exact type and a manifest that declares intents', () => {
    expect(
      hasMailComposeIntent([
        appWith([{ action: 'CREATE', type: ['io.cozy.mails.attachments'] }]),
        appWith([{ action: 'CREATE', type: ['io.cozy.calendar.events'] }]),
        appWith(undefined),
        appWith([null, 'CREATE'])
      ])
    ).toBe(false)
  })
})

describe('computeMailComposeOutcome', () => {
  it('reads what Twake Mail answers', () => {
    expect(computeMailComposeOutcome({ status: 'sent' })).toBe('sent')
    expect(computeMailComposeOutcome({ status: 'draft', draftId: 'd1' })).toBe(
      'draft'
    )
  })

  it('takes anything else as left', () => {
    expect(computeMailComposeOutcome(null)).toBe('cancelled')
    expect(computeMailComposeOutcome({ status: 'other' })).toBe('cancelled')
    expect(computeMailComposeOutcome('sent')).toBe('cancelled')
  })
})

describe('makeMailComposeData', () => {
  it('sends the subject only when there is one', () => {
    expect(
      makeMailComposeData({ to: ['a@example.com'], subject: 'Weekly' })
    ).toEqual({ to: ['a@example.com'], subject: 'Weekly' })
    expect(makeMailComposeData({ to: ['a@example.com'], subject: '' })).toEqual(
      { to: ['a@example.com'] }
    )
  })
})

describe('makeIntents', () => {
  it('sends the requests of cozy-interapp through the SDK', async () => {
    const fetchJSON = vi.fn().mockResolvedValue({ data: {} })
    makeIntents({ fetchJSON } as unknown as Sdk)
    const options = vi.mocked(Intents).mock.calls[0][0]

    await options.fetch?.('POST', 'intents', {
      data: { type: 'io.cozy.intents' }
    })
    expect(fetchJSON).toHaveBeenCalledWith('/intents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { type: 'io.cozy.intents' } })
    })

    await options.fetch?.('GET', '/intents/i1')
    expect(fetchJSON).toHaveBeenLastCalledWith('/intents/i1', {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: undefined
    })
  })
})
