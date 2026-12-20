import { useEffect, useState } from 'react'
import { ArrowDownRight, ArrowRight, BadgeCheck, Leaf, PackageCheck, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProductCard } from '../components/ProductCard'
import { getApiError, productApi } from '../services/api'
import type { Product } from '../types/api'

export function HomePage() {
  const [products, setProducts] = useState<Product[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    productApi.list({ sort_by: 'popularity', sort_order: 'desc', page_size: 8 })
      .then(setProducts)
      .catch((cause: unknown) => setError(getApiError(cause)))
      .finally(() => setLoading(false))
  }, [])

  return (
    <>
      <section className="hero-section">
        <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
        <div className="shell hero-content">
          <div className="hero-copy">
            <span className="eyebrow"><Sparkles size={14} /> A little more intentional</span>
            <h1>Good things,<br /><em>well chosen.</em></h1>
            <p>Discover everyday pieces made to bring a little more joy to the way you live.</p>
            <Link className="button button-dark" to="/products">Explore the collection <ArrowRight size={17} /></Link>
            <div className="hero-trust"><BadgeCheck size={17} /><span>Thoughtful products. Easy ordering.</span></div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="hero-art-card"><Leaf size={82} strokeWidth={0.9} /></div>
            <div className="hero-sticker"><span>FIND YOUR</span><strong>everyday<br />favorite</strong><ArrowDownRight size={21} /></div>
            <div className="hero-art-caption">CURATED FOR YOUR EVERYDAY</div>
          </div>
        </div>
        <div className="hero-index">01 <span /> 03</div>
      </section>

      <section className="benefit-strip">
        <div className="shell benefit-grid">
          <div><PackageCheck size={19} /><span>Simple ordering</span></div>
          <div><Leaf size={19} /><span>Products picked with care</span></div>
          <div><BadgeCheck size={19} /><span>Inventory checked at checkout</span></div>
        </div>
      </section>

      <section className="section shell">
        <div className="section-heading">
          <div><span className="eyebrow">A good place to start</span><h2>Popular right now<span className="heading-period">.</span></h2></div>
          <Link className="text-link" to="/products">Shop all products <ArrowRight size={16} /></Link>
        </div>
        {error ? <div className="notice notice-error">{error}</div> : null}
        {loading ? <div className="product-grid">{[1, 2, 3, 4].map((item) => <div className="skeleton-card" key={item}><div className="skeleton-photo" /><div className="skeleton-line" /><div className="skeleton-line short" /></div>)}</div> : null}
        {!loading && !error && products.length === 0 ? (
          <div className="empty-panel"><Leaf size={26} /><h3>Your next favorite is waiting</h3><p>There are no products in the catalog yet. Add one through the store manager to get started.</p><Link className="button button-outline" to="/admin">Open store manager</Link></div>
        ) : null}
        {!loading && products.length > 0 ? <div className="product-grid">{products.map((product) => <ProductCard key={product.product_id} product={product} />)}</div> : null}
      </section>

      <section className="editorial-band">
        <div className="shell editorial-content">
          <div className="editorial-symbol"><Leaf size={50} strokeWidth={1} /></div>
          <div><span className="eyebrow">Less scrolling, better finding</span><h2>Useful things.<br /><em>No fuss.</em></h2><p>Browse the collection and find what fits your day.</p><Link className="text-link light-link" to="/products">See what’s in store <ArrowRight size={16} /></Link></div>
          <div className="editorial-number">V / 01</div>
        </div>
      </section>
    </>
  )
}
