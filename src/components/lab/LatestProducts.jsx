import { styles } from "../../styles";
import ProductCard, { ProductCardSkeleton } from "./ProductCard";
import EmptyState from "./EmptyState";

const LatestProducts = ({ products, loading = false, hasActiveFilters = false, onResetFilters }) => (
  <section id='lab-latest' aria-label='Latest creations' className={`mx-auto w-full max-w-7xl scroll-mt-28 ${styles.paddingX} pb-20`}>
    <p className={styles.sectionSubText}>Fresh drops</p>
    <h2 className={styles.sectionHeadText}>Latest creations.</h2>
    <div className='mt-10'>
      {loading ? (
        <div className='grid gap-6 sm:grid-cols-2 lg:grid-cols-3' aria-label='Loading latest creations'>
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <ProductCardSkeleton key={item} />
          ))}
        </div>
      ) : products.length > 0 ? (
        <div className='grid gap-6 sm:grid-cols-2 lg:grid-cols-3'>
          {products.map((product, index) => (
            <ProductCard key={product.id} product={product} index={index} />
          ))}
        </div>
      ) : (
        <EmptyState
          title={hasActiveFilters ? "No creations match your filters" : "No creations yet"}
          message={
            hasActiveFilters
              ? "Try a different search term or reset the filters to see all creations."
              : "New demo creations will appear here as they are published."
          }
          actionLabel={hasActiveFilters ? "Reset filters" : undefined}
          onAction={hasActiveFilters ? onResetFilters : undefined}
        />
      )}
    </div>
  </section>
);

export default LatestProducts;
