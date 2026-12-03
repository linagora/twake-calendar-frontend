import { BookingConfirmDialog } from '@public/features/booking/components/BookingDialog'
import '@testing-library/jest-dom'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'

vi.mock('@public/components/Booking/BookingHeader/BookingOwnerInfo', () => ({
  BookingOwnerDisplay: () => null
}))

const renderDialog = (onConfirm = vi.fn()): void => {
  renderWithProviders(
    <BookingConfirmDialog
      open
      onClose={vi.fn()}
      selectedSlot={null}
      bookingInfo={null}
      onConfirm={onConfirm}
      selectedTimezone="UTC"
    />
  )
}

describe('BookingConfirmDialog visitor form (#1792)', () => {
  it('labels the required fields for good, with autocomplete', () => {
    renderDialog()

    const name = screen.getByRole('textbox', { name: 'booking.form.name' })
    const email = screen.getByRole('textbox', { name: 'booking.form.email' })
    expect(name).toBeRequired()
    expect(name).toHaveAttribute('autocomplete', 'name')
    expect(email).toBeRequired()
    expect(email).toHaveAttribute('autocomplete', 'email')
    expect(screen.getByText('booking.form.requiredHint')).toBeInTheDocument()

    fireEvent.change(name, { target: { value: 'Visitor' } })
    // Still named while it holds a value: no placeholder-only label
    expect(
      screen.getByRole('textbox', { name: 'booking.form.name' })
    ).toHaveValue('Visitor')
  })

  it('moves to the first wrong field on a refused Confirm', async () => {
    renderDialog()

    fireEvent.click(
      screen.getByRole('button', { name: 'booking.confirm.button' })
    )

    const name = screen.getByRole('textbox', { name: 'booking.form.name' })
    await waitFor(() => expect(name).toHaveFocus())
    expect(name).toHaveAccessibleDescription('booking.error.nameRequired')

    fireEvent.change(name, { target: { value: 'Visitor' } })
    fireEvent.click(
      screen.getByRole('button', { name: 'booking.confirm.button' })
    )

    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: 'booking.form.email' })
      ).toHaveFocus()
    )
  })

  it('shows every error at once on a refused Confirm', async () => {
    renderDialog()

    fireEvent.click(
      screen.getByRole('button', { name: 'booking.confirm.button' })
    )

    const name = screen.getByRole('textbox', { name: 'booking.form.name' })
    await waitFor(() => expect(name).toHaveFocus())
    expect(name).toHaveAccessibleDescription('booking.error.nameRequired')
    expect(
      screen.getByRole('textbox', { name: 'booking.form.email' })
    ).toHaveAccessibleDescription('booking.error.emailRequired')
  })

  it('checks the email when it is left, not while typing', () => {
    renderDialog()

    const email = screen.getByRole('textbox', { name: 'booking.form.email' })
    expect(email).toHaveAttribute('inputmode', 'email')

    fireEvent.change(email, { target: { value: 'd' } })
    expect(email).not.toHaveAttribute('aria-invalid', 'true')

    fireEvent.change(email, { target: { value: 'dana@' } })
    fireEvent.blur(email)
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveAccessibleDescription(
      'peopleSearch.invalidEmail'.replace('%{email}', 'dana@')
    )

    // Once in error, the field is checked again on each change
    fireEvent.change(email, { target: { value: 'dana@example.org' } })
    expect(email).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('does not flag an empty email when it is left', () => {
    renderDialog()

    const email = screen.getByRole('textbox', { name: 'booking.form.email' })
    fireEvent.focus(email)
    fireEvent.blur(email)
    expect(email).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('clears the name error as soon as a name is typed', async () => {
    renderDialog()

    fireEvent.click(
      screen.getByRole('button', { name: 'booking.confirm.button' })
    )
    const name = screen.getByRole('textbox', { name: 'booking.form.name' })
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'))

    fireEvent.change(name, { target: { value: 'D' } })
    expect(name).not.toHaveAttribute('aria-invalid', 'true')
  })
})
