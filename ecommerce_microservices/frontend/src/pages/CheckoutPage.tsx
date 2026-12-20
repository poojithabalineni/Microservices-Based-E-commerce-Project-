import { useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, ArrowRight, LockKeyhole, PackageCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { useToast } from '../hooks/useToast'
import { getApiError, orderApi } from '../services/api'
import { useCart } from '../store/cart'
import { formatCurrency } from '../utils/formatCurrency'

const checkoutSchema = z.object({
  customer_id: z.string().trim().min(1, 'Enter a customer reference to associate with this order.').max(200),
})
type CheckoutValues = z.infer<typeof checkoutSchema>

export function CheckoutPage() {
  const { items, clear } = useCart()
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()
  const toast = useToast()
  const cartSignature = JSON.stringify(items.map(({ product_id, quantity }) => ({ product_id, quantity })))
  const idempotencyKey = useMemo(() => {
    const storedSignature = sessionStorage.getItem('verdant-checkout-signature')
    const storedKey = sessionStorage.getItem('verdant-checkout-key')
    if (storedSignature === cartSignature && storedKey) return storedKey
    const key = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`
    sessionStorage.setItem('verdant-checkout-signature', cartSignature)
    sessionStorage.setItem('verdant-checkout-key', key)
    return key
  }, [cartSignature])
  const { register, handleSubmit, formState: { errors } } = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
  })
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0)

  async function submit(values: CheckoutValues) {
    setSubmitting(true)
    setSubmitError('')
    try {
      const order = await orderApi.create(
        values.customer_id,
        items.map(({ product_id, quantity }) => ({ product_id, quantity })),
        idempotencyKey,
      )
      clear()
      sessionStorage.removeItem('verdant-checkout-signature')
      sessionStorage.removeItem('verdant-checkout-key')
      toast('Your order has been placed')
      navigate(`/orders/${order.order_id}`)
    } catch (error) {
      setSubmitError(getApiError(error))
    } finally {
      setSubmitting(false)
    }
  }

  if (!items.length) return <section className="shell empty-page"><div className="empty-panel"><PackageCheck size={30} /><h1>Your bag is empty.</h1><p>Add a product before continuing to checkout.</p><Link className="button button-dark" to="/products">Browse products</Link></div></section>

  return (
    <section className="shell checkout-page">
      <Link to="/cart" className="back-link"><ArrowLeft size={16} /> Back to your bag</Link>
      <div className="section-heading"><div><span className="eyebrow">Almost there</span><h1>Checkout<span className="heading-period">.</span></h1></div></div>
      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={handleSubmit(submit)}>
          <div className="checkout-step"><span>01</span><div><h2>Order details</h2><p>We use this reference to retrieve your order from the Order Service.</p></div></div>
          <label className="field-label" htmlFor="customer-id">Customer reference</label>
          <input id="customer-id" className="form-input" placeholder="e.g. customer-123" autoComplete="username" {...register('customer_id')} />
          {errors.customer_id && <span className="field-error">{errors.customer_id.message}</span>}
          <div className="integration-note"><LockKeyhole size={17} /><span>Customer sign-in and saved addresses will be available when a User Service is connected. No password is requested or stored here.</span></div>
          {submitError && <div className="notice notice-error" role="alert">{submitError}</div>}
          <button className="button button-dark full-button submit-order" type="submit" disabled={submitting}>
            {submitting ? <><span className="button-spinner" /> Placing order…</> : <>Place order <ArrowRight size={17} /></>}
          </button>
          <p className="checkout-clarification">Order placement reserves inventory through the backend. Payment processing is not connected yet.</p>
        </form>
        <aside className="summary-card">
          <span className="eyebrow">Your order</span>
          <div className="checkout-items">
            {items.map((item) => <div className="checkout-item" key={item.product_id}><span>{item.name} <b>× {item.quantity}</b></span><strong>{formatCurrency(item.price * item.quantity)}</strong></div>)}
          </div>
          <div className="summary-divider" />
          <div className="summary-row summary-total"><strong>Total</strong><strong>{formatCurrency(total)}</strong></div>
          <div className="checkout-security"><PackageCheck size={16} /><span>Inventory is checked again by the Product Service.</span></div>
        </aside>
      </div>
    </section>
  )
}
