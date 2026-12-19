import { styles } from "../../styles";
import ProductCard, { ProductCardSkeleton } from "./ProductCard";
import EmptyState from "./EmptyState";

const FeaturedProducts = ({ products, loading = false, hasActiveFilters = false, onResetFilters }) => (
  <section id='lab-featured' aria-label='Featured creations' className={`mx-auto w-full max-w-7xl scroll-mt-28 ${styles.paddingX} py-16`}>
    <p className={styles.sectionSubText}>Hand picked</p>
    <h2 className={styles.sectionHeadText}>Featured creations.</h2>
    <div className='mt-10'>
      {loading ? (
        <div className='grid gap-6 sm:grid-cols-2 lg:grid-cols-3' aria-label='Loading featured creations'>
          {[0, 1, 2].map((item) => (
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
          title={hasActiveFilters ? "No featured creations match your filters" : "No featured creations yet"}
          message={
            hasActiveFilters
              ? "No featured demo creations match the current search and filters."
              : "Featured demo creations will appear here soon."
          }
          actionLabel={hasActiveFilters ? "Reset filters" : undefined}
          onAction={hasActiveFilters ? onResetFilters : undefined}
        />
      )}
    </div>
  </section>
);

export default FeaturedProducts;
