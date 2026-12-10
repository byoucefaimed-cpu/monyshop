
import React, { useEffect, useState } from 'react'
import { supabase } from './supabase'

export default function App() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [category, setCategory] = useState('الكل')
  const [cart, setCart] = useState([])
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
        setCategories([...new Set((data || []).map(p => p.category))])
      }

      setLoading(false)
    }

    loadStore()
  }, [])

  const filteredProducts = category === 'الكل'
    ? products
    : products.filter(p => p.category === category)

  function addToCart(product) {
    setCart(previous => [...previous, product])
    alert('تمت إضافة المنتج إلى السلة')
  }

  return (
    <div className="app">
      <header className="header">
        <div className="logo">MONY<span>SHOP</span></div>
        <div className="cart">🛒 السلة ({cart.length})</div>
      </header>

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
              {filteredProducts.map(product => (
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
                    <button onClick={() => addToCart(product)}>
                      أضف إلى السلة
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer>
        <div className="logo">MONY<span>SHOP</span></div>
        <p>كل الأناقة في مكان واحد</p>
        <small>© 2026 MONYSHOP - جميع الحقوق محفوظة</small>
      </footer>
    </div>
  )
}
