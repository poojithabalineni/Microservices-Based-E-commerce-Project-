import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCart } from '../store/cart'
import { formatCurrency } from '../utils/formatCurrency'

export function CartPage() {
  const { items, setQuantity, remove } = useCart()
  const subtotal = items.reduce((total, item) => total + item.price * item.quantity, 0)

  if (!items.length) {
    return <section className="shell empty-page"><div className="empty-panel"><span className="empty-icon"><ShoppingBag size={28} /></span><h1>Your bag is taking a breather.</h1><p>Browse the collection and add something that feels just right.</p><Link className="button button-dark" to="/products">Explore products <ArrowRight size={17} /></Link></div></section>
  }

  return (
    <section className="shell cart-page">
      <div className="breadcrumb"><Link to="/">Home</Link><b>/</b><span>Your bag</span></div>
      <div className="section-heading cart-heading"><div><span className="eyebrow">Saved for you</span><h1>Your bag<span className="heading-period">.</span></h1></div><span className="catalog-count">{items.length} {items.length === 1 ? 'item' : 'items'}</span></div>
      <div className="cart-layout">
        <div className="cart-lines">
          {items.map((item) => (
            <article className="cart-line" key={item.product_id}>
              <Link to={`/products/${item.product_id}`} className="cart-line-image">
                {item.image_url ? <img src={item.image_url} alt={item.name} /> : <span><ShoppingBag size={24} /></span>}
              </Link>
              <div className="cart-line-info">
                <Link to={`/products/${item.product_id}`} className="product-title">{item.name}</Link>
                <span className="stock-label stock-in">{item.available_quantity} currently available</span>
                <div className="quantity-picker compact-picker">
                  <button aria-label={`Decrease ${item.name} quantity`} disabled={item.quantity <= 1} onClick={() => setQuantity(item.product_id, item.quantity - 1)}><Minus size={14} /></button>
                  <span>{item.quantity}</span>
                  <button aria-label={`Increase ${item.name} quantity`} disabled={item.quantity >= item.available_quantity} onClick={() => setQuantity(item.product_id, item.quantity + 1)}><Plus size={14} /></button>
                </div>
              </div>
              <div className="cart-line-end"><strong>{formatCurrency(item.price * item.quantity)}</strong><button className="remove-button" onClick={() => remove(item.product_id)} aria-label={`Remove ${item.name}`}><Trash2 size={16} /> Remove</button></div>
            </article>
          ))}
          <Link className="text-link continue-link" to="/products">Continue browsing <ArrowRight size={16} /></Link>
        </div>
        <aside className="summary-card">
          <span className="eyebrow">Order summary</span>
          <div className="summary-row"><span>Subtotal</span><strong>{formatCurrency(subtotal)}</strong></div>
          <div className="summary-row"><span>Shipping</span><span>Calculated at checkout</span></div>
          <div className="summary-divider" />
          <div className="summary-row summary-total"><strong>Estimated total</strong><strong>{formatCurrency(subtotal)}</strong></div>
          <p>Final stock availability is verified when you place your order.</p>
          <Link className="button button-dark full-button" to="/checkout">Continue to checkout <ArrowRight size={17} /></Link>
        </aside>
      </div>
    </section>
  )
}
