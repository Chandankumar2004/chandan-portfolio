import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FaEnvelopeOpenText, FaHeart } from "react-icons/fa6";

const HEARTS = [
  { left: "8%", size: 14, delay: 0, duration: 3.2 },
  { left: "20%", size: 10, delay: 0.7, duration: 2.6 },
  { left: "78%", size: 12, delay: 0.3, duration: 3.6 },
  { left: "88%", size: 16, delay: 1.1, duration: 3 },
  { left: "64%", size: 9, delay: 1.5, duration: 2.8 },
  { left: "34%", size: 11, delay: 2, duration: 3.4 },
];

const AnimatedLoveLetterPreview = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [recipient, setRecipient] = useState("My Love");
  const [message, setMessage] = useState("Every line of code reminds me of you — precise, beautiful, and impossible to forget.");

  return (
    <div className='relative flex h-full min-h-[420px] items-center justify-center overflow-hidden bg-gradient-to-br from-[#2a1245] via-[#1b0f33] to-[#0d0721] p-6'>
      {HEARTS.map((heart) => (
        <motion.span
          key={heart.left}
          aria-hidden='true'
          className='absolute text-rose-400/70'
          style={{ left: heart.left }}
          initial={{ bottom: "6%", opacity: 0 }}
          animate={{ bottom: ["6%", "88%"], opacity: [0, 1, 0] }}
          transition={{ duration: heart.duration, delay: heart.delay, repeat: Infinity, ease: "easeInOut" }}
        >
          <FaHeart size={heart.size} />
        </motion.span>
      ))}

      <div className='relative z-10 w-full max-w-md'>
        <AnimatePresence mode='wait'>
          {!isOpen ? (
            <motion.button
              key='sealed'
              type='button'
              onClick={() => setIsOpen(true)}
              initial={{ opacity: 0, y: 24, rotateX: 12 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              exit={{ opacity: 0, y: -16, scale: 0.96 }}
              transition={{ duration: 0.45, ease: "easeOut" }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className='w-full rounded-3xl border border-rose-300/30 bg-gradient-to-br from-rose-500/25 via-[#2a1245] to-violet-600/25 p-10 text-center shadow-[0_25px_60px_rgba(0,0,0,0.5)]'
              aria-label='Open the love letter'
            >
              <span className='mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-fuchsia-500 text-white shadow-[0_0_35px_rgba(244,63,94,0.55)]'>
                <FaHeart size={34} />
              </span>
              <span className='mt-6 block text-xl font-bold text-white'>A letter for you</span>
              <span className='mt-2 block text-sm text-secondary'>Tap the seal to open</span>
            </motion.button>
          ) : (
            <motion.div
              key='letter'
              initial={{ opacity: 0, y: 32, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className='rounded-lg bg-[#fff8ea] p-6 text-[#3b2350] shadow-[0_25px_70px_rgba(0,0,0,0.55)] sm:p-8'
            >
              <p className='text-center text-2xl font-bold'>Dear {recipient || "My Love"},</p>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.35, duration: 0.8 }}
                className='mt-4 text-center text-[15px] leading-7'
              >
                {message}
              </motion.p>
              <p className='mt-6 text-right text-sm font-semibold'>— made with code, sealed with love</p>
              <div className='mt-6 grid gap-3 sm:grid-cols-2'>
                <label className='text-xs font-bold uppercase tracking-wider text-[#7a5c94]'>
                  For
                  <input
                    type='text'
                    value={recipient}
                    onChange={(event) => setRecipient(event.target.value)}
                    maxLength={30}
                    className='mt-1.5 w-full rounded-lg border border-[#e5d3f2] bg-white px-3 py-2 text-sm normal-case tracking-normal text-[#3b2350] focus:outline-none focus:ring-2 focus:ring-rose-400/60'
                  />
                </label>
                <label className='text-xs font-bold uppercase tracking-wider text-[#7a5c94]'>
                  Message
                  <input
                    type='text'
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    maxLength={120}
                    className='mt-1.5 w-full rounded-lg border border-[#e5d3f2] bg-white px-3 py-2 text-sm normal-case tracking-normal text-[#3b2350] focus:outline-none focus:ring-2 focus:ring-rose-400/60'
                  />
                </label>
              </div>
              <button
                type='button'
                onClick={() => setIsOpen(false)}
                className='mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-5 py-2.5 text-sm font-bold text-white'
              >
                <FaEnvelopeOpenText size={14} /> Close letter
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default AnimatedLoveLetterPreview;
