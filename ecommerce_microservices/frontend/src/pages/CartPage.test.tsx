import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { CartPage } from './CartPage'
import { useCart } from '../store/cart'

afterEach(() => {
  cleanup()
  useCart.setState({ items: [] })
})

describe('CartPage', () => {
  it('updates quantities and removes cart items', () => {
    useCart.setState({
      items: [{
        product_id: 'p-1',
        name: 'Everyday bowl',
        price: 12,
        quantity: 1,
        available_quantity: 3,
      }],
    })
    render(<MemoryRouter><CartPage /></MemoryRouter>)

    expect(screen.getAllByText('$12.00')).not.toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Increase Everyday bowl quantity' }))
    expect(screen.getAllByText('$24.00')).not.toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Remove Everyday bowl' }))
    expect(screen.getByText('Your bag is taking a breather.')).toBeInTheDocument()
  })
})
