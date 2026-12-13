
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
      return value.replace(/^\{|\}$/g, '')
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
  const [showLogin, setShowLogin] = useState(false)
  const [showCheckout, setShowCheckout] = useState(false)
  const [loading, setLoading] = useState(true)

  const [user, setUser] = useState(null)
  const [email, setEmail] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authMessage, setAuthMessage] = useState('')
  const [authError, setAuthError] = useState('')
  const [pendingCheckout, setPendingCheckout] = useState(false)

  const [customerName, setCustomerName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [orderBusy, setOrderBusy] = useState(false)

  useEffect(() => {
    async function loadStore() {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false })

      if (error) {
        console.error(error.message)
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
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user || null)
    })

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((event, session) => {
        setUser(session?.user || null)

        if (event === 'SIGNED_IN' && session?.user) {
          setShowLogin(false)
          setAuthMessage('')
          if (pendingCheckout) {
            setPendingCheckout(false)
            setShowCart(true)
            setShowCheckout(true)
          }
        }
      })

    return () => subscription.unsubscribe()
  }, [pendingCheckout])

  useEffect(() => {
    localStorage.setItem('monyshop_cart', JSON.stringify(cart))
  }, [cart])

  useEffect(() => {
    document.body.style.overflow =
      showCart || showLogin || showCheckout ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [showCart, showLogin, showCheckout])

  const filteredProducts = category === 'الكل'
    ? products
    : products.filter(p => p.category === category)

  const cartCount = cart.reduce(
    (sum, item) => sum + item.quantity, 0
  )

  const cartTotal = cart.reduce(
    (sum, item) =>
      sum + Number(item.product.price || 0) * item.quantity, 0
  )

  const buttonStyle = {
    background: '#c9a44c',
    color: '#111',
    border: 'none',
    padding: '11px 16px',
    borderRadius: '7px',
    cursor: 'pointer',
    fontWeight: 'bold'
  }

  const inputStyle = {
    width: '100%',
    padding: '13px',
    margin: '9px 0 15px',
    borderRadius: '7px',
    border: '1px solid #777',
    background: '#222',
    color: '#fff',
    boxSizing: 'border-box',
    fontSize: '16px'
  }

  function updateOption(id, field, value) {
    setSelectedOptions(previous => ({
      ...previous,
      [id]: { ...previous[id], [field]: value }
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

      return [...previous, {
        key,
        product,
        selectedSize: size,
        selectedColor: color,
        quantity: 1
      }]
    })
    setShowCart(true)
  }

  function changeQuantity(key, amount) {
    setCart(previous => previous
      .map(item => item.key === key
        ? { ...item, quantity: item.quantity + amount }
        : item
      )
      .filter(item => item.quantity > 0)
    )
  }

  function removeFromCart(key) {
    setCart(previous => previous.filter(item => item.key !== key))
  }

  async function sendLoginLink() {
    setAuthError('')
    setAuthMessage('')

    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('أدخل بريداً إلكترونياً صحيحاً.')
      return
    }

    setAuthBusy(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        emailRedirectTo: window.location.origin,
        shouldCreateUser: true
      }
    })
    setAuthBusy(false)

    if (error) {
      setAuthError(error.message)
    } else {
      setAuthMessage('أرسلنا رابط الدخول إلى بريدك. افتح الرسالة واضغط على الرابط.')
    }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) {
      alert(error.message)
    } else {
      setUser(null)
      alert('تم تسجيل الخروج.')
    }
  }

  function startCheckout() {
    if (cart.length === 0) {
      alert('السلة فارغة.')
      return
    }

    if (!user) {
      setPendingCheckout(true)
      setShowLogin(true)
      setShowCart(false)
      return
    }

    setShowCheckout(true)
  }

  async function submitOrder(e) {
    e.preventDefault()

    if (!user) {
      alert('يرجى تسجيل الدخول أولاً.')
      return
    }

    if (cart.length === 0) {
      alert('السلة فارغة.')
      return
    }

    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      alert('يرجى ملء جميع المعلومات.')
      return
    }

    setOrderBusy(true)

    try {
      // إنشاء الطلب الرئيسي
      const { data: order, error: orderError } = await supabase
        .from('orders')
        .insert({
          user_id: user.id,
          customer_name: customerName.trim(),
          phone: phone.trim(),
          address: address.trim(),
          total: cartTotal,
          status: 'جديد'
        })
        .select()
        .single()

      if (orderError) throw orderError

      // إضافة المنتجات إلى الطلب
      const orderItems = cart.map(item => ({
        order_id: order.id,
        product_id: item.product.id,
        product_name: item.product.name,
        unit_price: Number(item.product.price),
        quantity: item.quantity,
        selected_size: item.selectedSize || null,
        selected_color: item.selectedColor || null
      }))

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItems)

      if (itemsError) throw itemsError

      setCart([])
      setCustomerName('')
      setPhone('')
      setAddress('')
      setShowCheckout(false)
      setShowCart(false)

      alert('تم إرسال طلبك بنجاح! رقم الطلب: ' + order.id)

    } catch (error) {
      console.error('Order error:', error)
      alert('لم نتمكن من حفظ الطلب: ' + error.message)
    } finally {
      setOrderBusy(false)
    }
  }

  return (
    <div className="app" dir="rtl">

      <header className="header">
        <div className="logo">MONY<span>SHOP</span></div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {user ? (
            <button style={buttonStyle} onClick={signOut}>
              تسجيل الخروج
            </button>
          ) : (
            <button
              style={buttonStyle}
              onClick={() => setShowLogin(true)}
            >
              تسجيل الدخول
            </button>
          )}

          <button
            className="cart"
            onClick={() => setShowCart(true)}
            style={{ cursor: 'pointer' }}
          >
            🛒 السلة ({cartCount})
          </button>
        </div>
      </header>

      {user && (
        <p style={{ textAlign: 'center', color: '#c9a44c' }}>
          مرحباً بك: {user.email}
        </p>
      )}

      <main>
        <section className="hero">
          <p className="gold">WELCOME TO MONYSHOP</p>
          <h1>أناقتك تبدأ من هنا</h1>
          <p>اكتشف أحدث الملابس والأحذية والعطور</p>
          <a href="#products" className="hero-button">تسوق الآن</a>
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
                      <p>{Number(product.price).toLocaleString('fr-FR')} دج</p>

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
                              <option key={size} value={size}>{size}</option>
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
                              <option key={color} value={color}>{color}</option>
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
      </main>

      {/* نافذة السلة */}
      {showCart && (
        <div
          onClick={() => setShowCart(false)}
          style={overlayStyle}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={panelStyle}
            dir="rtl"
          >
            <div style={topStyle}>
              <h2 style={{ color: '#c9a44c' }}>🛒 سلة المشتريات</h2>
              <button style={buttonStyle} onClick={() => setShowCart(false)}>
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
                  <div key={item.key} style={{
                    borderBottom: '1px solid #444',
                    padding: '18px 0'
                  }}>
                    <h3>{item.product.name}</h3>
                    <p>
                      السعر: {Number(item.product.price).toLocaleString('fr-FR')} دج
                    </p>
                    {item.selectedSize && <p>المقاس: {item.selectedSize}</p>}
                    {item.selectedColor && <p>اللون: {item.selectedColor}</p>}

                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <button style={buttonStyle}
                        onClick={() => changeQuantity(item.key, -1)}>−</button>
                      <strong>{item.quantity}</strong>
                      <button style={buttonStyle}
                        onClick={() => changeQuantity(item.key, 1)}>+</button>
                      <button
                        style={{ ...buttonStyle, background: '#a83232', color: '#fff' }}
                        onClick={() => removeFromCart(item.key)}
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}

                <h2 style={{ color: '#c9a44c' }}>
                  الإجمالي: {cartTotal.toLocaleString('fr-FR')} دج
                </h2>

                <button
                  style={{ ...buttonStyle, width: '100%', marginTop: '12px' }}
                  onClick={startCheckout}
                >
                  إتمام الطلب
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* نافذة تسجيل الدخول برابط البريد */}
      {showLogin && (
        <div onClick={() => setShowLogin(false)} style={centerOverlayStyle}>
          <div
            onClick={e => e.stopPropagation()}
            style={loginPanelStyle}
            dir="rtl"
          >
            <div style={topStyle}>
              <h2 style={{ color: '#c9a44c' }}>تسجيل الدخول</h2>
              <button style={buttonStyle} onClick={() => setShowLogin(false)}>
                ✕
              </button>
            </div>

            <p>أدخل بريدك الإلكتروني وسنرسل لك رابط الدخول.</p>

            <input
              type="email"
              placeholder="البريد الإلكتروني"
              value={email}
              onChange={e => setEmail(e.target.value)}
              style={inputStyle}
            />

            {authError && <p style={{ color: '#ff7777' }}>{authError}</p>}
            {authMessage && <p style={{ color: '#c9a44c' }}>{authMessage}</p>}

            <button
              style={{ ...buttonStyle, width: '100%' }}
              disabled={authBusy}
              onClick={sendLoginLink}
            >
              {authBusy ? 'جاري الإرسال...' : 'إرسال رابط الدخول'}
            </button>
          </div>
        </div>
      )}

      {/* نموذج معلومات الزبون */}
      {showCheckout && (
        <div onClick={() => setShowCheckout(false)} style={centerOverlayStyle}>
          <form
            onSubmit={submitOrder}
            onClick={e => e.stopPropagation()}
            style={loginPanelStyle}
            dir="rtl"
          >
            <h2 style={{ color: '#c9a44c' }}>معلومات الزبون</h2>
            <p>يرجى إدخال معلوماتك لإتمام الطلب.</p>

            <label>الاسم الكامل</label>
            <input
              style={inputStyle}
              value={customerName}
              onChange={e => setCustomerName(e.target.value)}
              placeholder="أدخل اسمك الكامل"
              required
            />

            <label>رقم الهاتف</label>
            <input
              style={inputStyle}
              type="tel"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="أدخل رقم هاتفك"
              required
            />

            <label>عنوان المنزل بالتفصيل</label>
            <textarea
              style={{ ...inputStyle, minHeight: '90px' }}
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="الولاية، البلدية، الحي، الشارع..."
              required
            />

            <h3 style={{ color: '#c9a44c' }}>
              المبلغ الإجمالي: {cartTotal.toLocaleString('fr-FR')} دج
            </h3>

            <button
              type="submit"
              disabled={orderBusy}
              style={{ ...buttonStyle, width: '100%', marginTop: '12px' }}
            >
              {orderBusy ? 'جاري إرسال الطلب...' : 'تأكيد وإرسال الطلب'}
            </button>

            <button
              type="button"
              onClick={() => setShowCheckout(false)}
              style={{
                ...buttonStyle,
                width: '100%',
                marginTop: '10px',
                background: '#444',
                color: '#fff'
              }}
            >
              رجوع
            </button>
          </form>
        </div>
      )}

      <footer>
        <div className="logo">MONY<span>SHOP</span></div>
        <p>كل الأناقة في مكان واحد</p>
        <small>© 2026 MONYSHOP - جميع الحقوق محفوظة</small>
      </footer>
    </div>
  )
}

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.8)',
  zIndex: 99999,
  display: 'flex',
  justifyContent: 'flex-start'
}

const centerOverlayStyle = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.85)',
  zIndex: 100000,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '15px',
  overflowY: 'auto'
}

const panelStyle = {
  width: 'min(420px, 100%)',
  height: '100%',
  overflowY: 'auto',
  background: '#151515',
  color: '#fff',
  padding: '22px',
  boxSizing: 'border-box'
}

const loginPanelStyle = {
  width: 'min(430px, 100%)',
  maxHeight: '90vh',
  overflowY: 'auto',
  background: '#151515',
  color: '#fff',
  padding: '25px',
  borderRadius: '12px',
  border: '1px solid #c9a44c',
  boxSizing: 'border-box'
}

const topStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  borderBottom: '1px solid #444',
  paddingBottom: '12px'
}
