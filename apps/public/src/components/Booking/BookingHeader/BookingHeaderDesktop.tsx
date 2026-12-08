import { BookingSlotsResponse } from '@common/features/booking/types/BookingTypes'
import { Box } from '@linagora/twake-mui'
import React from 'react'
import { BookingMetaInfo } from './BookingMetaInfo'
import {
  BookingEventDetails,
  BookingOwnerDisplay,
  BookingTitle
} from './BookingOwnerInfo'

export const BookingHeaderDesktop: React.FC<{
  bookingInfo: BookingSlotsResponse
  selectedTimezone: string
  onTimezoneChange: (tz: string) => void
  referenceDate: Date
}> = ({ bookingInfo, selectedTimezone, onTimezoneChange, referenceDate }) => {
  const isShowMoreBookingEvent =
    bookingInfo.description ||
    bookingInfo.location ||
    bookingInfo.resources?.length ||
    bookingInfo.extraAttendees?.and?.length

  return (
    <Box
      className="u-flex u-flex-items-start u-flex-justify-between u-p-1-half"
      sx={{
        gap: '16px'
      }}
    >
      <Box
        className="u-flex u-flex-row"
        sx={{
          alignItems: isShowMoreBookingEvent ? 'flex-start' : 'center'
        }}
      >
        <BookingOwnerDisplay showName={false} owner={bookingInfo.owner} />
        <Box>
          <BookingTitle bookingInfo={bookingInfo} />
          <BookingEventDetails bookingInfo={bookingInfo} />
        </Box>
      </Box>

      <BookingMetaInfo
        selectedTimezone={selectedTimezone}
        onTimezoneChange={onTimezoneChange}
        referenceDate={referenceDate}
      />
    </Box>
  )
}
