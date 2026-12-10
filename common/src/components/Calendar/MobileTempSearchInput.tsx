import React from 'react'
import { TextField } from '@linagora/twake-mui'
import Tooltip from '@common/components/Tooltip'
import { PeopleSearch } from '@common/components/Attendees/PeopleSearch'
import { useCalendarSearchObjectTypes } from '@common/features/User/domainSettings'
import { User } from '@common/components/Attendees/types'
import { useI18n } from 'twake-i18n'
import { SearchState } from './utils/tempSearchUtil'

interface MobileTempSearchInputProps {
  tempUsers: User[]
  searchState: SearchState
  handleToggleEventPreview: () => void
  handleChange: (event: React.SyntheticEvent, users: User[]) => void
  handleSearchChange: ({ query, options, loading }: SearchState) => void
}

export const MobileTempSearchInput: React.FC<MobileTempSearchInputProps> = ({
  tempUsers,
  searchState,
  handleToggleEventPreview,
  handleChange,
  handleSearchChange
}) => {
  const { t } = useI18n()
  const objectTypes = useCalendarSearchObjectTypes()

  return (
    <Tooltip title={t('tooltip.availabilityPlaceholder')}>
      <span style={{ display: 'block', width: '100%' }}>
        <PeopleSearch
          objectTypes={objectTypes}
          selectedUsers={tempUsers}
          onChange={handleChange}
          onToggleEventPreview={handleToggleEventPreview}
          placeholder={t('peopleSearch.availabilityPlaceholder')}
          label={t('peopleSearch.availabilityPlaceholder')}
          hideOptions
          onSearchStateChange={handleSearchChange}
          inputValue={searchState.query}
          inputSlot={params => (
            <TextField
              {...params}
              autoFocus
              size="medium"
              sx={{
                '& .MuiOutlinedInput-notchedOutlined': {
                  border: 'none'
                },
                ...(tempUsers.length > 0
                  ? {
                      '& .MuiOutlinedInput-root': {
                        flexDirection: 'column',
                        alignItems: 'start',
                        '& .MuiInputBase-input': {
                          width: '100%'
                        }
                      }
                    }
                  : undefined)
              }}
            />
          )}
        />
      </span>
    </Tooltip>
  )
}
