import { ArrowUpRight, Image as ImageIcon, ShoppingBag, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Product } from '../types/api'
import { useCart } from '../store/cart'
import { useToast } from '../hooks/useToast'
import { formatCurrency } from '../utils/formatCurrency'

export function ProductCard({ product }: { product: Product }) {
  const add = useCart((state) => state.add)
  const toast = useToast()
  const inStock = product.available && product.quantity > 0

  return (
    <article className="product-card">
      <Link className="product-photo" to={`/products/${product.product_id}`} aria-label={`View ${product.name}`}>
        {product.image_urls[0] ? (
          <img src={product.image_urls[0]} alt={product.name} loading="lazy" />
        ) : (
          <div className="image-empty"><ImageIcon size={34} strokeWidth={1.4} /><span>Product image</span></div>
        )}
        {product.category && <span className="photo-tag">{product.category}</span>}
        <span className="photo-arrow"><ArrowUpRight size={17} /></span>
      </Link>
      <div className="product-card-copy">
        <div className="product-card-overline">
          <span>{product.brand || product.category}</span>
          <span className="rating"><Star size={13} fill="currentColor" /> {product.rating.toFixed(1)}</span>
        </div>
        <Link to={`/products/${product.product_id}`} className="product-title">{product.name}</Link>
        <div className="product-card-bottom">
          <div>
            <strong className="price">{formatCurrency(product.price)}</strong>
            <span className={`stock-label ${inStock ? 'stock-in' : 'stock-out'}`}>
              {inStock ? `${product.quantity} available` : 'Out of stock'}
            </span>
          </div>
          <button
            className="icon-button add-button"
            aria-label={`Add ${product.name} to cart`}
            disabled={!inStock}
            onClick={() => {
              add(product)
              toast(`${product.name} added to your bag`)
            }}
          >
            <ShoppingBag size={17} />
          </button>
        </div>
      </div>
    </article>
  )
}
