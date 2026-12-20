import { useCallback, useEffect, useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, ArrowRight, Boxes, CircleDollarSign, ClipboardList, PackagePlus, Pencil, Plus, ShoppingBag, Trash2, Users, X } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useToast } from '../hooks/useToast'
import { getApiError, orderApi, productApi } from '../services/api'
import type { Order, Product, ProductInput } from '../types/api'
import { formatCurrency } from '../utils/formatCurrency'

const productSchema = z.object({
  name: z.string().trim().min(1, 'Enter a product name.').max(200),
  description: z.string().max(2000),
  price: z.string().refine((value) => Number(value) > 0, 'Price must be greater than zero.'),
  quantity: z.string().refine((value) => Number.isInteger(Number(value)) && Number(value) >= 0, 'Stock must be zero or more.'),
  category: z.string().trim().min(1, 'Enter a category.').max(100),
  brand: z.string().max(100),
  image_urls: z.string(),
})
type ProductFormValues = z.infer<typeof productSchema>

const statusTransitions: Record<string, string[]> = {
  PENDING: ['PAYMENT_PENDING', 'CONFIRMED', 'FAILED', 'CANCELLED'],
  PAYMENT_PENDING: ['CONFIRMED', 'FAILED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['PACKED', 'CANCELLED'],
  PACKED: ['SHIPPED'],
  SHIPPED: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
}

export function AdminPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Product>()
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<'overview' | 'products' | 'orders'>('overview')
  const toast = useToast()
  const { register, handleSubmit, reset, formState: { errors } } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: { name: '', description: '', price: '', quantity: '0', category: '', brand: '', image_urls: '' },
  })

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const productList: Product[] = []
      let page = 1
      let pageItems: Product[]
      do {
        pageItems = await productApi.list({ page, page_size: 100 })
        productList.push(...pageItems)
        page += 1
      } while (pageItems.length === 100)
      const orderList = await orderApi.list('')
      setProducts(productList)
      setOrders(orderList)
    } catch (cause) {
      setError(getApiError(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const lowStock = useMemo(() => products.filter((product) => product.quantity <= product.low_stock_threshold), [products])
  const revenue = orders.filter((order) => !['CANCELLED', 'FAILED'].includes(order.order_status)).reduce((total, order) => total + order.total_price, 0)
  const customers = new Set(orders.map((order) => order.customer_id)).size

  function openCreate() {
    setEditing(undefined)
    reset({ name: '', description: '', price: '', quantity: '0', category: '', brand: '', image_urls: '' })
    setShowForm(true)
  }

  function openEdit(product: Product) {
    setEditing(product)
    reset({
      name: product.name,
      description: product.description,
      price: String(product.price),
      quantity: String(product.quantity),
      category: product.category,
      brand: product.brand || '',
      image_urls: product.image_urls.join(', '),
    })
    setShowForm(true)
  }

  async function saveProduct(values: ProductFormValues) {
    const payload: ProductInput = {
      name: values.name.trim(),
      description: values.description,
      price: Number(values.price),
      quantity: Number(values.quantity),
      category: values.category.trim(),
      brand: values.brand.trim() || undefined,
      image_urls: values.image_urls.split(',').map((url) => url.trim()).filter(Boolean),
    }
    setSaving(true)
    try {
      if (editing) {
        const productUpdates: Partial<ProductInput> = { ...payload }
        delete productUpdates.quantity
        await productApi.update(editing.product_id, productUpdates)
      }
      else await productApi.create(payload)
      setShowForm(false)
      toast(editing ? 'Product updated' : 'Product created')
      await refresh()
    } catch (cause) {
      setError(getApiError(cause))
    } finally {
      setSaving(false)
    }
  }

  async function deleteProduct(product: Product) {
    if (!window.confirm(`Delete "${product.name}" from the catalog?`)) return
    try {
      await productApi.remove(product.product_id)
      toast('Product deleted')
      await refresh()
    } catch (cause) {
      setError(getApiError(cause))
    }
  }

  async function setInventory(product: Product) {
    const value = window.prompt(`Set available stock for ${product.name}:`, String(product.quantity))
    if (value === null) return
    const quantity = Number(value)
    if (!Number.isInteger(quantity) || quantity < 0) {
      setError('Inventory must be a whole number greater than or equal to zero.')
      return
    }
    try {
      await productApi.setStock(product.product_id, quantity)
      toast('Inventory updated')
      await refresh()
    } catch (cause) {
      setError(getApiError(cause))
    }
  }

  async function setOrderStatus(order: Order, value: string) {
    try {
      await orderApi.updateStatus(order.order_id, value)
      toast(`Order status changed to ${value.replace(/_/g, ' ')}`)
      await refresh()
    } catch (cause) {
      setError(getApiError(cause))
    }
  }

  return (
    <section className="shell admin-page">
      <div className="admin-heading">
        <div><span className="eyebrow">Store operations</span><h1>Good morning, manager<span className="heading-period">.</span></h1><p>Manage products and orders using the live service data.</p></div>
        <button className="button button-dark" onClick={openCreate}><Plus size={17} /> Add product</button>
      </div>
      <div className="notice notice-warning"><AlertTriangle size={18} /><span><strong>Admin access is not protected yet.</strong> The current backend has no authentication or role service. Do not expose this management view publicly until authorization is added.</span></div>
      {error && <div className="notice notice-error" role="alert">{error}<button onClick={() => void refresh()}>Retry</button></div>}
      <div className="admin-tabs" role="tablist" aria-label="Store management sections">
        {(['overview', 'products', 'orders'] as const).map((tab) => <button key={tab} role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab === 'overview' ? <Boxes size={16} /> : tab === 'products' ? <PackagePlus size={16} /> : <ClipboardList size={16} />}{tab}</button>)}
      </div>
      {loading ? <div className="loading-page"><div className="spinner" /><span>Loading store data…</span></div> : null}
      {!loading && activeTab === 'overview' && (
        <>
          <div className="metrics-grid">
            <Metric icon={<PackagePlus size={18} />} label="Products" value={String(products.length)} />
            <Metric icon={<ClipboardList size={18} />} label="Orders" value={String(orders.length)} />
            <Metric icon={<Users size={18} />} label="Customer references" value={String(customers)} />
            <Metric icon={<CircleDollarSign size={18} />} label="Order value" value={formatCurrency(revenue)} />
          </div>
          <div className="admin-content-grid">
            <section className="admin-panel"><div className="admin-panel-heading"><div><h2>Recent orders</h2><p>Latest activity from Order Service</p></div><button className="text-link" onClick={() => setActiveTab('orders')}>View all <ArrowRight size={14} /></button></div>
              {orders.slice(0, 5).map((order) => <OrderAdminRow key={order.order_id} order={order} onStatus={setOrderStatus} />)}
              {!orders.length && <p className="panel-empty">No orders have been placed yet.</p>}
            </section>
            <section className="admin-panel"><div className="admin-panel-heading"><div><h2>Low stock</h2><p>At or below configured threshold</p></div><AlertTriangle size={18} /></div>
              {lowStock.slice(0, 6).map((product) => <div className="low-stock-row" key={product.product_id}><span>{product.name}</span><strong>{product.quantity} left</strong></div>)}
              {!lowStock.length && <p className="panel-empty">Everything looks stocked up.</p>}
            </section>
          </div>
        </>
      )}
      {!loading && activeTab === 'products' && <section className="admin-panel table-panel"><div className="admin-panel-heading"><div><h2>Product catalog</h2><p>{products.length} items managed by Product Service</p></div><button className="button button-outline" onClick={openCreate}><Plus size={15} /> Add product</button></div>
        <div className="table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Actions</th></tr></thead><tbody>
          {products.map((product) => <tr key={product.product_id}><td><div className="table-product"><span className="table-product-thumb">{product.image_urls[0] ? <img src={product.image_urls[0]} alt="" /> : <ShoppingBag size={16} />}</span><span>{product.name}</span></div></td><td>{product.category}</td><td>{formatCurrency(product.price)}</td><td><button className={`stock-edit ${product.quantity <= product.low_stock_threshold ? 'low' : ''}`} onClick={() => setInventory(product)}>{product.quantity} <Pencil size={12} /></button></td><td><div className="table-actions"><button aria-label={`Edit ${product.name}`} onClick={() => openEdit(product)}><Pencil size={15} /></button><button aria-label={`Delete ${product.name}`} onClick={() => void deleteProduct(product)}><Trash2 size={15} /></button></div></td></tr>)}
        </tbody></table></div>
        {!products.length && <p className="panel-empty">No products in the catalog. Add the first one.</p>}
      </section>}
      {!loading && activeTab === 'orders' && <section className="admin-panel"><div className="admin-panel-heading"><div><h2>All orders</h2><p>Status updates are validated by the Order Service</p></div></div>
        {orders.map((order) => <OrderAdminRow key={order.order_id} order={order} onStatus={setOrderStatus} />)}
        {!orders.length && <p className="panel-empty">No orders to manage.</p>}
      </section>}
      {showForm && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowForm(false) }}>
        <div className="product-modal" role="dialog" aria-modal="true" aria-labelledby="product-form-title">
          <div className="modal-heading"><div><span className="eyebrow">{editing ? 'Edit catalog item' : 'New catalog item'}</span><h2 id="product-form-title">{editing ? 'Refine the details' : 'Add a product'}</h2></div><button className="icon-button" aria-label="Close form" onClick={() => setShowForm(false)}><X size={19} /></button></div>
          <form onSubmit={handleSubmit(saveProduct)} className="product-form">
            <label className="field-label">Product name<input className="form-input" {...register('name')} />{errors.name && <span className="field-error">{errors.name.message}</span>}</label>
            <label className="field-label">Description<textarea className="form-input" rows={3} {...register('description')} /></label>
            <div className="form-two-col"><label className="field-label">Price<input className="form-input" type="number" step="0.01" min="0.01" {...register('price')} />{errors.price && <span className="field-error">{errors.price.message}</span>}</label><label className="field-label">Stock quantity<input className="form-input" type="number" min="0" step="1" disabled={Boolean(editing)} {...register('quantity')} />{errors.quantity && <span className="field-error">{errors.quantity.message || 'Update existing inventory using the stock control in the product table.'}</span>}{editing && <span className="field-hint">Use the inventory control in the table to keep stock history.</span>}</label></div>
            <div className="form-two-col"><label className="field-label">Category<input className="form-input" {...register('category')} />{errors.category && <span className="field-error">{errors.category.message}</span>}</label><label className="field-label">Brand<input className="form-input" {...register('brand')} /></label></div>
            <label className="field-label">Image URLs <span className="field-hint">(comma separated)</span><input className="form-input" placeholder="https://…" {...register('image_urls')} /></label>
            <div className="modal-actions"><button type="button" className="button button-outline" onClick={() => setShowForm(false)}>Cancel</button><button className="button button-dark" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create product'}</button></div>
          </form>
        </div>
      </div>}
    </section>
  )
}

function Metric({ icon, label, value }: { icon: import('react').ReactNode; label: string; value: string }) {
  return <div className="metric-card"><span className="metric-icon">{icon}</span><span>{label}</span><strong>{value}</strong></div>
}

function OrderAdminRow({ order, onStatus }: { order: Order; onStatus: (order: Order, value: string) => void }) {
  const nextStatuses = statusTransitions[order.order_status] || []
  return <div className="admin-order-row"><div className="admin-order-main"><span className="order-id-short">#{order.order_id.slice(0, 8)}</span><strong>{order.customer_id}</strong><span>{new Date(order.created_at).toLocaleDateString()}</span></div><div className="admin-order-end"><span className={`status-pill status-${order.order_status.toLowerCase()}`}>{order.order_status.replace(/_/g, ' ')}</span><strong>{formatCurrency(order.total_price)}</strong>{nextStatuses.length > 0 && <select aria-label={`Update status for order ${order.order_id}`} value="" onChange={(event) => onStatus(order, event.target.value)}><option value="" disabled>Update status</option>{nextStatuses.map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}</select>}</div></div>
}
