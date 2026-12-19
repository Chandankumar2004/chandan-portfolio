const CategoryTabs = ({ categories, activeCategory, onCategoryChange }) => (
  <div role='group' aria-label='Filter creations by category' className='flex flex-wrap gap-2'>
    {categories.map((category) => {
      const isActive = category.id === activeCategory;
      return (
        <button
          key={category.id}
          type='button'
          aria-pressed={isActive}
          onClick={() => onCategoryChange(category.id)}
          className={
            isActive
              ? "rounded-full bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-4 py-2 text-sm font-bold text-white shadow-[0_0_20px_rgba(145,94,255,0.5)]"
              : "neo-inset rounded-full px-4 py-2 text-sm font-semibold text-secondary transition hover:text-white"
          }
        >
          {category.label}
        </button>
      );
    })}
  </div>
);

export default CategoryTabs;
