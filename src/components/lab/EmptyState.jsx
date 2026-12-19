import { FaMagnifyingGlass } from "react-icons/fa6";

import { styles } from "../../styles";

const EmptyState = ({
  title = "No creations found",
  message = "Try a different search or category.",
  actionLabel,
  onAction,
}) => (
  <div className='neo-surface rounded-3xl border-dashed p-10 text-center sm:p-14'>
    <span className='neo-raised mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-[#c4b5fd]'>
      <FaMagnifyingGlass size={26} />
    </span>
    <h3 className={`${styles.sectionSubText} mt-6 !text-white`}>{title}</h3>
    <p className='mx-auto mt-2 max-w-md text-sm leading-6 text-secondary'>{message}</p>
    {actionLabel && onAction && (
      <button
        type='button'
        onClick={onAction}
        className='neo-raised mt-6 rounded-xl px-5 py-3 text-sm font-bold text-white'
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export default EmptyState;
