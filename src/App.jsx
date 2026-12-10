
import React, { useState } from 'react'

const categories = ['الكل', 'رجال', 'نساء', 'أحذية', 'عطور']

const products = [
  { id: 1, name: 'قميص رجالي أنيق', category: 'رجال', price: 3500, emoji: '👔' },
  { id: 2, name: 'فستان نسائي راقٍ', category: 'نساء', price: 5500, emoji: '👗' },
  { id: 3, name: 'حذاء رياضي', category: 'أحذية', price: 6200, emoji: '👟' },
  { id: 4, name: 'عطر فاخر', category: 'عطور', price: 4500, emoji: '🧴' },
  { id: 5, name: 'سترة رجالية', category: 'رجال', price: 7000, emoji: '🧥' },
  { id: 6, name: 'حقيبة نسائية', category: 'نساء', price: 4800, emoji: '👜' },
]

export default function App() {
  const [category, setCategory] = useState('الكل')
  const [cart, setCart] = useState([])

  const filteredProducts = category === 'الكل'
    ? products
    : products.filter(product => product.category === category)

  function addToCart(product) {
    setCart(previous => [...previous, product])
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
          <div className="product-grid">
            {filteredProducts.map(product => (
              <article className="product-card" key={product.id}>
                <div className="product-image">{product.emoji}</div>
                <div className="product-info">
                  <span className="gold">{product.category}</span>
                  <h3>{product.name}</h3>
                  <p>{product.price.toLocaleString('fr-FR')} دج</p>
                  <button onClick={() => addToCart(product)}>
                    أضف إلى السلة
                  </button>
                </div>
              </article>
            ))}
          </div>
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
