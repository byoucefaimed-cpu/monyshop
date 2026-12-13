
import React, { useEffect, useState } from 'react'
import { supabase } from './supabase'

// تحويل المقاسات والألوان إلى قوائم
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
        .map(item => item.trim().replace(/^"|"$/g, ''))
        .filter(Boolean)
    }
  }

  return []
}

export default function App() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [category, setCategory] = useState('الكل')
  const [selectedOptions, setSelectedOptions] = useState({})
  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('monyshop_cart') || '[]')
    } catch {
      return []
    }
  })
  const [showCart, setShowCart] = useState(false)
  const [loading, setLoading] = useState(true)

  // تحميل المنتجات من Supabase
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

  // حفظ السلة تلقائياً
  useEffect(() => {
    localStorage.setItem('monyshop_cart', JSON.stringify(cart))
  }, [cart])

  const filteredProducts = category === 'الكل'
    ? products
    : products.filter(p => p.category === category)

  const cartCount = cart.reduce(
    (total, item) => total + item.quantity,
    0
  )

  const cartTotal = cart.reduce(
    (total, item) => total + Number(item.product.price) * item.quantity,
    0
  )

  function updateOption(productId, field, value) {
    setSelectedOptions(previous => ({
      ...previous,
      [productId]: {
        ...previous[productId],
        [field]: value
      }
    }))
  }

  // إضافة منتج إلى السلة
  function addToCart(product) {
    const sizes = getOptions(product.sizes)
    const colors = getOptions(product.colors)
    const options = selectedOptions[product.id] || {}

    const selectedSize = options.size || sizes[0] || ''
    const selectedColor = options.color || colors[0] || ''

    const key = `${product.id}-${selectedSize}-${selectedColor}`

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
          selectedSize,
          selectedColor,
          quantity: 1
        }
      ]
    })

    alert('تمت إضافة المنتج إلى السلة')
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

  function clearCart() {
    setCart([])
  }

  return (
    <div className="app" dir="rtl">

      <header className="header">
        <div className="logo">
          MONY<span>SHOP</span>
        </div>

        <button
          className="cart"
          onClick={() => setShowCart(!showCart)}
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

                      <span className="gold">
                        {product.category}
                      </span>

                      <h3>{product.name}</h3>

                      <p>
                        {Number(product.price).toLocaleString('fr-FR')} دج
                      </p>

                      {sizes.length > 0 && (
                        <div className="product-option">
                          <label>اختر المقاس:</label>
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
                          <label>اختر اللون:</label>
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

                      <button onClick={() => addToCart(product)}>
                        أضف إلى السلة
                      </button>

                    </div>
                  </article>
                )
              })}

            </div>
          )}
        </section>

        {showCart && (
          <section className="products cart-section">

            <h2>🛒 سلة المشتريات</h2>

            {cart.length === 0 ? (
              <p>السلة فارغة حالياً.</p>
            ) : (
              <>
                {cart.map(item => (
                  <article className="product-card" key={item.key}>

                    <div className="product-info">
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

                      <div className="cart-actions">
                        <button
                          onClick={() => changeQuantity(item.key, -1)}
                        >
                          -
                        </button>

                        <strong>{item.quantity}</strong>

                        <button
                          onClick={() => changeQuantity(item.key, 1)}
                        >
                          +
                        </button>

                        <button
                          onClick={() => removeFromCart(item.key)}
                        >
                          حذف
                        </button>
                      </div>
                    </div>

                  </article>
                ))}

                <h3>
                  المجموع:
                  {' '}
                  {cartTotal.toLocaleString('fr-FR')} دج
                </h3>

                <button onClick={clearCart}>
                  إفراغ السلة
                </button>
              </>
            )}

            <button onClick={() => setShowCart(false)}>
              إغلاق السلة
            </button>

          </section>
        )}

      </main>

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
