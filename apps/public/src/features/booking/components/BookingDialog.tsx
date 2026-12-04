import {
  BookingSlotsResponse,
  Slot
} from '@common/features/booking/types/BookingTypes'
import { formatDateInTimezone } from '@common/components/Event/utils/dateTimeFormatters'
import { isValidEmail } from '@common/utils/isValidEmail'
import { Box, Button, TextField, Typography } from '@linagora/twake-mui'
import React, { useEffect, useRef, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { BookingOwnerDisplay } from '@/components/Booking/BookingHeader/BookingOwnerInfo'
import { StaticDateTimeSummary } from './StaticDateTimeSummary'
import { ResponsiveDialog } from '@common/components/Dialog'

interface BookingConfirmDialogProps {
  open: boolean
  onClose: () => void
  selectedSlot: Slot | null
  bookingInfo: BookingSlotsResponse | null
  onConfirm: (name: string, email: string) => Promise<void>
  selectedTimezone: string
}

interface BookingDetailsProps {
  bookingInfo: BookingSlotsResponse | null
  selectedSlot: Slot | null
  selectedTimezone: string
}

const BookingDetails: React.FC<BookingDetailsProps> = ({
  bookingInfo,
  selectedSlot,
  selectedTimezone
}) => {
  let startDateStr = ''
  let startTimeStr = ''
  let endDateStr = ''
  let endTimeStr = ''

  if (selectedSlot) {
    const start = new Date(selectedSlot.start)
    const end = new Date(
      start.getTime() + (bookingInfo?.durationMinutes ?? 30) * 60000
    )

    const timeFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: selectedTimezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })

    startDateStr = formatDateInTimezone(start, selectedTimezone)
    startTimeStr = timeFmt.format(start)
    endDateStr = formatDateInTimezone(end, selectedTimezone)
    endTimeStr = timeFmt.format(end)
  }

  return (
    <>
      {bookingInfo?.name && (
        <Typography variant="h4" className="u-mb-1-half">
          {bookingInfo.name}
        </Typography>
      )}
      {selectedSlot && (
        <StaticDateTimeSummary
          startDate={startDateStr}
          startTime={startTimeStr}
          endDate={endDateStr}
          endTime={endTimeStr}
          timezone={selectedTimezone}
        />
      )}
    </>
  )
}

interface BookingFormProps {
  name: string
  email: string
  nameError: string | null
  emailError: string | null
  bookingError: string | null
  onNameChange: (value: string) => void
  onEmailChange: (value: string) => void
  onEmailBlur: () => void
  nameRef: React.Ref<HTMLInputElement>
  emailRef: React.Ref<HTMLInputElement>
}

const BookingForm: React.FC<BookingFormProps> = ({
  name,
  email,
  nameError,
  emailError,
  bookingError,
  onNameChange,
  onEmailChange,
  onEmailBlur,
  nameRef,
  emailRef
}) => {
  const { t } = useI18n()
  return (
    <>
      <Typography variant="caption" component="p" className="u-mt-1">
        {t('booking.form.requiredHint')}
      </Typography>
      <TextField
        label={t('booking.form.name')}
        autoComplete="name"
        inputRef={nameRef}
        value={name}
        onChange={e => onNameChange(e.target.value)}
        fullWidth
        margin="normal"
        size="small"
        required
        error={!!nameError}
        helperText={nameError}
      />
      <TextField
        label={t('booking.form.email')}
        autoComplete="email"
        inputRef={emailRef}
        type="email"
        slotProps={{ htmlInput: { inputMode: 'email' } }}
        value={email}
        onChange={e => onEmailChange(e.target.value)}
        onBlur={onEmailBlur}
        fullWidth
        margin="normal"
        size="small"
        required
        error={!!emailError}
        helperText={emailError}
      />
      {bookingError && (
        <Typography color="error" variant="body2" className="u-mt-half">
          {bookingError}
        </Typography>
      )}
    </>
  )
}

export const BookingConfirmDialog: React.FC<BookingConfirmDialogProps> = ({
  open,
  onClose,
  selectedSlot,
  bookingInfo,
  onConfirm,
  selectedTimezone
}) => {
  const { t } = useI18n()
  const [name, setName] = useState<string>('')
  const [email, setEmail] = useState<string>('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [bookingInProgress, setBookingInProgress] = useState<boolean>(false)
  const [bookingError, setBookingError] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  // After a refused Confirm, the first wrong field takes the focus, once its
  // error is rendered, so that a screen reader reads it
  const [invalidField, setInvalidField] = useState<'name' | 'email' | null>(
    null
  )

  useEffect(() => {
    if (!invalidField) return
    ;(invalidField === 'name' ? nameRef : emailRef).current?.focus()
    setInvalidField(null)
  }, [invalidField])

  const getNameError = (value: string): string | null =>
    value.trim() ? null : t('booking.error.nameRequired')

  const getEmailError = (value: string): string | null => {
    if (!value) return t('booking.error.emailRequired')
    if (!isValidEmail(value)) {
      return t('peopleSearch.invalidEmail').replace('%{email}', value)
    }
    return null
  }

  // A field is checked when it is left or on Confirm, not while typing; once
  // it shows an error, each change checks it again so the error goes away as
  // soon as the value is right
  const handleNameChange = (value: string): void => {
    setName(value)
    if (nameError) setNameError(getNameError(value))
  }

  const handleEmailChange = (value: string): void => {
    setEmail(value)
    if (emailError) setEmailError(getEmailError(value))
  }

  const handleEmailBlur = (): void => {
    // Leaving the field empty is not an error until Confirm
    if (email) setEmailError(getEmailError(email))
  }

  const handleConfirm = async (): Promise<void> => {
    setBookingError(null)

    const newNameError = getNameError(name)
    const newEmailError = getEmailError(email)
    setNameError(newNameError)
    setEmailError(newEmailError)

    if (newNameError || newEmailError) {
      setInvalidField(newNameError ? 'name' : 'email')
      return
    }

    setBookingInProgress(true)
    try {
      await onConfirm(name, email)
      setName('')
      setEmail('')
    } catch (err) {
      const message = err instanceof Error ? err.message : undefined
      setBookingError(message || t('booking.error.createFailed'))
    } finally {
      setBookingInProgress(false)
    }
  }

  const handleClose = (): void => {
    if (bookingInProgress) {
      return
    }
    onClose()
    setBookingError(null)
    setNameError(null)
    setEmailError(null)
    setName('')
    setEmail('')
  }

  const confirmButtonText = bookingInProgress
    ? t('booking.confirm.inProgress')
    : t('booking.confirm.button')

  const title = bookingInfo?.owner ? (
    <BookingOwnerDisplay owner={bookingInfo.owner} />
  ) : (
    <Box />
  )

  const actions = (
    <>
      <Button onClick={handleClose} variant="text" disabled={bookingInProgress}>
        {t('common.cancel')}
      </Button>
      <Button
        onClick={() => void handleConfirm()}
        variant="contained"
        disabled={bookingInProgress}
      >
        {confirmButtonText}
      </Button>
    </>
  )

  return (
    <ResponsiveDialog
      open={open}
      onClose={handleClose}
      title={title}
      actions={actions}
      normalMaxWidth="570px"
      titleSx={{
        my: '16px'
      }}
    >
      <BookingDetails
        bookingInfo={bookingInfo}
        selectedSlot={selectedSlot}
        selectedTimezone={selectedTimezone}
      />
      <BookingForm
        name={name}
        email={email}
        nameError={nameError}
        emailError={emailError}
        bookingError={bookingError}
        onNameChange={handleNameChange}
        onEmailChange={handleEmailChange}
        onEmailBlur={handleEmailBlur}
        nameRef={nameRef}
        emailRef={emailRef}
      />
    </ResponsiveDialog>
  )
}
