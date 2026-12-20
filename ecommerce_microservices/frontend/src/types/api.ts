export interface Product {
  product_id: string
  name: string
  description: string
  price: number
  quantity: number
  category: string
  subcategory?: string | null
  brand?: string | null
  image_urls: string[]
  specifications: Record<string, string>
  rating: number
  popularity: number
  available: boolean
  low_stock_threshold: number
  created_at: string
  updated_at: string
}

export interface ProductInput {
  name: string
  description: string
  price: number
  quantity: number
  category: string
  brand?: string
  image_urls: string[]
}

export interface OrderItem {
  product_id: string
  product_name: string
  quantity: number
  unit_price: number
  line_total: number
}

export type OrderStatus =
  | 'PENDING'
  | 'PAYMENT_PENDING'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'PACKED'
  | 'SHIPPED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'FAILED'
  | 'CANCELLING'

export interface Order {
  order_id: string
  customer_id: string
  product_id?: string | null
  product_name?: string | null
  quantity?: number | null
  items: OrderItem[]
  total_price: number
  order_status: OrderStatus
  created_at: string
  updated_at: string
}

export interface ProductQuery {
  search?: string
  category?: string
  min_price?: number
  max_price?: number
  sort_by?: 'price' | 'popularity' | 'rating'
  sort_order?: 'asc' | 'desc'
  page?: number
  page_size?: number
}
