import { useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { ArrowRight, Leaf, Search, ShoppingBag, UserRound } from 'lucide-react'
import { useCart } from '../store/cart'

export function SiteLayout() {
  const [search, setSearch] = useState('')
  const count = useCart((state) => state.items.reduce((sum, item) => sum + item.quantity, 0))
  const navigate = useNavigate()

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    navigate(`/products?search=${encodeURIComponent(search.trim())}`)
  }

  return (
    <>
      <div className="announcement">
        Thoughtful finds for everyday living <span>•</span> Explore the live collection
      </div>
      <header className="site-header">
        <div className="header-main shell">
          <Link className="brand" to="/" aria-label="Verdant home">
            <span className="brand-mark"><Leaf size={21} /></span>
            <span>verdant<span className="brand-period">.</span></span>
          </Link>
          <form className="search-form" role="search" onSubmit={submitSearch}>
            <Search size={18} />
            <input
              aria-label="Search products"
              placeholder="Search something lovely..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <button type="submit" aria-label="Submit search"><ArrowRight size={18} /></button>
          </form>
          <div className="header-actions">
            <Link to="/orders" className="header-link"><UserRound size={18} /><span>Orders</span></Link>
            <Link to="/cart" className="bag-link" aria-label={`Shopping bag, ${count} items`}>
              <ShoppingBag size={19} /><span>Bag</span><b>{count}</b>
            </Link>
          </div>
        </div>
        <nav className="nav-row shell" aria-label="Main navigation">
          <div className="nav-links">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/products">Shop all</NavLink>
            <NavLink to="/orders">Track an order</NavLink>
          </div>
          <NavLink className="admin-link" to="/admin">Store manager <ArrowRight size={15} /></NavLink>
        </nav>
      </header>
      <main className="page-main"><Outlet /></main>
      <footer className="site-footer">
        <div className="shell footer-main">
          <div className="footer-brand">
            <Link className="brand" to="/"><span className="brand-mark"><Leaf size={21} /></span><span>verdant<span className="brand-period">.</span></span></Link>
            <p>Everyday essentials, chosen with care.</p>
          </div>
          <div className="footer-note"><span>Questions about an order?</span><Link to="/orders">Find your order <ArrowRight size={15} /></Link></div>
        </div>
        <div className="shell footer-bottom"><span>© {new Date().getFullYear()} Verdant Market</span><span>Built for better everyday.</span></div>
      </footer>
    </>
  )
}
