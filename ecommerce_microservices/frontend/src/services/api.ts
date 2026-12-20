import axios from 'axios'
import type { Order, Product, ProductInput, ProductQuery } from '../types/api'

export const productHttp = axios.create({
  baseURL: import.meta.env.VITE_PRODUCT_API_URL || 'http://localhost:8101',
  timeout: 10000,
})

export const orderHttp = axios.create({
  baseURL: import.meta.env.VITE_ORDER_API_URL || 'http://localhost:8102',
  timeout: 10000,
})

export const productApi = {
  async list(params: ProductQuery = {}) {
    const response = await productHttp.get<Product[]>('/products', { params })
    return response.data
  },
  async get(productId: string) {
    const response = await productHttp.get<Product>(`/products/${productId}`)
    return response.data
  },
  async create(payload: ProductInput) {
    const response = await productHttp.post<Product>('/products', payload)
    return response.data
  },
  async update(productId: string, payload: Partial<ProductInput>) {
    const response = await productHttp.put<Product>(`/products/${productId}`, payload)
    return response.data
  },
  async remove(productId: string) {
    await productHttp.delete(`/products/${productId}`)
  },
  async setStock(productId: string, quantity: number) {
    const response = await productHttp.patch<Product>(`/products/${productId}/stock`, {
      quantity,
      operation: 'set',
    })
    return response.data
  },
}

export const orderApi = {
  async create(customerId: string, items: { product_id: string; quantity: number }[], key: string) {
    const response = await orderHttp.post<Order>(
      '/orders',
      { customer_id: customerId, items },
      { headers: { 'Idempotency-Key': key } },
    )
    return response.data
  },
  async list(customerId: string) {
    const response = await orderHttp.get<Order[]>('/orders', { params: { customer_id: customerId } })
    return response.data
  },
  async get(orderId: string) {
    const response = await orderHttp.get<Order>(`/orders/${orderId}`)
    return response.data
  },
  async cancel(orderId: string) {
    const response = await orderHttp.put<Order>(`/orders/${orderId}/cancel`)
    return response.data
  },
  async updateStatus(orderId: string, orderStatus: string) {
    const response = await orderHttp.patch<Order>(`/orders/${orderId}/status`, null, {
      params: { order_status: orderStatus },
    })
    return response.data
  },
}

export function getApiError(error: unknown) {
  if (axios.isAxiosError(error)) {
    const detail: unknown = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (!error.response) return 'Cannot reach the service. Check that the backend is running.'
  }
  return 'Something went wrong. Please try again.'
}
