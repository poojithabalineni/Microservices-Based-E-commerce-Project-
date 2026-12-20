import { useState } from 'react'
import { ArrowRight, PackageSearch, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getApiError, orderApi } from '../services/api'
import type { Order } from '../types/api'
import { formatCurrency } from '../utils/formatCurrency'

export function OrdersPage() {
  const [customerId, setCustomerId] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')

  async function findOrders(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!customerId.trim()) return
    setLoading(true)
    setError('')
    setSearched(true)
    try {
      setOrders(await orderApi.list(customerId.trim()))
    } catch (cause) {
      setError(getApiError(cause))
      setOrders([])
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="shell orders-page">
      <div className="breadcrumb"><Link to="/">Home</Link><b>/</b><span>Orders</span></div>
      <div className="orders-intro"><span className="eyebrow">A little peace of mind</span><h1>Your orders<span className="heading-period">.</span></h1><p>Enter the customer reference used at checkout to find your orders.</p></div>
      <form className="order-search-form" onSubmit={findOrders}>
        <Search size={18} />
        <input aria-label="Customer reference" placeholder="Customer reference" value={customerId} onChange={(event) => setCustomerId(event.target.value)} />
        <button className="button button-dark" disabled={loading || !customerId.trim()}>{loading ? 'Searching…' : 'Find orders'} <ArrowRight size={16} /></button>
      </form>
      <div className="integration-note"><PackageSearch size={17} /><span>Sign-in and private customer profiles are not available until the User Service is implemented.</span></div>
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      {loading && <div className="loading-page"><div className="spinner" /><span>Looking for your orders…</span></div>}
      {!loading && searched && orders.length === 0 && !error && <div className="empty-panel orders-empty"><PackageSearch size={28} /><h3>No orders found</h3><p>Check that the customer reference matches the one used at checkout.</p></div>}
      {!loading && orders.length > 0 && (
        <div className="orders-list">
          {orders.map((order) => (
            <article className="order-card" key={order.order_id}>
              <div className="order-card-top"><div><span className="eyebrow">Placed {new Date(order.created_at).toLocaleDateString()}</span><strong>Order {order.order_id.slice(0, 8)}</strong></div><span className={`status-pill status-${order.order_status.toLowerCase()}`}>{order.order_status.replace(/_/g, ' ')}</span></div>
              <div className="order-card-bottom"><span>{order.items?.length || 1} item(s) · {formatCurrency(order.total_price)}</span><Link className="text-link" to={`/orders/${order.order_id}`}>View details <ArrowRight size={15} /></Link></div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
