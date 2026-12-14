import { SnackbarAlert } from '@common/components/Loading/SnackBarAlert'
import { isValidEmail } from '@common/utils/isValidEmail'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  TextField,
  Typography,
  useTheme
} from '@linagora/twake-mui'
import { HTTPError } from 'ky'
import React, { useEffect, useRef, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { SharedEventParticipationStatus } from '../SharedEventDao'

const ATTENDANCE_OPTIONS: readonly SharedEventParticipationStatus[] = [
  'ACCEPTED',
  'DECLINED',
  'TENTATIVE'
]

const RSVP_COLOR: Record<
  SharedEventParticipationStatus,
  'success' | 'error' | 'warning'
> = {
  ACCEPTED: 'success',
  DECLINED: 'error',
  TENTATIVE: 'warning'
}

interface SharedEventRegistrationFormProps {
  onRegister: (
    mailAddress: string,
    participationStatus: SharedEventParticipationStatus
  ) => Promise<void>
}

function isAttendeeLimitError(data: unknown): boolean {
  const message =
    typeof data === 'object' && data !== null && 'message' in data
      ? data.message
      : data
  return typeof message === 'string' && message.toLowerCase().includes('limit')
}

function resolveRegistrationError(
  err: unknown,
  t: (key: string) => string
): string {
  if (err instanceof HTTPError) {
    switch (err.response.status) {
      case 400:
        return t('sharedEvent.error.invalidEmail')
      case 403:
        if (isAttendeeLimitError(err.data)) {
          return t('sharedEvent.error.attendeeLimitReached')
        }
        break
      case 404:
        return t('error.eventNotFound')
    }
  }
  return t('sharedEvent.error.registerFailed')
}

export const SharedEventRegistrationForm: React.FC<
  SharedEventRegistrationFormProps
> = ({ onRegister }) => {
  const { t } = useI18n()
  const theme = useTheme()
  const [selectedStatus, setSelectedStatus] =
    useState<SharedEventParticipationStatus | null>(null)
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [registeredSuccess, setRegisteredSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [focusInvalidField, setFocusInvalidField] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!focusInvalidField) return
    emailRef.current?.focus()
    setFocusInvalidField(false)
  }, [focusInvalidField])

  const getEmailError = (value: string): string | null => {
    const trimmed = value.trim()
    if (!trimmed) return t('booking.error.emailRequired')
    if (!isValidEmail(trimmed)) {
      return t('peopleSearch.invalidEmail', { email: trimmed })
    }
    return null
  }

  const handleStatusSelect = (option: SharedEventParticipationStatus): void => {
    if (submitting) return
    setSelectedStatus(option)
    if (registeredSuccess) setRegisteredSuccess(false)
    if (submitError) setSubmitError(null)
  }

  const handleEmailChange = (value: string): void => {
    setEmail(value)
    if (registeredSuccess) setRegisteredSuccess(false)
    if (submitError) setSubmitError(null)
    if (emailError) setEmailError(getEmailError(value))
  }

  const handleEmailBlur = (): void => {
    if (email.trim()) {
      setEmailError(getEmailError(email))
    }
  }

  const handleCancel = (): void => {
    if (submitting) return
    setSelectedStatus(null)
    setEmail('')
    setEmailError(null)
    setSubmitError(null)
    setRegisteredSuccess(false)
  }

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault()
    if (submitting || !selectedStatus) return

    setSubmitError(null)
    setRegisteredSuccess(false)

    const validationError = getEmailError(email)
    setEmailError(validationError)
    if (validationError) {
      setFocusInvalidField(true)
      return
    }

    const trimmedEmail = email.trim()
    setSubmitting(true)
    try {
      await onRegister(trimmedEmail, selectedStatus)
      setSelectedStatus(null)
      setEmail('')
      setEmailError(null)
      setRegisteredSuccess(true)
    } catch (err) {
      setSubmitError(resolveRegistrationError(err, t))
    } finally {
      setSubmitting(false)
    }
  }

  const renderStatusButton = (
    option: SharedEventParticipationStatus
  ): React.JSX.Element => {
    const isSelected = selectedStatus === option
    return (
      <Button
        key={option}
        type="button"
        variant={isSelected ? 'contained' : 'outlined'}
        color={isSelected ? RSVP_COLOR[option] : 'secondary'}
        size="medium"
        disabled={submitting}
        aria-pressed={isSelected}
        onClick={() => handleStatusSelect(option)}
        sx={{ borderRadius: '50px' }}
      >
        {t(`eventPreview.${option}`)}
      </Button>
    )
  }

  return (
    <Box
      component="form"
      noValidate
      onSubmit={event => {
        void handleSubmit(event)
      }}
      className="u-pt-2 u-flex u-flex-column"
      sx={{
        borderTop: `1px solid ${theme.vars.palette.divider}`,
        gap: 1.5
      }}
    >
      <Box
        className="u-flex u-flex-items-center u-flex-justify-center u-flex-wrap"
        sx={{ gap: 1.5 }}
      >
        <Typography variant="body2" color="text.secondary">
          {t('eventPreview.attendingQuestion')}
        </Typography>
        <Box className="u-flex u-flex-items-center" sx={{ gap: 1 }}>
          {ATTENDANCE_OPTIONS.map(renderStatusButton)}
        </Box>
      </Box>

      {selectedStatus && (
        <>
          <TextField
            label={t('booking.form.email')}
            autoComplete="email"
            inputRef={emailRef}
            type="email"
            slotProps={{ htmlInput: { inputMode: 'email' } }}
            value={email}
            onChange={e => handleEmailChange(e.target.value)}
            onBlur={handleEmailBlur}
            fullWidth
            size="small"
            required
            disabled={submitting}
            error={Boolean(emailError)}
            helperText={emailError}
          />

          <Typography variant="body2" color="text.secondary">
            {t('sharedEvent.register.notice')}
          </Typography>

          {submitError && <Alert severity="error">{submitError}</Alert>}

          <Box className="u-flex u-flex-justify-end" sx={{ gap: 1 }}>
            <Button
              type="button"
              variant="outlined"
              color="secondary"
              disabled={submitting}
              onClick={handleCancel}
              sx={{ borderRadius: '50px', px: 3 }}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={submitting}
              sx={{ borderRadius: '50px', px: 3 }}
            >
              <Box className="u-flex u-flex-items-center" sx={{ gap: 1 }}>
                {submitting && <CircularProgress size={18} color="inherit" />}
                {submitting
                  ? t('booking.confirm.inProgress')
                  : t('booking.confirm.button')}
              </Box>
            </Button>
          </Box>
        </>
      )}

      <SnackbarAlert
        open={registeredSuccess}
        setOpen={setRegisteredSuccess}
        message={t('sharedEvent.register.success')}
        autoHideDuration={4000}
      />
    </Box>
  )
}
