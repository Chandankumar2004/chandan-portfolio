import { motion } from "framer-motion";
import { FaArrowRight, FaClock } from "react-icons/fa6";

import { styles } from "../../styles";

const LabHero = () => (
  <section className={`relative overflow-hidden ${styles.paddingX}`}>
    <div aria-hidden='true' className='lab-glow -top-32 left-[10%] h-80 w-80 bg-[#915EFF]/40' />
    <div aria-hidden='true' className='lab-glow -right-24 top-24 h-72 w-72 bg-fuchsia-500/30 [animation-delay:2.5s]' />
    <div aria-hidden='true' className='lab-glow bottom-0 left-[45%] h-56 w-56 bg-blue-500/25 [animation-delay:5s]' />

    <div className='relative z-10 mx-auto max-w-4xl pb-16 pt-36 text-center sm:pt-40'>
      <motion.p
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className='neo-inset inline-flex rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#c4b5fd]'
      >
        Digital creations by Chandan
      </motion.p>
      <motion.h1
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.1, ease: "easeOut" }}
        className='mt-6 text-[42px] font-black leading-tight text-white sm:text-6xl lg:text-7xl'
      >
        Creative <span className='pink-text-gradient'>Lab.</span>
      </motion.h1>
      <motion.p
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2, ease: "easeOut" }}
        className='mx-auto mt-5 max-w-2xl text-base leading-8 text-secondary sm:text-lg'
      >
        Love letters, animations, 3D creations and UI designs — made by me.
        Preview them live, and grab the complete source code when you love one.
      </motion.p>
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.3, ease: "easeOut" }}
        className='mt-9 flex flex-wrap items-center justify-center gap-4'
      >
        <a
          href='#lab-featured'
          className='inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-7 py-3.5 text-base font-bold text-white shadow-[0_10px_35px_rgba(145,94,255,0.5)] transition hover:brightness-110'
        >
          Explore Creations <FaArrowRight size={15} />
        </a>
        <a
          href='#lab-latest'
          className='neo-raised inline-flex items-center gap-2 rounded-xl px-7 py-3.5 text-base font-bold text-white'
        >
          <FaClock size={15} /> Latest drops
        </a>
      </motion.div>
    </div>
  </section>
);

export default LabHero;
