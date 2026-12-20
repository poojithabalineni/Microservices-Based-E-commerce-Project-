import { useEffect, useState } from 'react'
import { ArrowLeft, Check, PackageCheck, PackageOpen, Truck } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useToast } from '../hooks/useToast'
import { getApiError, orderApi } from '../services/api'
import type { Order, OrderStatus } from '../types/api'
import { formatCurrency } from '../utils/formatCurrency'

const progress: OrderStatus[] = ['CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED']
const statusNames: Record<string, string> = {
  CONFIRMED: 'Order confirmed',
  PROCESSING: 'Being prepared',
  PACKED: 'Packed',
  SHIPPED: 'Shipped',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  FAILED: 'Order failed',
  PENDING: 'Order placed',
  PAYMENT_PENDING: 'Payment pending',
  CANCELLING: 'Cancellation pending',
}

export function OrderDetailsPage() {
  const { orderId = '' } = useParams()
  const [order, setOrder] = useState<Order>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [cancelling, setCancelling] = useState(false)
  const toast = useToast()

  useEffect(() => {
    orderApi.get(orderId)
      .then(setOrder)
      .catch((cause: unknown) => setError(getApiError(cause)))
      .finally(() => setLoading(false))
  }, [orderId])

  async function cancelOrder() {
    if (!order) return
    setCancelling(true)
    setError('')
    try {
      setOrder(await orderApi.cancel(order.order_id))
      toast('Order cancelled and inventory restoration requested')
    } catch (cause) {
      setError(getApiError(cause))
    } finally {
      setCancelling(false)
    }
  }

  if (loading) return <div className="shell loading-page"><div className="spinner" /><span>Loading your order…</span></div>
  if (error && !order) return <section className="shell"><div className="notice notice-error">{error}</div><Link className="text-link" to="/orders">Back to orders</Link></section>
  if (!order) return null

  const items = order.items?.length ? order.items : order.product_id ? [{
    product_id: order.product_id,
    product_name: order.product_name || 'Product',
    quantity: order.quantity || 1,
    unit_price: order.total_price,
    line_total: order.total_price,
  }] : []
  const currentStep = progress.indexOf(order.order_status)
  const canCancel = ['PENDING', 'PAYMENT_PENDING', 'CONFIRMED', 'PROCESSING'].includes(order.order_status)

  return (
    <section className="shell order-detail-page">
      <Link to="/orders" className="back-link"><ArrowLeft size={16} /> Back to orders</Link>
      <div className="order-detail-heading">
        <div><span className="eyebrow">Order details</span><h1>Order <span className="order-reference">#{order.order_id.slice(0, 12)}</span></h1><p>Placed {new Date(order.created_at).toLocaleString()}</p></div>
        <span className={`status-pill status-${order.order_status.toLowerCase()}`}>{statusNames[order.order_status] || order.order_status}</span>
      </div>
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      {order.order_status === 'CANCELLED' || order.order_status === 'FAILED' ? (
        <div className="cancellation-banner"><PackageOpen size={22} /><div><strong>{statusNames[order.order_status]}</strong><span>{order.order_status === 'CANCELLED' ? 'The order was cancelled.' : 'The order could not be completed.'}</span></div></div>
      ) : (
        <div className="tracking-panel">
          <div className="tracking-panel-heading"><div><span className="eyebrow">Order progress</span><h2>{statusNames[order.order_status] || order.order_status}</h2></div><Truck size={24} /></div>
          <div className="tracking-steps">
            {progress.map((step, index) => {
              const isComplete = currentStep >= index
              return <div className={`tracking-step ${isComplete ? 'step-complete' : ''} ${currentStep === index ? 'step-current' : ''}`} key={step}><span className="step-marker">{isComplete ? <Check size={13} /> : index + 1}</span><span>{statusNames[step]}</span></div>
            })}
          </div>
          <p className="tracking-note">Tracking reflects the current status recorded by the Order Service. Delivery carrier integration is not connected.</p>
        </div>
      )}
      <div className="order-detail-grid">
        <div className="order-items-panel"><h2>Items in this order</h2>{items.map((item) => <div className="order-item-row" key={item.product_id}><div className="order-item-icon"><PackageCheck size={19} /></div><div><strong>{item.product_name}</strong><span>Quantity {item.quantity} · {formatCurrency(item.unit_price)} each</span></div><strong>{formatCurrency(item.line_total)}</strong></div>)}</div>
        <aside className="summary-card"><span className="eyebrow">Summary</span><div className="summary-row"><span>Customer reference</span><strong>{order.customer_id}</strong></div><div className="summary-row summary-total"><strong>Order total</strong><strong>{formatCurrency(order.total_price)}</strong></div><div className="checkout-security"><PackageCheck size={16} /><span>Payment service is not connected; no payment status is inferred by this page.</span></div>{canCancel && <button className="button button-danger full-button" disabled={cancelling} onClick={cancelOrder}>{cancelling ? 'Cancelling…' : 'Cancel order'}</button>}</aside>
      </div>
    </section>
  )
}
