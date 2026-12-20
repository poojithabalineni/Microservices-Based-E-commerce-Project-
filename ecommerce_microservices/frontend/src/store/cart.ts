import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Product } from '../types/api'

export interface CartLine {
  product_id: string
  name: string
  price: number
  image_url?: string
  quantity: number
  available_quantity: number
}

interface CartState {
  items: CartLine[]
  add: (product: Product, quantity?: number) => void
  setQuantity: (productId: string, quantity: number) => void
  remove: (productId: string) => void
  clear: () => void
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      add: (product, quantity = 1) =>
        set((state) => {
          const current = state.items.find((item) => item.product_id === product.product_id)
          if (current) {
            return {
              items: state.items.map((item) =>
                item.product_id === product.product_id
                  ? { ...item, quantity: Math.min(item.quantity + quantity, product.quantity) }
                  : item,
              ),
            }
          }
          return {
            items: [
              ...state.items,
              {
                product_id: product.product_id,
                name: product.name,
                price: product.price,
                image_url: product.image_urls[0],
                quantity: Math.min(quantity, product.quantity),
                available_quantity: product.quantity,
              },
            ],
          }
        }),
      setQuantity: (productId, quantity) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.product_id === productId
              ? { ...item, quantity: Math.max(1, Math.min(quantity, item.available_quantity)) }
              : item,
          ),
        })),
      remove: (productId) =>
        set((state) => ({ items: state.items.filter((item) => item.product_id !== productId) })),
      clear: () => set({ items: [] }),
    }),
    { name: 'verdant-cart' },
  ),
)
