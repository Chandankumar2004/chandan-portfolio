import { FaMagnifyingGlass } from "react-icons/fa6";

const SearchBar = ({ value, onChange }) => (
  <form role='search' className='relative flex-1' onSubmit={(event) => event.preventDefault()}>
    <label htmlFor='lab-search' className='sr-only'>
      Search creations
    </label>
    <FaMagnifyingGlass size={15} className='pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-secondary' />
    <input
      id='lab-search'
      type='search'
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder='Search creations...'
      className='neo-inset w-full rounded-full py-3 pl-11 pr-4 text-sm text-white placeholder:text-secondary focus:outline-none focus:ring-2 focus:ring-[#915EFF]/60'
    />
  </form>
);

export default SearchBar;
