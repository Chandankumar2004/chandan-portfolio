import { useEffect } from "react";
import { Link } from "react-router-dom";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { styles } from "../styles";

const NotFound = () => {
  useEffect(() => {
    document.title = "Page Not Found | Chandan Kumar";
    return () => {
      document.title = "Chandan Kumar | Full-Stack Developer";
    };
  }, []);

  return (
    <div className='relative z-0 flex min-h-screen flex-col bg-primary'>
      <Navbar />
      <main className={`mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center ${styles.padding} pt-32`}>
        <p className={styles.sectionSubText}>Error 404</p>
        <h1 className={styles.sectionHeadText}>Page not found.</h1>
        <p className='mt-4 max-w-2xl text-[17px] leading-[30px] text-secondary'>
          The page you are looking for does not exist or may have moved.
        </p>
        <div className='mt-8 flex flex-wrap gap-4'>
          <Link
            to='/'
            className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'
          >
            Back to portfolio
          </Link>
          <Link
            to='/lab'
            className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-cyan-100'
          >
            Visit Creative Lab
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default NotFound;
