import { Box, type AutocompleteRenderInputParams } from '@linagora/twake-mui'
import { useState } from 'react'
import { PeopleSearch } from '@common/components/Attendees/PeopleSearch'
import { MobileSearchDialog } from './MobileSearchDialog'
import { SearchTextField } from './MobileSearchFieldText'
import { useFilterSearch } from './useMobileSearch'

const SEARCH_OBJECT_TYPES = ['user', 'contact']

// The menubar is a single row: keep the Clear button beside the typed text
// instead of wrapping it onto a second line below the header.
const SINGLE_LINE_INPUT_STYLES = {
  '& .MuiAutocomplete-inputRoot.MuiOutlinedInput-root': {
    py: 0,
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'nowrap',
    flexDirection: 'row'
  },
  '& .MuiInputBase-input': {
    maxWidth: 'none'
  }
}

const MobileSearchBar: React.FC = () => {
  const [dialogOpen, setDialogOpen] = useState(false)

  const {
    inputQuery,
    setInputQuery,
    searchState,
    selectedContacts,
    filters,
    handleSearch,
    handleSearchChange,
    handleContactSelect,
    handleShow
  } = useFilterSearch('organizers', setDialogOpen, true)

  return (
    <>
      <Box
        className="u-pos-relative u-w-100"
        sx={{
          transition: 'width 0.25s ease-out'
        }}
      >
        <PeopleSearch
          autoHighlight={false}
          selectedUsers={selectedContacts}
          onChange={(_event, users) => handleContactSelect(users)}
          hideOptions
          showCurrentUser
          inputValue={inputQuery}
          onSearchStateChange={handleSearchChange}
          objectTypes={SEARCH_OBJECT_TYPES}
          onToggleEventPreview={() => {}}
          inputStyles={SINGLE_LINE_INPUT_STYLES}
          customRenderInput={(
            params: AutocompleteRenderInputParams,
            query: string,
            setQuery
          ) => (
            <SearchTextField
              params={params}
              query={query}
              setQuery={setQuery}
              selectedContacts={selectedContacts}
              onQueryChange={setInputQuery}
              onEnter={() => void handleSearch(query, filters)}
              onClear={() => {
                setQuery('')
                setInputQuery('')
                void handleSearch('', filters)
              }}
            />
          )}
        />
      </Box>
      <MobileSearchDialog
        open={dialogOpen}
        onShow={handleShow}
        showSearchButton={!!inputQuery || filters.organizers.length > 0}
        options={searchState.options ?? []}
        selectedUsers={selectedContacts}
        onOptionClick={user =>
          handleContactSelect([
            ...selectedContacts,
            { displayName: user.displayName, email: user.email }
          ])
        }
      />
    </>
  )
}

export default MobileSearchBar
