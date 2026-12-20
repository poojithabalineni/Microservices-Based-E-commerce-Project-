import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ProductsPage } from './ProductsPage'
import { productApi } from '../services/api'
import type { Product } from '../types/api'

const product: Product = {
  product_id: 'p-456',
  name: 'Linen cushion cover',
  description: 'Soft woven cotton',
  price: 24,
  quantity: 3,
  category: 'Home',
  image_urls: [],
  specifications: {},
  rating: 4.2,
  popularity: 6,
  available: true,
  low_stock_threshold: 2,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ProductsPage', () => {
  it('renders products returned by the Product Service', async () => {
    vi.spyOn(productApi, 'list').mockResolvedValue([product])
    render(
      <MemoryRouter initialEntries={['/products']}>
        <Routes><Route path="/products" element={<ProductsPage />} /></Routes>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByText('Linen cushion cover')).toBeInTheDocument())
    expect(screen.getByText('$24.00')).toBeInTheDocument()
    expect(productApi.list).toHaveBeenCalled()
  })
})
