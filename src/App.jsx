
import React, { useEffect, useState } from 'react'
import { supabase } from './supabase'

function getOptions(value) {
  if (!value) return []

  if (Array.isArray(value)) return value

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed
    } catch {
      return value
        .replace(/^\{|\}$/g, '')
        .split(',')
        .map(x => x.trim().replace(/^"|"$/g, ''))
        .filter(Boolean)
    }
  }

  return []
}

export default function App() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [category, setCategory] = useState('الكل')
  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('monyshop_cart') || '[]')
    } catch {
      return []
    }
  })
  const [selectedOptions, setSelectedOptions] = useState({})
  const [showCart, setShowCart] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadStore() {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Products error:', error.message)
      } else {
        setProducts(data || [])
        setCategories([
          ...new Set((data || []).map(p => p.category).filter(Boolean))
        ])
      }

      setLoading(false)
    }

    loadStore()
  }, [])

  useEffect(() => {
    localStorage.setItem('monyshop_cart', JSON.stringify(cart))
  }, [cart])

  useEffect(() => {
    document.body.style.overflow = showCart ? 'hidden' : ''

    return () => {
      document.body.style.overflow = ''
    }
  }, [showCart])

  const filteredProducts = category === 'الكل'
    ? products
    : products.filter(p => p.category === category)

  const cartCount = cart.reduce(
    (total, item) => total + item.quantity,
    0
  )

  const cartTotal = cart.reduce(
    (total, item) =>
      total + Number(item.product.price || 0) * item.quantity,
    0
  )

  function updateOption(id, field, value) {
    setSelectedOptions(previous => ({
      ...previous,
      [id]: {
        ...previous[id],
        [field]: value
      }
    }))
  }

  function addToCart(product) {
    const sizes = getOptions(product.sizes)
    const colors = getOptions(product.colors)
    const options = selectedOptions[product.id] || {}

    const size = options.size || sizes[0] || ''
    const color = options.color || colors[0] || ''
    const key = `${product.id}-${size}-${color}`

    setCart(previous => {
      const existing = previous.find(item => item.key === key)

      if (existing) {
        return previous.map(item =>
          item.key === key
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      }

      return [
        ...previous,
        {
          key,
          product,
          selectedSize: size,
          selectedColor: color,
          quantity: 1
        }
      ]
    })

    setShowCart(true)
  }

  function changeQuantity(key, amount) {
    setCart(previous =>
      previous
        .map(item =>
          item.key === key
            ? { ...item, quantity: item.quantity + amount }
            : item
        )
        .filter(item => item.quantity > 0)
    )
  }

  function removeFromCart(key) {
    setCart(previous => previous.filter(item => item.key !== key))
  }

  const buttonStyle = {
    background: '#c9a44c',
    color: '#111',
    border: 'none',
    padding: '10px 16px',
    borderRadius: '7px',
    cursor: 'pointer',
    fontWeight: 'bold'
  }

  return (
    <div className="app" dir="rtl">

      <header className="header">
        <div className="logo">
          MONY<span>SHOP</span>
        </div>

        <button
          type="button"
          className="cart"
          onClick={() => setShowCart(true)}
          style={{ cursor: 'pointer' }}
        >
          🛒 السلة ({cartCount})
        </button>
      </header>

      <main>
        <section className="hero">
          <p className="gold">WELCOME TO MONYSHOP</p>
          <h1>أناقتك تبدأ من هنا</h1>
          <p>اكتشف أحدث الملابس والأحذية والعطور</p>
          <a href="#products" className="hero-button">
            تسوق الآن
          </a>
        </section>

        <section className="categories">
          <h2>تسوق حسب القسم</h2>

          <div className="category-list">
            <button
              className={category === 'الكل' ? 'active' : ''}
              onClick={() => setCategory('الكل')}
            >
              الكل
            </button>

            {categories.map(item => (
              <button
                key={item}
                className={category === item ? 'active' : ''}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        <section className="products" id="products">
          <h2>منتجاتنا</h2>

          {loading ? (
            <p>جاري تحميل المنتجات...</p>
          ) : filteredProducts.length === 0 ? (
            <p>لا توجد منتجات حالياً.</p>
          ) : (
            <div className="product-grid">
              {filteredProducts.map(product => {
                const sizes = getOptions(product.sizes)
                const colors = getOptions(product.colors)
                const options = selectedOptions[product.id] || {}

                return (
                  <article className="product-card" key={product.id}>
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        className="product-image"
                      />
                    ) : (
                      <div className="product-image">🛍️</div>
                    )}

                    <div className="product-info">
                      <span className="gold">{product.category}</span>
                      <h3>{product.name}</h3>

                      <p>
                        {Number(product.price).toLocaleString('fr-FR')} دج
                      </p>

                      {sizes.length > 0 && (
                        <div className="product-option">
                          <label>المقاس:</label>
                          <select
                            value={options.size || sizes[0]}
                            onChange={e =>
                              updateOption(product.id, 'size', e.target.value)
                            }
                          >
                            {sizes.map(size => (
                              <option key={size} value={size}>
                                {size}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {colors.length > 0 && (
                        <div className="product-option">
                          <label>اللون:</label>
                          <select
                            value={options.color || colors[0]}
                            onChange={e =>
                              updateOption(product.id, 'color', e.target.value)
                            }
                          >
                            {colors.map(color => (
                              <option key={color} value={color}>
                                {color}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => addToCart(product)}
                      >
                        أضف إلى السلة
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </main>

      {/* نافذة السلة */}
      {showCart && (
        <div
          onClick={() => setShowCart(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            zIndex: 99999,
            display: 'flex',
            justifyContent: 'flex-start'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            dir="rtl"
            style={{
              width: 'min(420px, 100%)',
              height: '100%',
              overflowY: 'auto',
              background: '#151515',
              color: '#fff',
              padding: '22px',
              boxSizing: 'border-box',
              boxShadow: '0 0 25px rgba(0,0,0,0.5)'
            }}
          >
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid #444',
              paddingBottom: '15px'
            }}>
              <h2 style={{ color: '#c9a44c' }}>
                🛒 سلة المشتريات
              </h2>

              <button
                type="button"
                onClick={() => setShowCart(false)}
                style={buttonStyle}
              >
                ✕ إغلاق
              </button>
            </div>

            {cart.length === 0 ? (
              <p style={{ textAlign: 'center', marginTop: '40px' }}>
                السلة فارغة حالياً
              </p>
            ) : (
              <>
                {cart.map(item => (
                  <div
                    key={item.key}
                    style={{
                      borderBottom: '1px solid #444',
                      padding: '18px 0'
                    }}
                  >
                    <h3>{item.product.name}</h3>

                    <p>
                      السعر: {Number(item.product.price).toLocaleString('fr-FR')} دج
                    </p>

                    {item.selectedSize && (
                      <p>المقاس: {item.selectedSize}</p>
                    )}

                    {item.selectedColor && (
                      <p>اللون: {item.selectedColor}</p>
                    )}

                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      flexWrap: 'wrap'
                    }}>
                      <button
                        type="button"
                        style={buttonStyle}
                        onClick={() => changeQuantity(item.key, -1)}
                      >
                        -
                      </button>

                      <strong>{item.quantity}</strong>

                      <button
                        type="button"
                        style={buttonStyle}
                        onClick={() => changeQuantity(item.key, 1)}
                      >
                        +
                      </button>

                      <button
                        type="button"
                        onClick={() => removeFromCart(item.key)}
                        style={{
                          ...buttonStyle,
                          background: '#a83232',
                          color: '#fff'
                        }}
                      >
                        حذف
                      </button>
                    </div>

                    <p style={{ color: '#c9a44c' }}>
                      المجموع: {(Number(item.product.price) * item.quantity).toLocaleString('fr-FR')} دج
                    </p>
                  </div>
                ))}

                <h2 style={{ color: '#c9a44c' }}>
                  الإجمالي: {cartTotal.toLocaleString('fr-FR')} دج
                </h2>

                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('هل تريد إفراغ السلة؟')) {
                      setCart([])
                    }
                  }}
                  style={{
                    ...buttonStyle,
                    background: '#a83232',
                    color: '#fff',
                    width: '100%',
                    marginTop: '15px'
                  }}
                >
                  إفراغ السلة
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <footer>
        <div className="logo">
          MONY<span>SHOP</span>
        </div>
        <p>كل الأناقة في مكان واحد</p>
        <small>© 2026 MONYSHOP - جميع الحقوق محفوظة</small>
      </footer>

    </div>
  )
}
