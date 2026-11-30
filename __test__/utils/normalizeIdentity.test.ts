import { userOrganiser } from '@common/features/User/userDataTypes'
import {
  domainOf,
  isOfAnotherDomain,
  normalizeIdentity,
  stripMailto
} from '@common/utils/normalizeIdentity'

describe('domainOf', () => {
  it.each([
    ['mailto:Bob@Open-Paas.org', 'open-paas.org'],
    ['mailto: bob@sub.example.com ', 'sub.example.com'],
    ['bob', ''],
    [undefined, ''],
    ['ceo@company.example?x=@evil.example', ''],
    ['mailto:ceo@company.example#@evil.example', ''],
    ['ceo%40company.example@evil.example', ''],
    ['a@b@evil.example', ''],
    ['@evil.example', ''],
    ['bob@', ''],
    ['mailto:alice%2Bops@example.com', 'example.com'],
    ['ceo@company.example%3Fx=@evil.example', ''],
    ['ceo@company.example%23@evil.example', ''],
    ['bob@evil%2Eexample', 'evil.example'],
    ['bob%2540x@evil.example', ''],
    ['bob%zz@example.com', '']
  ])('reads the domain of %p as %p', (address, domain) => {
    expect(domainOf(address)).toBe(domain)
  })
})

describe('isOfAnotherDomain', () => {
  it('matches domains whatever their case and scheme', () => {
    expect(
      isOfAnotherDomain('mailto:assistant@OPEN-PAAS.org', 'bob@open-paas.org')
    ).toBe(false)
  })

  it('tells another domain apart', () => {
    expect(
      isOfAnotherDomain('attacker@evil.example', 'bob@open-paas.org')
    ).toBe(true)
  })

  it('does not take a subdomain for the domain', () => {
    expect(
      isOfAnotherDomain('attacker@open-paas.org.evil', 'bob@open-paas.org')
    ).toBe(true)
  })

  it('does not let hfields of the reference borrow the domain of the sender', () => {
    expect(
      isOfAnotherDomain(
        'attacker@evil.example',
        'ceo@company.example?x=@evil.example'
      )
    ).toBe(true)
  })

  it('keeps a same-domain sender of a percent-encoded organizer', () => {
    expect(
      isOfAnotherDomain('bob@example.com', 'mailto:alice%2Bops@example.com')
    ).toBe(false)
  })

  it('counts an address with several @ as external', () => {
    expect(isOfAnotherDomain('a@b@evil.example', 'bob@evil.example')).toBe(true)
  })

  it('counts an address without a domain as external', () => {
    expect(isOfAnotherDomain('attacker', 'bob')).toBe(true)
  })
})

describe('normalizeIdentity', () => {
  it.each([
    'user@example.com',
    'mailto:user@example.com',
    'MAILTO:User@Example.com',
    '  mailto:user@example.com  ',
    'mailto: user@example.com',
    'mailto:\tuser@example.com'
  ])('reduces %p to the bare address', address => {
    expect(normalizeIdentity(address)).toBe('user@example.com')
  })

  it('keeps what follows the scheme as written when only stripping it', () => {
    expect(stripMailto('mailto: User@Example.com')).toBe(' User@Example.com')
  })

  it('reads a missing address as an empty one', () => {
    expect(normalizeIdentity(undefined)).toBe('')
  })
})

describe('userOrganiser', () => {
  it('writes a padded address and SENT-BY back as stored', () => {
    const organizer = new userOrganiser({
      cal_address: 'mailto: alice@example.com',
      sentBy: 'mailto: assistant@example.com'
    })

    expect(organizer.asJcal()).toEqual([
      'organizer',
      { 'sent-by': 'mailto: assistant@example.com' },
      'cal-address',
      'mailto: alice@example.com'
    ])
  })
})
