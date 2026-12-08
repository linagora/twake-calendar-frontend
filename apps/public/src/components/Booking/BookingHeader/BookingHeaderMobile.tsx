import { BookingSlotsResponse } from '@common/features/booking/types/BookingTypes'
import { Box } from '@linagora/twake-mui'
import React from 'react'
import {
  BookingOwnerAvatar,
  BookingEventDetails,
  BookingTitle,
  BookingOwnerName
} from './BookingOwnerInfo'
import { BookingMetaInfo } from './BookingMetaInfo'

export const BookingHeaderMobile: React.FC<{
  bookingInfo: BookingSlotsResponse
  selectedTimezone: string
  onTimezoneChange: (tz: string) => void
  referenceDate: Date
}> = ({ bookingInfo, selectedTimezone, onTimezoneChange, referenceDate }) => {
  return (
    <Box
      className="u-flex u-flex-items-start u-flex-justify-between u-flex-column u-p-1-half u-pb-0"
      sx={{
        gap: '16px'
      }}
    >
      <Box
        className="u-flex u-flex-items-start u-flex-column"
        sx={{
          gap: '10px'
        }}
      >
        <Box
          className="u-flex u-flex-items-center"
          sx={{
            gap: '10px'
          }}
        >
          <BookingOwnerAvatar owner={bookingInfo.owner} size="s" />
          <BookingOwnerName owner={bookingInfo.owner} />
        </Box>
        <BookingTitle bookingInfo={bookingInfo} />
        <BookingEventDetails bookingInfo={bookingInfo} />
      </Box>
      <BookingMetaInfo
        selectedTimezone={selectedTimezone}
        onTimezoneChange={onTimezoneChange}
        referenceDate={referenceDate}
      />
    </Box>
  )
}
