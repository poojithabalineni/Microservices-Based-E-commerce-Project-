import { useEffect, useMemo, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { ProductCard } from '../components/ProductCard'
import { getApiError, productApi } from '../services/api'
import type { Product } from '../types/api'

export function ProductsPage() {
  const [params, setParams] = useSearchParams()
  const search = params.get('search') || ''
  const category = params.get('category') || ''
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [sortBy, setSortBy] = useState<'popularity' | 'price' | 'rating'>('popularity')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [hasNext, setHasNext] = useState(false)

  useEffect(() => {
    productApi.list({ page_size: 100 })
      .then((items) => setCategories([...new Set(items.map((item) => item.category).filter(Boolean))].sort()))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    setLoading(true)
    setError('')
    const query = {
      search: search || undefined,
      category: category || undefined,
      min_price: minPrice ? Number(minPrice) : undefined,
      max_price: maxPrice ? Number(maxPrice) : undefined,
      sort_by: sortBy,
      sort_order: sortOrder,
      page,
      page_size: 12,
    }
    Promise.all([
      productApi.list(query),
      productApi.list({ ...query, page: page + 1 }),
    ])
      .then(([items, nextPage]) => {
        setProducts(items)
        setHasNext(nextPage.length > 0)
      })
      .catch((cause: unknown) => setError(getApiError(cause)))
      .finally(() => setLoading(false))
  }, [search, category, minPrice, maxPrice, sortBy, sortOrder, page, refresh])

  const heading = useMemo(() => search ? `Results for “${search}”` : category || 'Shop all', [search, category])

  function chooseCategory(value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set('category', value)
    else next.delete('category')
    setParams(next)
    setPage(1)
  }

  return (
    <section className="shell catalog-page">
      <div className="breadcrumb"><span>Home</span><b>/</b><span>Shop</span></div>
      <div className="catalog-title-row">
        <div><span className="eyebrow">The collection</span><h1>{heading}<span className="heading-period">.</span></h1><p>Find something useful, lovely, and just right for you.</p></div>
        <span className="catalog-count">{loading ? 'Loading…' : `${products.length}${hasNext ? '+' : ''} products`}</span>
      </div>
      <div className="catalog-controls">
        <label className="filter-control"><SlidersHorizontal size={16} /><span>Category</span>
          <select aria-label="Filter by category" value={category} onChange={(event) => chooseCategory(event.target.value)}>
            <option value="">All categories</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="filter-control"><span>Price from</span><input aria-label="Minimum price" min="0" type="number" placeholder="$0" value={minPrice} onChange={(event) => { setMinPrice(event.target.value); setPage(1) }} /></label>
        <label className="filter-control"><span>to</span><input aria-label="Maximum price" min="0" type="number" placeholder="Any" value={maxPrice} onChange={(event) => { setMaxPrice(event.target.value); setPage(1) }} /></label>
        <label className="filter-control sort-control"><span>Sort by</span>
          <select aria-label="Sort products" value={`${sortBy}-${sortOrder}`} onChange={(event) => { const [field, direction] = event.target.value.split('-'); setSortBy(field as typeof sortBy); setSortOrder(direction as typeof sortOrder); setPage(1) }}>
            <option value="popularity-desc">Popular</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="rating-desc">Top rated</option>
          </select>
        </label>
        {(search || category || minPrice || maxPrice) && <button className="clear-filters" onClick={() => { setParams({}); setMinPrice(''); setMaxPrice(''); setPage(1) }}><X size={14} /> Clear filters</button>}
      </div>
      {error && <div className="notice notice-error">{error}<button onClick={() => setRefresh((current) => current + 1)}>Try again</button></div>}
      {loading && <div className="product-grid">{[1, 2, 3, 4].map((item) => <div className="skeleton-card" key={item}><div className="skeleton-photo" /><div className="skeleton-line" /><div className="skeleton-line short" /></div>)}</div>}
      {!loading && !error && products.length === 0 && <div className="empty-panel"><SlidersHorizontal size={26} /><h3>No matching products</h3><p>Try adjusting your search or clearing the filters.</p><button className="button button-outline" onClick={() => { setParams({}); setMinPrice(''); setMaxPrice('') }}>Clear filters</button></div>}
      {!loading && products.length > 0 && <div className="product-grid">{products.map((product) => <ProductCard key={product.product_id} product={product} />)}</div>}
      <div className="pagination">
        <button className="button button-outline" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</button>
        <span>Page {page}</span>
        <button className="button button-outline" disabled={!hasNext || loading} onClick={() => setPage((current) => current + 1)}>Next</button>
      </div>
    </section>
  )
}
