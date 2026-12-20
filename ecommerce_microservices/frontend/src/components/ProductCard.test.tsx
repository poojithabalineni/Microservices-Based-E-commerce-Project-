import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { ProductCard } from './ProductCard'
import { useCart } from '../store/cart'
import type { Product } from '../types/api'

const product: Product = {
  product_id: 'p-123',
  name: 'Daily ceramic mug',
  description: 'A simple everyday mug',
  price: 18.5,
  quantity: 4,
  category: 'Home',
  image_urls: [],
  specifications: {},
  rating: 4.5,
  popularity: 12,
  available: true,
  low_stock_threshold: 2,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

afterEach(() => {
  cleanup()
  useCart.setState({ items: [] })
})

describe('ProductCard', () => {
  it('renders live product details and adds the product to the cart', () => {
    render(<MemoryRouter><ProductCard product={product} /></MemoryRouter>)

    expect(screen.getByText('Daily ceramic mug')).toBeInTheDocument()
    expect(screen.getByText('$18.50')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add Daily ceramic mug to cart' }))

    expect(useCart.getState().items).toHaveLength(1)
    expect(useCart.getState().items[0]).toMatchObject({ product_id: 'p-123', quantity: 1 })
  })

  it('does not allow adding a product with no available inventory', () => {
    render(<MemoryRouter><ProductCard product={{ ...product, quantity: 0 }} /></MemoryRouter>)
    expect(screen.getByRole('button', { name: 'Add Daily ceramic mug to cart' })).toBeDisabled()
  })
})
