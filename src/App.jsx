
import React, { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

function getOptions(value) {
  if (!value) return []
  if (Array.isArray(value)) return value
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed
    } catch {
      return value.replace(/^\{|\}$/g, '').split(',').map(x => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
    }
  }
  return []
}

function normalizeImageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  let image = value.trim().replace(/^["']|["']$/g, '')
  if (/^(https?:\/\/|data:|blob:)/i.test(image)) return image
  if (image.startsWith('/')) return image
  if (image.startsWith('images/')) return `/${image}`
  image = image.replace(/^product-images\//, '').replace(/^\/+/, '')
  if (!image) return ''
  const { data } = supabase.storage.from('product-images').getPublicUrl(image)
  return data?.publicUrl || ''
}

function getProductImages(product) {
  if (!product) return []
  return [...new Set([
    product.image_url,
    ...getOptions(product.image_urls)
  ].map(normalizeImageUrl).filter(Boolean))]
}

export default function App() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [category, setCategory] = useState('الكل')
  const [heroIndex, setHeroIndex] = useState(0)
  const [activeProductImages, setActiveProductImages] = useState({})

  const [cart, setCart] = useState(() => {
    try { return JSON.parse(localStorage.getItem('monyshop_cart') || '[]') }
    catch { return [] }
  })

  const [selectedOptions, setSelectedOptions] = useState({})
  const [showCart, setShowCart] = useState(false)
  const [showLogin, setShowLogin] = useState(false)
  const [showCheckout, setShowCheckout] = useState(false)
  const [loading, setLoading] = useState(true)

  const [user, setUser] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [authMode, setAuthMode] = useState('login')
  const [authBusy, setAuthBusy] = useState(false)
  const [authMessage, setAuthMessage] = useState('')
  const [authError, setAuthError] = useState('')
  const [pendingCheckout, setPendingCheckout] = useState(false)

  const [customerName, setCustomerName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [orderBusy, setOrderBusy] = useState(false)

  const ADMIN_EMAIL = 'b.youcefaimed@gmail.com'
  const isAdmin = user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()

  const [showAdmin, setShowAdmin] = useState(false)
  const [adminOrders, setAdminOrders] = useState([])
  const [adminBusy, setAdminBusy] = useState(false)
  const [deletingOrderId, setDeletingOrderId] = useState(null)
  const [adminError, setAdminError] = useState('')
  const [adminTab, setAdminTab] = useState('orders')
  const [adminProducts, setAdminProducts] = useState([])
  const [productBusy, setProductBusy] = useState(false)
  const [editingProductId, setEditingProductId] = useState(null)

  const [selectedImages, setSelectedImages] = useState([])
  const [imagePreviews, setImagePreviews] = useState([])
  const [existingImageUrls, setExistingImageUrls] = useState([])
  const previewUrlsRef = useRef([])

  const [productForm, setProductForm] = useState({
    name: '', description: '', price: '', category: '',
    subcategory: '', gender: 'رجالي', image_url: '',
    sizes: '', colors: '', stock: '0'
  })

  // تحميل المنتجات ومتابعة الإضافات والتعديلات مباشرة من Supabase
  useEffect(() => {
    let mounted = true

    async function loadStore() {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false })

      if (!mounted) return

      if (error) {
        console.error('Load products error:', error.message)
      } else {
        const activeProducts = data || []
        setProducts(activeProducts)
        setCategories([...new Set(activeProducts.map(p => p.category).filter(Boolean))])
      }
      setLoading(false)
    }

    loadStore()

    const channel = supabase
      .channel('monyshop-products-live')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'products'
      }, () => {
        loadStore()
      })
      .subscribe()

    return () => {
      mounted = false
      supabase.removeChannel(channel)
    }
  }, [])

  // الشرائح السينمائية: كل المنتجات النشطة التي لديها صور
  const heroSlides = products.filter(product =>
    product.is_active !== false && getProductImages(product).length > 0
  )

  const currentHero = heroSlides.length
    ? heroSlides[heroIndex % heroSlides.length]
    : null

  // تغيير الصورة تلقائياً كل خمس ثوانٍ
  useEffect(() => {
    if (heroSlides.length <= 1) {
      setHeroIndex(0)
      return
    }

    const timer = setInterval(() => {
      setHeroIndex(index => (index + 1) % heroSlides.length)
    }, 5000)

    return () => clearInterval(timer)
  }, [heroSlides.length])

  // متابعة تسجيل الدخول
  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setUser(data.session?.user || null)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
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

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [pendingCheckout])

  useEffect(() => {
    localStorage.setItem('monyshop_cart', JSON.stringify(cart))
  }, [cart])

  useEffect(() => {
    document.body.style.overflow =
      showCart || showLogin || showCheckout || showAdmin ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [showCart, showLogin, showCheckout, showAdmin])

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach(url => URL.revokeObjectURL(url))
      previewUrlsRef.current = []
    }
  }, [])

  const filteredProducts = category === 'الكل'
    ? products
    : products.filter(p => p.category === category)

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0)
  const cartTotal = cart.reduce((sum, item) =>
    sum + Number(item.product.price || 0) * item.quantity, 0)

  const buttonStyle = {
    background: '#c9a44c', color: '#111', border: 'none',
    padding: '11px 16px', borderRadius: '7px',
    cursor: 'pointer', fontWeight: 'bold'
  }

  const inputStyle = {
    width: '100%', padding: '13px', margin: '9px 0 15px',
    borderRadius: '7px', border: '1px solid #777',
    background: '#222', color: '#fff',
    boxSizing: 'border-box', fontSize: '16px'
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
        return previous.map(item => item.key === key
          ? { ...item, quantity: item.quantity + 1 }
          : item)
      }
      return [...previous, {
        key, product, selectedSize: size,
        selectedColor: color, quantity: 1
      }]
    })
    setShowCart(true)
  }

  function changeQuantity(key, amount) {
    setCart(previous => previous
      .map(item => item.key === key
        ? { ...item, quantity: item.quantity + amount }
        : item)
      .filter(item => item.quantity > 0))
  }

  function removeFromCart(key) {
    setCart(previous => previous.filter(item => item.key !== key))
  }

  async function sendOneTimeLink() {
    setAuthError('')
    setAuthMessage('')
    const cleanEmail = email.trim().toLowerCase()

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('أدخل بريدك الإلكتروني أولاً.')
      return
    }

    setAuthBusy(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        emailRedirectTo: window.location.origin,
        shouldCreateUser: false
      }
    })
    setAuthBusy(false)

    if (error) setAuthError(error.message)
    else setAuthMessage('أرسلنا رابطاً لمرة واحدة. بعد الدخول افتح «تعيين كلمة المرور» لحفظ كلمة مرور دائمة.')
  }

  async function handlePasswordAuth() {
    setAuthError('')
    setAuthMessage('')
    const cleanEmail = email.trim().toLowerCase()

    if (!user && (!cleanEmail || !cleanEmail.includes('@'))) {
      setAuthError('أدخل بريداً إلكترونياً صحيحاً.')
      return
    }
    if (password.length < 6) {
      setAuthError('كلمة المرور يجب أن تحتوي على 6 أحرف على الأقل.')
      return
    }

    setAuthBusy(true)
    try {
      if (user) {
        if (password !== confirmPassword) throw new Error('كلمتا المرور غير متطابقتين.')
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        setAuthMessage('تم تعيين كلمة المرور بنجاح. يمكنك استعمالها في المرات القادمة.')
        setPassword('')
        setConfirmPassword('')
      } else if (authMode === 'signup') {
        if (password !== confirmPassword) throw new Error('كلمتا المرور غير متطابقتين.')
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: window.location.origin }
        })
        if (error) throw error
        if (data.session) {
          setShowLogin(false)
          setAuthMessage('تم إنشاء الحساب وتسجيل الدخول بنجاح.')
        } else {
          setAuthMessage('تم إنشاء الحساب. تحقق من بريدك لتأكيده أول مرة، وبعدها استعمل البريد وكلمة المرور للدخول.')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail, password
        })
        if (error) throw error
        setShowLogin(false)
        setPassword('')
      }
    } catch (error) {
      setAuthError(error.message || 'تعذر إتمام العملية.')
    } finally {
      setAuthBusy(false)
    }
  }

  async function loadAdminOrders() {
    if (!isAdmin) {
      setAdminError('ليس لديك صلاحية الدخول إلى لوحة الإدارة.')
      return
    }

    setAdminBusy(true)
    setAdminError('')
    try {
      const { data: orders, error: ordersError } = await supabase
        .from('orders').select('*').order('created_at', { ascending: false })
      if (ordersError) throw ordersError

      const orderIds = (orders || []).map(order => order.id)
      let items = []

      if (orderIds.length) {
        const { data: orderItems, error: itemsError } = await supabase
          .from('order_items').select('*').in('order_id', orderIds)
        if (itemsError) throw itemsError
        items = orderItems || []
      }

      setAdminOrders((orders || []).map(order => ({
        ...order,
        items: items.filter(item => item.order_id === order.id)
      })))
    } catch (error) {
      console.error('Admin orders error:', error)
      setAdminError(error.message || 'تعذر تحميل الطلبات.')
    } finally {
      setAdminBusy(false)
    }
  }

  async function loadAdminProducts() {
    if (!isAdmin) return
    setProductBusy(true)
    setAdminError('')

    const { data, error } = await supabase
      .from('products').select('*').order('created_at', { ascending: false })

    if (error) setAdminError(error.message)
    else setAdminProducts(data || [])
    setProductBusy(false)
  }

  function clearImagePreviews() {
    previewUrlsRef.current.forEach(url => URL.revokeObjectURL(url))
    previewUrlsRef.current = []
  }

  function resetProductForm() {
    clearImagePreviews()
    setEditingProductId(null)
    setSelectedImages([])
    setImagePreviews([])
    setExistingImageUrls([])
    setProductForm({
      name: '', description: '', price: '', category: '',
      subcategory: '', gender: 'رجالي', image_url: '',
      sizes: '', colors: '', stock: '0'
    })
  }

  function editProduct(product) {
    clearImagePreviews()
    setEditingProductId(product.id)
    setSelectedImages([])
    setImagePreviews([])
    setExistingImageUrls(getOptions(product.image_urls).map(normalizeImageUrl).filter(Boolean))
    setProductForm({
      name: product.name || '',
      description: product.description || '',
      price: String(product.price ?? ''),
      category: product.category || '',
      subcategory: product.subcategory || '',
      gender: product.gender || 'رجالي',
      image_url: normalizeImageUrl(product.image_url),
      sizes: getOptions(product.sizes).join(', '),
      colors: getOptions(product.colors).join(', '),
      stock: String(product.stock ?? 0)
    })
    setAdminTab('products')
  }

  function handleImagesChange(e) {
    const files = Array.from(e.target.files || [])
    if (!files.length) return

    if (files.some(file => !file.type.startsWith('image/'))) {
      alert('يرجى اختيار صور فقط.')
      e.target.value = ''
      return
    }
    if (files.some(file => file.size > 5 * 1024 * 1024)) {
      alert('يجب ألا يتجاوز حجم كل صورة 5 ميغابايت.')
      e.target.value = ''
      return
    }

    const currentCount = (productForm.image_url ? 1 : 0) +
      existingImageUrls.length + selectedImages.length

    if (currentCount + files.length > 8) {
      alert('الحد الأقصى هو 8 صور لكل منتج.')
      e.target.value = ''
      return
    }

    const previews = files.map(file => URL.createObjectURL(file))
    previewUrlsRef.current = [...previewUrlsRef.current, ...previews]
    setSelectedImages(previous => [...previous, ...files])
    setImagePreviews(previous => [...previous, ...previews])
    e.target.value = ''
  }

  function removeNewImage(index) {
    const preview = imagePreviews[index]
    if (preview?.startsWith('blob:')) {
      URL.revokeObjectURL(preview)
      previewUrlsRef.current = previewUrlsRef.current.filter(url => url !== preview)
    }
    setSelectedImages(previous => previous.filter((_, i) => i !== index))
    setImagePreviews(previous => previous.filter((_, i) => i !== index))
  }

  function removeExistingImage(index) {
    setExistingImageUrls(previous => previous.filter((_, i) => i !== index))
  }

  async function saveProduct(e) {
    e.preventDefault()
    if (!isAdmin) return alert('ليس لديك صلاحية إدارة المنتجات.')

    const price = Number(productForm.price)
    const stock = Number(productForm.stock)

    if (!productForm.name.trim() || !productForm.category.trim() ||
      !Number.isFinite(price) || price < 0 ||
      !Number.isInteger(stock) || stock < 0) {
      alert('تحقق من الاسم والقسم والسعر والمخزون.')
      return
    }

    if ((productForm.image_url ? 1 : 0) +
      existingImageUrls.length + selectedImages.length > 8) {
      alert('الحد الأقصى هو 8 صور لكل منتج.')
      return
    }

    setProductBusy(true)
    try {
      let imageUrl = normalizeImageUrl(productForm.image_url) || null
      const uploadedUrls = []

      for (const selectedImage of selectedImages) {
        const extension = (selectedImage.name.split('.').pop() || 'jpg').toLowerCase()
        const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`
        const filePath = `products/${fileName}`

        const { error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(filePath, selectedImage, {
            cacheControl: '3600',
            contentType: selectedImage.type,
            upsert: false
          })
        if (uploadError) throw uploadError

        const { data: publicData } = supabase.storage
          .from('product-images').getPublicUrl(filePath)
        if (!publicData?.publicUrl) throw new Error('تعذر الحصول على رابط الصورة المرفوعة.')
        uploadedUrls.push(publicData.publicUrl)
      }

      if (!imageUrl && uploadedUrls.length) imageUrl = uploadedUrls.shift()

      const payload = {
        name: productForm.name.trim(),
        description: productForm.description.trim(),
        price,
        category: productForm.category.trim(),
        subcategory: productForm.subcategory.trim() || null,
        gender: productForm.gender,
        image_url: imageUrl,
        image_urls: [...existingImageUrls, ...uploadedUrls],
        sizes: productForm.sizes.split(',').map(x => x.trim()).filter(Boolean),
        colors: productForm.colors.split(',').map(x => x.trim()).filter(Boolean),
        stock,
        is_active: true,
        updated_at: new Date().toISOString()
      }

      const query = editingProductId
        ? supabase.from('products').update(payload).eq('id', editingProductId).select().single()
        : supabase.from('products').insert(payload).select().single()

      const { data, error } = await query
      if (error) throw error

      setAdminProducts(previous => editingProductId
        ? previous.map(item => item.id === data.id ? data : item)
        : [data, ...previous])

      // تحديث العرض السينمائي والمتجر فوراً بعد الحفظ
      setProducts(previous => editingProductId
        ? previous.map(item => item.id === data.id ? data : item)
        : [data, ...previous])

      setCategories(previous => [...new Set([...previous, data.category].filter(Boolean))])
      setHeroIndex(0)
      resetProductForm()
      alert(editingProductId ? 'تم تعديل المنتج بنجاح.' : 'تمت إضافة المنتج بنجاح.')
    } catch (error) {
      console.error('Save product error:', error)
      alert('تعذر حفظ المنتج: ' + (error.message || 'حدث خطأ'))
    } finally {
      setProductBusy(false)
    }
  }

  async function deactivateProduct(product) {
    if (!isAdmin) return
    if (!window.confirm(`هل تريد إخفاء المنتج «${product.name}» من المتجر؟`)) return

    const { error } = await supabase.from('products')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', product.id)

    if (error) {
      alert('تعذر إخفاء المنتج: ' + error.message)
      return
    }

    setAdminProducts(previous => previous.map(item =>
      item.id === product.id ? { ...item, is_active: false } : item
    ))
    setProducts(previous => previous.filter(item => item.id !== product.id))
    setHeroIndex(0)
    alert('تم إخفاء المنتج من المتجر.')
  }

  async function changeOrderStatus(orderId, newStatus) {
    if (!isAdmin) return alert('ليس لديك صلاحية تغيير حالة الطلب.')

    const { data, error } = await supabase.from('orders')
      .update({ status: newStatus }).eq('id', orderId).select().single()

    if (error) {
      alert('تعذر تحديث حالة الطلب: ' + error.message)
      return
    }

    setAdminOrders(previous => previous.map(order =>
      order.id === orderId ? { ...order, status: data.status } : order
    ))
  }

  async function deleteAdminOrder(order) {
    if (!isAdmin) return alert('ليس لديك صلاحية حذف الطلبات.')

    const confirmed = window.confirm(
      `هل أنت متأكد من حذف الطلب رقم ${order.id}؟ لا يمكن التراجع عن هذا الإجراء.`
    )
    if (!confirmed) return

    setDeletingOrderId(order.id)
    try {
      const { error: itemsError } = await supabase.from('order_items')
        .delete().eq('order_id', order.id)
      if (itemsError) throw itemsError

      const { error: orderError } = await supabase.from('orders')
        .delete().eq('id', order.id)
      if (orderError) throw orderError

      setAdminOrders(previous => previous.filter(item => item.id !== order.id))
      alert('تم حذف الطلب بنجاح.')
    } catch (error) {
      console.error('Delete order error:', error)
      alert('تعذر حذف الطلب: ' + (error.message || 'حدث خطأ غير معروف'))
    } finally {
      setDeletingOrderId(null)
    }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) alert(error.message)
    else {
      setUser(null)
      setShowAdmin(false)
      alert('تم تسجيل الخروج.')
    }
  }

  function startCheckout() {
    if (!cart.length) return alert('السلة فارغة.')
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
    if (!user) return alert('يرجى تسجيل الدخول أولاً.')
    if (!cart.length) return alert('السلة فارغة.')
    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      return alert('يرجى ملء جميع المعلومات.')
    }

    setOrderBusy(true)
    try {
      const { data, error } = await supabase.rpc('monyshop_create_order', {
        p_customer_name: customerName.trim(),
        p_phone: phone.trim(),
        p_address: address.trim(),
        p_items: cart.map(item => ({
          product_id: item.product.id,
          quantity: item.quantity,
          selected_size: item.selectedSize || null,
          selected_color: item.selectedColor || null
        }))
      })

      if (error) throw error
      if (!data?.success || !data?.order_id) {
        throw new Error('لم يتم تأكيد الطلب من قاعدة البيانات.')
      }

      setCart([])
      setCustomerName('')
      setPhone('')
      setAddress('')
      setShowCheckout(false)
      setShowCart(false)
      alert('تم إرسال طلبك بنجاح! رقم الطلب: ' + data.order_id +
        '\nالإجمالي المؤكد: ' + Number(data.total).toLocaleString('fr-FR') + ' دج')
    } catch (error) {
      console.error('Order error:', error)
      alert('لم نتمكن من حفظ الطلب: ' + (error.message || 'حدث خطأ غير معروف'))
    } finally {
      setOrderBusy(false)
    }
  }

  return (
    <div className="app" dir="rtl">
      <header className="header">
        <div className="header-logo">
          <img src="/images/logo.png" alt="MONYSHOP" className="logo-image"
            onError={e => { e.currentTarget.style.display = 'none' }} />
        </div>

        <div className="header-actions">
          {user ? <>
            <button style={buttonStyle} onClick={() => {
              setAuthError('')
              setAuthMessage('')
              setShowLogin(true)
            }}>تعيين كلمة المرور</button>

            {isAdmin && <button style={buttonStyle} onClick={() => {
              setShowAdmin(true)
              setAdminTab('orders')
              loadAdminOrders()
              loadAdminProducts()
            }}>لوحة الإدارة</button>}

            <button style={buttonStyle} onClick={signOut}>تسجيل الخروج</button>
          </> : <button style={buttonStyle} onClick={() => setShowLogin(true)}>تسجيل الدخول</button>}

          <button className="cart" onClick={() => setShowCart(true)}>🛒 السلة ({cartCount})</button>
        </div>
      </header>

      {user && <p className="welcome-user">مرحباً بك: {user.email}</p>}

      <main>
        {/* العرض السينمائي الرئيسي */}
        <section className="hero cinematic-hero">
          {currentHero && (
            <img
              key={currentHero.id}
              src={getProductImages(currentHero)[0]}
              alt={currentHero.name}
              className="hero-slide-image"
              onError={e => { e.currentTarget.style.display = 'none' }}
            />
          )}

          <div className="hero-shade" />
          <div className="hero-decoration" />

          <div className="hero-content" key={currentHero?.id || 'default'}>
            <p className="gold hero-brand">MONYSHOP EXCLUSIVE</p>

            {currentHero ? <>
              <span className="hero-category">{currentHero.category}</span>
              <h1>{currentHero.name}</h1>
              <p className="hero-description">
                {currentHero.description || 'اكتشف الأناقة والفخامة مع MONYSHOP'}
              </p>
              <div className="hero-price">
                {Number(currentHero.price || 0).toLocaleString('fr-FR')} دج
              </div>
              <a href={`#product-${currentHero.id}`} className="hero-button">
                اكتشف المنتج
              </a>
            </> : <>
              <h1>أناقتك تبدأ من هنا</h1>
              <p className="hero-description">اكتشف أحدث الملابس والأحذية والعطور</p>
              <a href="#products" className="hero-button">تسوق الآن</a>
            </>}
          </div>

          {heroSlides.length > 1 && <>
            <button type="button" className="hero-arrow hero-prev"
              onClick={() => setHeroIndex(index =>
                (index - 1 + heroSlides.length) % heroSlides.length
              )} aria-label="الصورة السابقة">❮</button>

            <button type="button" className="hero-arrow hero-next"
              onClick={() => setHeroIndex(index =>
                (index + 1) % heroSlides.length
              )} aria-label="الصورة التالية">❯</button>

            <div className="hero-dots">
              {heroSlides.map((product, index) => (
                <button key={product.id} type="button"
                  className={index === heroIndex % heroSlides.length ? 'hero-dot active' : 'hero-dot'}
                  onClick={() => setHeroIndex(index)}
                  aria-label={`عرض ${product.name}`} />
              ))}
            </div>
          </>}
        </section>

        <section className="categories">
          <h2>تسوق حسب القسم</h2>
          <div className="category-list">
            <button className={category === 'الكل' ? 'active' : ''}
              onClick={() => setCategory('الكل')}>الكل</button>
            {categories.map(item => (
              <button key={item} className={category === item ? 'active' : ''}
                onClick={() => setCategory(item)}>{item}</button>
            ))}
          </div>
        </section>

        <section className="products" id="products">
          <h2>منتجاتنا</h2>
          {loading ? <p>جاري تحميل المنتجات...</p> :
            filteredProducts.length === 0 ? <p>لا توجد منتجات حالياً.</p> : (
              <div className="product-grid">
                {filteredProducts.map(product => {
                  const sizes = getOptions(product.sizes)
                  const colors = getOptions(product.colors)
                  const options = selectedOptions[product.id] || {}
                  const images = getProductImages(product)
                  const activeIndex = Math.min(
                    activeProductImages[product.id] || 0,
                    Math.max(images.length - 1, 0)
                  )

                  return (
                    <article className="product-card"
                      id={`product-${product.id}`} key={product.id}>
                      <div>
                        {images.length > 0 ? <>
                          <img src={images[activeIndex] || images[0]}
                            alt={product.name} className="product-image" loading="lazy"
                            onError={e => {
                              e.currentTarget.style.display = 'none'
                              if (e.currentTarget.nextElementSibling) {
                                e.currentTarget.nextElementSibling.style.display = 'flex'
                              }
                            }} />
                          <div className="product-image product-placeholder">🛍️</div>
                        </> : <div className="product-image product-placeholder">🛍️</div>}

                        {images.length > 1 && (
                          <div className="product-thumbnails">
                            {images.map((image, index) => (
                              <img key={`${image}-${index}`} src={image}
                                alt={`${product.name} ${index + 1}`} loading="lazy"
                                onError={e => { e.currentTarget.style.display = 'none' }}
                                onClick={() => setActiveProductImages(previous => ({
                                  ...previous, [product.id]: index
                                }))}
                                className={activeIndex === index ? 'product-thumbnail selected' : 'product-thumbnail'} />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="product-info">
                        <span className="gold">{product.category}</span>
                        <h3>{product.name}</h3>
                        <p className="product-price">
                          {Number(product.price).toLocaleString('fr-FR')} دج
                        </p>

                        {sizes.length > 0 && (
                          <div className="product-option">
                            <label>المقاس:</label>
                            <select value={options.size || sizes[0]}
                              onChange={e => updateOption(product.id, 'size', e.target.value)}>
                              {sizes.map(size => <option key={size} value={size}>{size}</option>)}
                            </select>
                          </div>
                        )}

                        {colors.length > 0 && (
                          <div className="product-option">
                            <label>اللون:</label>
                            <select value={options.color || colors[0]}
                              onChange={e => updateOption(product.id, 'color', e.target.value)}>
                              {colors.map(color => <option key={color} value={color}>{color}</option>)}
                            </select>
                          </div>
                        )}

                        <button onClick={() => addToCart(product)}>أضف إلى السلة</button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
        </section>
      </main>

      {/* السلة */}
      {showCart && (
        <div onClick={() => setShowCart(false)} style={overlayStyle}>
          <div onClick={e => e.stopPropagation()} style={panelStyle} dir="rtl">
            <div style={topStyle}>
              <h2 className="gold">🛒 سلة المشتريات</h2>
              <button style={buttonStyle} onClick={() => setShowCart(false)}>✕ إغلاق</button>
            </div>

            {cart.length === 0 ? <p className="empty-message">السلة فارغة حالياً</p> : <>
              {cart.map(item => (
                <div key={item.key} className="cart-item">
                  <h3>{item.product.name}</h3>
                  <p>السعر: {Number(item.product.price).toLocaleString('fr-FR')} دج</p>
                  {item.selectedSize && <p>المقاس: {item.selectedSize}</p>}
                  {item.selectedColor && <p>اللون: {item.selectedColor}</p>}
                  <div className="cart-quantity">
                    <button style={buttonStyle} onClick={() => changeQuantity(item.key, -1)}>−</button>
                    <strong>{item.quantity}</strong>
                    <button style={buttonStyle} onClick={() => changeQuantity(item.key, 1)}>+</button>
                    <button style={{ ...buttonStyle, background: '#a83232', color: '#fff' }}
                      onClick={() => removeFromCart(item.key)}>حذف</button>
                  </div>
                </div>
              ))}
              <h2 className="gold">الإجمالي التقريبي: {cartTotal.toLocaleString('fr-FR')} دج</h2>
              <button style={{ ...buttonStyle, width: '100%', marginTop: '12px' }}
                onClick={startCheckout}>إتمام الطلب</button>
            </>}
          </div>
        </div>
      )}

      {/* تسجيل الدخول */}
      {showLogin && (
        <div onClick={() => setShowLogin(false)} style={centerOverlayStyle}>
          <div onClick={e => e.stopPropagation()} style={loginPanelStyle} dir="rtl">
            <div style={topStyle}>
              <h2 className="gold">تسجيل الدخول</h2>
              <button style={buttonStyle} onClick={() => setShowLogin(false)}>✕</button>
            </div>

            {user ? <>
              <p>أنت مسجل الدخول. عيّن كلمة مرور لحسابك حتى لا تحتاج إلى رابط البريد في كل مرة.</p>
              <input type="password" placeholder="كلمة المرور الجديدة"
                value={password} onChange={e => setPassword(e.target.value)}
                style={inputStyle} autoComplete="new-password" />
              <input type="password" placeholder="تأكيد كلمة المرور"
                value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}
                style={inputStyle} autoComplete="new-password" />
            </> : <>
              <div className="auth-tabs">
                <button style={{ ...buttonStyle, opacity: authMode === 'login' ? 1 : 0.55 }}
                  onClick={() => { setAuthMode('login'); setAuthError(''); setAuthMessage('') }}>دخول</button>
                <button style={{ ...buttonStyle, opacity: authMode === 'signup' ? 1 : 0.55 }}
                  onClick={() => { setAuthMode('signup'); setAuthError(''); setAuthMessage('') }}>إنشاء حساب</button>
              </div>

              <p>{authMode === 'signup'
                ? 'أنشئ حساباً بالبريد الإلكتروني وكلمة المرور.'
                : 'ادخل ببريدك الإلكتروني وكلمة المرور دون انتظار رسالة.'}</p>

              <input type="email" placeholder="البريد الإلكتروني" value={email}
                onChange={e => setEmail(e.target.value)} style={inputStyle} autoComplete="email" />

              <input type="password" placeholder="كلمة المرور (6 أحرف على الأقل)"
                value={password} onChange={e => setPassword(e.target.value)}
                style={inputStyle} autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} />

              {authMode === 'signup' && (
                <input type="password" placeholder="تأكيد كلمة المرور"
                  value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}
                  style={inputStyle} autoComplete="new-password" />
              )}
            </>}

            {authError && <p className="auth-error">{authError}</p>}
            {authMessage && <p className="auth-message">{authMessage}</p>}

            <button style={{ ...buttonStyle, width: '100%' }} disabled={authBusy}
              onClick={handlePasswordAuth}>
              {authBusy ? 'يرجى الانتظار...' : user ? 'حفظ كلمة المرور' : authMode === 'signup' ? 'إنشاء الحساب' : 'تسجيل الدخول'}
            </button>

            {!user && authMode === 'login' && (
              <button style={{ ...buttonStyle, width: '100%', marginTop: '9px', background: '#333', color: '#fff', border: '1px solid #c9a44c' }}
                disabled={authBusy} onClick={sendOneTimeLink}>
                الدخول برابط البريد لمرة واحدة (للحساب القديم)
              </button>
            )}
          </div>
        </div>
      )}

      {/* لوحة الإدارة */}
      {showAdmin && isAdmin && (
        <div style={adminOverlayStyle} dir="rtl">
          <div style={adminPanelStyle}>
            <div style={{ ...topStyle, gap: '12px', flexWrap: 'wrap' }}>
              <div>
                <h2 className="gold">لوحة إدارة MONYSHOP</h2>
                <small>إدارة الطلبات والمنتجات</small>
              </div>
              <div className="admin-tabs">
                <button style={buttonStyle} onClick={() => { setAdminTab('orders'); loadAdminOrders() }}>الطلبات</button>
                <button style={buttonStyle} onClick={() => { setAdminTab('products'); loadAdminProducts() }}>المنتجات</button>
                <button style={{ ...buttonStyle, background: '#444', color: '#fff' }}
                  onClick={() => setShowAdmin(false)}>إغلاق</button>
              </div>
            </div>

            {adminTab === 'orders' && <>
              {adminBusy && <p className="center-text">جاري تحميل الطلبات...</p>}
              {adminError && <p className="auth-error">{adminError}</p>}
              {!adminBusy && !adminError && adminOrders.length === 0 &&
                <p className="center-text">لا توجد طلبات حتى الآن.</p>}

              <div className="admin-list">
                {adminOrders.map(order => (
                  <article key={order.id} style={adminOrderCardStyle}>
                    <div className="admin-order-heading">
                      <strong className="gold">الطلب: {order.id}</strong>
                      <strong>{Number(order.total || 0).toLocaleString('fr-FR')} دج</strong>
                    </div>
                    <p><strong>الزبون:</strong> {order.customer_name}</p>
                    <p><strong>الهاتف:</strong> <a href={`tel:${order.phone}`} className="gold">{order.phone}</a></p>
                    <p><strong>العنوان:</strong> {order.address}</p>
                    <p><strong>تاريخ الطلب:</strong> {order.created_at ? new Date(order.created_at).toLocaleString('fr-FR') : '—'}</p>

                    <div className="order-products">
                      <strong className="gold">المنتجات:</strong>
                      {!order.items?.length ? <p>لا توجد تفاصيل للمنتجات في هذا الطلب.</p> :
                        order.items.map(item => (
                          <div key={item.id} className="order-product-line">
                            <div>{item.product_name} × {item.quantity}</div>
                            <small>
                              {item.selected_size ? `المقاس: ${item.selected_size} ` : ''}
                              {item.selected_color ? `| اللون: ${item.selected_color} ` : ''}
                              | سعر الوحدة: {Number(item.unit_price).toLocaleString('fr-FR')} دج
                            </small>
                          </div>
                        ))}
                    </div>

                    <div className="admin-order-actions">
                      <label htmlFor={`status-${order.id}`}>حالة الطلب:</label>
                      <select id={`status-${order.id}`} value={order.status || 'جديد'}
                        onChange={e => changeOrderStatus(order.id, e.target.value)}
                        style={adminSelectStyle}>
                        {['جديد', 'قيد التحضير', 'تم الشحن', 'مكتمل', 'ملغى'].map(status =>
                          <option key={status} value={status}>{status}</option>)}
                      </select>
                      <button type="button" disabled={deletingOrderId === order.id}
                        onClick={() => deleteAdminOrder(order)}
                        style={{ ...buttonStyle, background: '#a83232', color: '#fff' }}>
                        {deletingOrderId === order.id ? 'جاري الحذف...' : 'حذف الطلب'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>}

            {adminTab === 'products' && (
              <div className="admin-products-area">
                <h3 className="gold">{editingProductId ? 'تعديل المنتج' : 'إضافة منتج جديد'}</h3>

                <form onSubmit={saveProduct} style={productFormGridStyle}>
                  <input style={inputStyle} placeholder="اسم المنتج *" value={productForm.name}
                    onChange={e => setProductForm(p => ({ ...p, name: e.target.value }))} required />

                  <input style={inputStyle} placeholder="السعر بالدينار *" type="number" min="0" step="0.01"
                    value={productForm.price} onChange={e => setProductForm(p => ({ ...p, price: e.target.value }))} required />

                  <input style={inputStyle} placeholder="القسم (مثلاً: ملابس) *" value={productForm.category}
                    onChange={e => setProductForm(p => ({ ...p, category: e.target.value }))} required />

                  <input style={inputStyle} placeholder="القسم الفرعي (اختياري)" value={productForm.subcategory}
                    onChange={e => setProductForm(p => ({ ...p, subcategory: e.target.value }))} />

                  <select style={adminSelectStyle} value={productForm.gender}
                    onChange={e => setProductForm(p => ({ ...p, gender: e.target.value }))}>
                    <option value="رجالي">رجالي</option>
                    <option value="نسائي">نسائي</option>
                    <option value="أطفال">أطفال</option>
                    <option value="للجميع">للجميع</option>
                  </select>

                  <input style={inputStyle} placeholder="المخزون المتوفر *" type="number" min="0" step="1"
                    value={productForm.stock} onChange={e => setProductForm(p => ({ ...p, stock: e.target.value }))} required />

                  <input style={inputStyle} placeholder="المقاسات: S, M, L" value={productForm.sizes}
                    onChange={e => setProductForm(p => ({ ...p, sizes: e.target.value }))} />

                  <input style={inputStyle} placeholder="الألوان: أسود, أبيض" value={productForm.colors}
                    onChange={e => setProductForm(p => ({ ...p, colors: e.target.value }))} />

                  <div className="image-upload-area">
                    <label className="gold">صور المنتج من الهاتف أو الكمبيوتر</label>
                    <input type="file" accept="image/*" multiple onChange={handleImagesChange} style={inputStyle} />
                    <p className="muted-text">اختر عدة صور دفعة واحدة. الحد الأقصى 8 صور لكل منتج، وحجم كل صورة 5 ميغابايت كحد أقصى.</p>

                    <div className="image-preview-list">
                      {productForm.image_url && (
                        <div className="image-preview-item">
                          <img src={productForm.image_url} alt="الصورة الرئيسية" style={previewImageStyle}
                            onError={e => { e.currentTarget.style.display = 'none' }} />
                          <small className="gold">الصورة الرئيسية</small>
                        </div>
                      )}

                      {existingImageUrls.map((image, index) => (
                        <div key={`${image}-${index}`} className="image-preview-item">
                          <img src={image} alt={`صورة إضافية ${index + 1}`} style={previewImageStyle}
                            onError={e => { e.currentTarget.style.display = 'none' }} />
                          <button type="button" onClick={() => removeExistingImage(index)} style={removeImageButtonStyle}>حذف الصورة</button>
                        </div>
                      ))}

                      {imagePreviews.map((image, index) => (
                        <div key={`${image}-${index}`} className="image-preview-item">
                          <img src={image} alt={`صورة جديدة ${index + 1}`} style={previewImageStyle} />
                          <button type="button" onClick={() => removeNewImage(index)} style={removeImageButtonStyle}>إزالة</button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <textarea style={{ ...inputStyle, gridColumn: '1 / -1', minHeight: '85px' }}
                    placeholder="وصف المنتج" value={productForm.description}
                    onChange={e => setProductForm(p => ({ ...p, description: e.target.value }))} />

                  <div className="form-buttons">
                    <button type="submit" disabled={productBusy} style={buttonStyle}>
                      {productBusy ? 'جاري الحفظ والرفع...' : editingProductId ? 'حفظ التعديلات' : 'إضافة المنتج'}
                    </button>
                    {editingProductId && (
                      <button type="button" style={{ ...buttonStyle, background: '#444', color: '#fff' }}
                        onClick={resetProductForm}>إلغاء التعديل</button>
                    )}
                  </div>
                </form>

                <h3 className="gold admin-products-title">قائمة المنتجات</h3>
                {productBusy && <p>جاري تحميل المنتجات...</p>}
                {!productBusy && adminProducts.length === 0 && <p>لا توجد منتجات.</p>}

                <div className="admin-list">
                  {adminProducts.map(product => (
                    <article key={product.id} style={adminOrderCardStyle}>
                      <div className="admin-order-heading">
                        <strong>{product.name}</strong>
                        <strong className="gold">{Number(product.price || 0).toLocaleString('fr-FR')} دج</strong>
                      </div>

                      <div className="admin-product-images">
                        {getProductImages(product).map((image, index) => (
                          <img key={`${image}-${index}`} src={image}
                            alt={`${product.name} ${index + 1}`} loading="lazy"
                            onError={e => { e.currentTarget.style.display = 'none' }} />
                        ))}
                      </div>

                      <p>القسم: {product.category || '—'} | المخزون: {product.stock ?? 0}</p>
                      <p className={product.is_active ? 'product-visible' : 'product-hidden'}>
                        {product.is_active ? 'ظاهر في المتجر' : 'مخفي'}
                      </p>

                      <div className="admin-order-actions">
                        <button type="button" style={buttonStyle} onClick={() => editProduct(product)}>تعديل</button>
                        {product.is_active && (
                          <button type="button" style={{ ...buttonStyle, background: '#a83232', color: '#fff' }}
                            onClick={() => deactivateProduct(product)}>إخفاء من المتجر</button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* معلومات الزبون وإرسال الطلب */}
      {showCheckout && (
        <div onClick={() => setShowCheckout(false)} style={centerOverlayStyle}>
          <form onSubmit={submitOrder} onClick={e => e.stopPropagation()}
            style={loginPanelStyle} dir="rtl">
            <h2 className="gold">معلومات الزبون</h2>
            <p>يرجى إدخال معلوماتك لإتمام الطلب.</p>

            <label>الاسم الكامل</label>
            <input style={inputStyle} value={customerName}
              onChange={e => setCustomerName(e.target.value)}
              placeholder="أدخل اسمك الكامل" required />

            <label>رقم الهاتف</label>
            <input style={inputStyle} type="tel" value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="أدخل رقم هاتفك" required />

            <label>عنوان المنزل بالتفصيل</label>
            <textarea style={{ ...inputStyle, minHeight: '90px' }}
              value={address} onChange={e => setAddress(e.target.value)}
              placeholder="الولاية، البلدية، الحي، الشارع..." required />

            <h3 className="gold">المبلغ الإجمالي التقريبي: {cartTotal.toLocaleString('fr-FR')} دج</h3>

            <button type="submit" disabled={orderBusy}
              style={{ ...buttonStyle, width: '100%', marginTop: '12px' }}>
              {orderBusy ? 'جاري إرسال الطلب...' : 'تأكيد وإرسال الطلب'}
            </button>

            <button type="button" onClick={() => setShowCheckout(false)}
              style={{ ...buttonStyle, width: '100%', marginTop: '10px', background: '#444', color: '#fff' }}>
              رجوع
            </button>
          </form>
        </div>
      )}

      <footer className="footer">
        <img src="/images/logo.png" alt="MONYSHOP" className="logo-image"
          onError={e => { e.currentTarget.style.display = 'none' }} />
        <p>كل الأناقة في مكان واحد</p>
        <small>© 2026 MONYSHOP - جميع الحقوق محفوظة</small>
      </footer>
    </div>
  )
}

const overlayStyle = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)',
  zIndex: 99999, display: 'flex', justifyContent: 'flex-start'
}

const centerOverlayStyle = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
  zIndex: 100000, display: 'flex', alignItems: 'center',
  justifyContent: 'center', padding: '15px', overflowY: 'auto'
}

const panelStyle = {
  width: 'min(420px, 100%)', height: '100%', overflowY: 'auto',
  background: '#151515', color: '#fff', padding: '22px', boxSizing: 'border-box'
}

const loginPanelStyle = {
  width: 'min(430px, 100%)', maxHeight: '90vh', overflowY: 'auto',
  background: '#151515', color: '#fff', padding: '25px',
  borderRadius: '12px', border: '1px solid #c9a44c', boxSizing: 'border-box'
}

const topStyle = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  borderBottom: '1px solid #444', paddingBottom: '12px'
}

const adminOverlayStyle = {
  position: 'fixed', inset: 0, zIndex: 200000,
  background: 'rgba(0,0,0,0.94)', overflowY: 'auto',
  padding: '18px', boxSizing: 'border-box'
}

const adminPanelStyle = {
  width: 'min(900px, 100%)', margin: '0 auto', minHeight: '100%',
  background: '#151515', color: '#fff', padding: '22px',
  border: '1px solid #c9a44c', borderRadius: '12px', boxSizing: 'border-box'
}

const adminOrderCardStyle = {
  background: '#202020', border: '1px solid #444',
  borderRadius: '10px', padding: '16px', overflowWrap: 'anywhere'
}

const adminSelectStyle = {
  minWidth: '170px', padding: '10px', borderRadius: '7px',
  border: '1px solid #c9a44c', background: '#222',
  color: '#fff', fontSize: '15px'
}

const productFormGridStyle = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
  gap: '8px', alignItems: 'start'
}

const previewImageStyle = {
  width: '100px', height: '100px', objectFit: 'cover',
  borderRadius: '8px', border: '2px solid #c9a44c'
}

const removeImageButtonStyle = {
  display: 'block', width: '100%', marginTop: '5px',
  padding: '5px', background: '#a83232', color: '#fff',
  border: 'none', borderRadius: '5px', cursor: 'pointer'
}
