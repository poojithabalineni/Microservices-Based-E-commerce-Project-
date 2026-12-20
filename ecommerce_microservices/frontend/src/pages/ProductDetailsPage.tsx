import { useEffect, useState } from 'react'
import { ArrowLeft, Image as ImageIcon, Minus, Plus, ShoppingBag, Star } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../hooks/useToast'
import { useCart } from '../store/cart'
import { getApiError, productApi } from '../services/api'
import type { Product } from '../types/api'
import { formatCurrency } from '../utils/formatCurrency'

export function ProductDetailsPage() {
  const { productId = '' } = useParams()
  const [product, setProduct] = useState<Product>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [quantity, setQuantity] = useState(1)
  const add = useCart((state) => state.add)
  const toast = useToast()
  const navigate = useNavigate()

  useEffect(() => {
    setLoading(true)
    productApi.get(productId)
      .then(setProduct)
      .catch((cause: unknown) => setError(getApiError(cause)))
      .finally(() => setLoading(false))
  }, [productId])

  if (loading) return <div className="shell loading-page"><div className="spinner" /><span>Finding your product…</span></div>
  if (error || !product) return <div className="shell"><div className="notice notice-error">{error || 'Product not found.'}</div><Link className="text-link" to="/products">Back to shop</Link></div>

  const inStock = product.available && product.quantity > 0
  const addProduct = () => {
    add(product, quantity)
    toast(`${product.name} added to your bag`)
  }

  return (
    <section className="shell detail-page">
      <Link to="/products" className="back-link"><ArrowLeft size={16} /> Back to the collection</Link>
      <div className="detail-layout">
        <div className="detail-image">
          {product.image_urls[0] ? <img src={product.image_urls[0]} alt={product.name} /> : <div className="image-empty"><ImageIcon size={56} /><span>Product image</span></div>}
          {product.image_urls.length > 1 && <div className="detail-thumbnails">{product.image_urls.map((image, index) => <img src={image} alt={`${product.name} view ${index + 1}`} key={`${image}-${index}`} />)}</div>}
        </div>
        <div className="detail-copy">
          <span className="eyebrow">{product.brand || product.category}{product.subcategory ? ` / ${product.subcategory}` : ''}</span>
          <h1>{product.name}</h1>
          <div className="detail-rating"><span className="rating"><Star size={15} fill="currentColor" /> {product.rating.toFixed(1)}</span><span>Catalog rating</span></div>
          <div className="detail-price">{formatCurrency(product.price)}</div>
          <p className="detail-description">{product.description || 'A considered choice for everyday use.'}</p>
          {Object.keys(product.specifications).length > 0 && <dl className="spec-list">{Object.entries(product.specifications).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}
          <div className={`availability ${inStock ? 'stock-in' : 'stock-out'}`}><span className="availability-dot" />{inStock ? `${product.quantity} in stock` : 'Currently unavailable'}</div>
          <div className="purchase-row">
            <div className="quantity-picker">
              <button aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((value) => value - 1)}><Minus size={15} /></button>
              <span>{quantity}</span>
              <button aria-label="Increase quantity" disabled={!inStock || quantity >= product.quantity} onClick={() => setQuantity((value) => value + 1)}><Plus size={15} /></button>
            </div>
            <button className="button button-dark" disabled={!inStock} onClick={addProduct}><ShoppingBag size={17} /> Add to bag</button>
          </div>
          <button className="button button-primary full-button" disabled={!inStock} onClick={() => { add(product, quantity); navigate('/checkout') }}>Buy now</button>
          <div className="detail-footnote">Availability is rechecked by the Product Service when an order is submitted.</div>
        </div>
      </div>
    </section>
  )
}
