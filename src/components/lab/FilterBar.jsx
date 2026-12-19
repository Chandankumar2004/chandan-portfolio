import { FaChevronDown, FaRotateLeft } from "react-icons/fa6";

import CategoryTabs from "./CategoryTabs";
import SearchBar from "./SearchBar";

const PRICE_OPTIONS = [
  { id: "all", label: "All prices" },
  { id: "free", label: "Free" },
  { id: "paid", label: "Paid" },
];

const FilterBar = ({
  categories,
  activeCategory,
  onCategoryChange,
  searchQuery,
  onSearchChange,
  sort,
  onSortChange,
  priceFilter,
  onPriceChange,
  resultCount,
  totalCount,
  hasActiveFilters,
  onResetFilters,
}) => (
  <section aria-label='Product filters' className='neo-surface rounded-3xl p-4 sm:p-5'>
    <div className='flex flex-col gap-3 sm:flex-row sm:items-center'>
      <SearchBar value={searchQuery} onChange={onSearchChange} />
      <div className='relative shrink-0'>
        <label htmlFor='lab-sort' className='sr-only'>
          Sort creations
        </label>
        <FaChevronDown size={14} className='pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-secondary' />
        <select
          id='lab-sort'
          value={sort}
          onChange={(event) => onSortChange(event.target.value)}
          className='neo-inset w-full cursor-pointer appearance-none rounded-full py-3 pl-4 pr-10 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#915EFF]/60 sm:w-auto'
        >
          <option value='latest'>Latest</option>
          <option value='oldest'>Oldest</option>
          <option value='price-asc'>Price: low to high</option>
          <option value='price-desc'>Price: high to low</option>
          <option value='name-asc'>Name: A–Z</option>
        </select>
      </div>
    </div>

    <div className='mt-4 flex flex-wrap items-center justify-between gap-3'>
      <CategoryTabs categories={categories} activeCategory={activeCategory} onCategoryChange={onCategoryChange} />
      <div role='group' aria-label='Filter by price' className='neo-inset flex rounded-full p-1'>
        {PRICE_OPTIONS.map((option) => {
          const isActive = option.id === priceFilter;
          return (
            <button
              key={option.id}
              type='button'
              aria-pressed={isActive}
              onClick={() => onPriceChange(option.id)}
              className={
                isActive
                  ? "rounded-full bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-3.5 py-1.5 text-xs font-bold text-white sm:text-sm"
                  : "rounded-full px-3.5 py-1.5 text-xs font-semibold text-secondary transition hover:text-white sm:text-sm"
              }
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>

    <div className='mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3'>
      <p className='text-sm font-semibold leading-5 text-[#e6e0ff]' role='status'>
        Showing {resultCount} of {totalCount} creations
      </p>
      {hasActiveFilters && (
        <button
          type='button'
          onClick={onResetFilters}
          className='inline-flex items-center gap-1.5 text-xs font-bold text-[#c4b5fd] transition hover:text-white'
        >
          <FaRotateLeft size={11} /> Reset filters
        </button>
      )}
    </div>
  </section>
);

export default FilterBar;
