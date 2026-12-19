import { useEffect, useMemo } from "react";
import { MotionConfig } from "framer-motion";
import { useSearchParams } from "react-router-dom";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import LabHero from "../components/lab/LabHero";
import FilterBar from "../components/lab/FilterBar";
import FeaturedProducts from "../components/lab/FeaturedProducts";
import LatestProducts from "../components/lab/LatestProducts";
import catalogueData from "../lab/data/products.json";
import {
  PRICE_FILTERS,
  SORT_OPTIONS,
  applyFilters,
  getPublishedProducts,
  sortByLatest,
  withCategoryLabels,
} from "../lab/lib/catalogue";
import { styles } from "../styles";

const DEFAULT_PARAMS = { q: "", category: "all", price: "all", sort: "latest" };

const CreativeLab = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    document.title = "Creative Lab | Chandan Kumar";
    return () => {
      document.title = "Chandan Kumar | Full-Stack Developer";
    };
  }, []);

  const query = searchParams.get("q") || "";
  const rawCategory = searchParams.get("category") || "all";
  const category = catalogueData.categories.some((item) => item.id === rawCategory) ? rawCategory : "all";
  const rawPrice = searchParams.get("price") || "all";
  const price = PRICE_FILTERS.includes(rawPrice) ? rawPrice : "all";
  const rawSort = searchParams.get("sort") || "latest";
  const sort = SORT_OPTIONS.includes(rawSort) ? rawSort : "latest";

  const updateParams = (partial) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        Object.entries(partial).forEach(([key, value]) => {
          if (!value || value === DEFAULT_PARAMS[key]) next.delete(key);
          else next.set(key, value);
        });
        return next;
      },
      { replace: true }
    );
  };

  const resetFilters = () => setSearchParams({}, { replace: true });

  const hasActiveFilters =
    query.trim() !== "" || category !== "all" || price !== "all" || sort !== "latest";

  const totalPublished = useMemo(
    () => getPublishedProducts(catalogueData.products).length,
    []
  );

  const filteredProducts = useMemo(
    () =>
      withCategoryLabels(
        applyFilters(catalogueData.products, { query, category, price, sort }),
        catalogueData.categories
      ),
    [query, category, price, sort]
  );

  const featuredProducts = useMemo(
    () => filteredProducts.filter((product) => product.featured),
    [filteredProducts]
  );

  const nonFeaturedProducts = useMemo(
    () => filteredProducts.filter((product) => !product.featured),
    [filteredProducts]
  );

  const latestProducts = useMemo(
    () => sortByLatest(filteredProducts).slice(0, 6),
    [filteredProducts]
  );

  // Only show "Latest" section if there are non-featured products
  // or if total products > 1 (to avoid duplicate with featured)
  const showLatestSection = nonFeaturedProducts.length > 0 || filteredProducts.length > 1;

  return (
    <MotionConfig reducedMotion='user'>
      <div className='bg-primary relative z-0 min-h-screen'>
        <Navbar />
        <main>
          <LabHero />

          <div className={`relative z-10 mx-auto w-full max-w-7xl ${styles.paddingX}`}>
            <FilterBar
              categories={catalogueData.categories}
              activeCategory={category}
              onCategoryChange={(value) => updateParams({ category: value })}
              searchQuery={query}
              onSearchChange={(value) => updateParams({ q: value })}
              sort={sort}
              onSortChange={(value) => updateParams({ sort: value })}
              priceFilter={price}
              onPriceChange={(value) => updateParams({ price: value })}
              resultCount={filteredProducts.length}
              totalCount={totalPublished}
              hasActiveFilters={hasActiveFilters}
              onResetFilters={resetFilters}
            />
          </div>

          <FeaturedProducts
            products={featuredProducts}
            hasActiveFilters={hasActiveFilters}
            onResetFilters={resetFilters}
          />
          {showLatestSection && (
            <LatestProducts
              products={latestProducts}
              hasActiveFilters={hasActiveFilters}
              onResetFilters={resetFilters}
            />
          )}

          {filteredProducts.length === 0 && !hasActiveFilters && (
            <section className={`mx-auto mt-16 max-w-7xl ${styles.paddingX}`} aria-label="Coming Soon">
              <div className="neo-surface rounded-3xl p-8 sm:p-12 text-center border border-white/10">
                <h2 className="text-2xl font-bold text-white sm:text-3xl">More Creations Coming Soon</h2>
                <p className="mt-4 text-lg text-secondary max-w-2xl mx-auto">
                  We're crafting new cinematic 3D experiences for Creative Lab.
                  Subscribe for updates or check back later.
                </p>
                <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                  <button className="neo-raised inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-6 py-3 text-sm font-bold text-white">
                    Notify Me
                  </button>
                  <a href="/#contact" className="neo-raised inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white">
                    Get in Touch
                  </a>
                </div>
              </div>
            </section>
          )}
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
};

export default CreativeLab;
