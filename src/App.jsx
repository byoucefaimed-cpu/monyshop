
import React, { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

// تحويل المقاسات والألوان والصور إلى مصفوفة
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
        .map(item => item.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean)
    }
  }

  return []
}

// تحويل روابط الصور إلى روابط قابلة للعرض
function normalizeImageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return ''

  let image = value.trim().replace(/^["']|["']$/g, '')

  // روابط الإنترنت والصور المؤقتة
  if (/^(https?:\/\/|data:|blob:)/i.test(image)) {
    return image
  }

  // الصور الموجودة داخل public
  if (image.startsWith('/')) {
    return image
  }

  if (image.startsWith('images/')) {
    return `/${image}`
  }

  // إزالة اسم Bucket إذا كان موجوداً
  image = image
    .replace(/^product-images\//, '')
    .replace(/^\/+/, '')

  if (!image) return ''

  const { data } = supabase.storage
    .from('product-images')
    .getPublicUrl(image)

  return data?.publicUrl || ''
}

// جمع الصورة الرئيسية والصور الإضافية
function getProductImages(product) {
  if (!product) return []

  const images = [
    product.image_url,
    ...getOptions(product.image_urls)
  ]
    .map(normalizeImageUrl)
    .filter(Boolean)

  return [...new Set(images)]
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

  // لوحة الإدارة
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

  // حالات الصور
  const [selectedImages, setSelectedImages] = useState([])
  const [imagePreviews, setImagePreviews] = useState([])
  const [existingImageUrls, setExistingImageUrls] = useState([])
  const [activeProductImages, setActiveProductImages] = useState({})

  const previewUrlsRef = useRef([])

  const [productForm, setProductForm] = useState({
    name: '',
    description: '',
    price: '',
    category: '',
    subcategory: '',
    gender: 'رجالي',
    image_url: '',
    sizes: '',
    colors: '',
    stock: '0'
  })

  // تحميل المنتجات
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
        setProducts(data || [])
        setCategories([
          ...new Set((data || []).map(p => p.category).filter(Boolean))
        ])
      }

      setLoading(false)
    }

    loadStore()

    return () => {
      mounted = false
    }
  }, [])

  // متابعة تسجيل الدخول
  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setUser(data.session?.user || null)
      }
    })

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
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

  // حفظ السلة
  useEffect(() => {
    localStorage.setItem('monyshop_cart', JSON.stringify(cart))
  }, [cart])

  // منع تمرير الصفحة عند فتح النوافذ
  useEffect(() => {
    document.body.style.overflow =
      showCart || showLogin || showCheckout || showAdmin
        ? 'hidden'
        : ''

    return () => {
      document.body.style.overflow = ''
    }
  }, [showCart, showLogin, showCheckout, showAdmin])

  // تحرير روابط الصور المؤقتة عند مغادرة الصفحة
  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach(url => {
        URL.revokeObjectURL(url)
      })

      previewUrlsRef.current = []
    }
  }, [])

  const filteredProducts = category === 'الكل'
    ? products
    : products.filter(p => p.category === category)

  const cartCount = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  )

  const cartTotal = cart.reduce(
    (sum, item) =>
      sum + Number(item.product.price || 0) * item.quantity,
    0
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

  // تغيير المقاس أو اللون
  function updateOption(id, field, value) {
    setSelectedOptions(previous => ({
      ...previous,
      [id]: {
        ...previous[id],
        [field]: value
      }
    }))
  }

  // إضافة منتج إلى السلة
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

  // الدخول برابط البريد للحسابات القديمة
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

    if (error) {
      setAuthError(error.message)
    } else {
      setAuthMessage(
        'أرسلنا رابطاً لمرة واحدة. بعد الدخول افتح «تعيين كلمة المرور» لحفظ كلمة مرور دائمة.'
      )
    }
  }

  // تسجيل الدخول وإنشاء الحساب وتعيين كلمة المرور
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
        if (password !== confirmPassword) {
          throw new Error('كلمتا المرور غير متطابقتين.')
        }

        const { error } = await supabase.auth.updateUser({ password })

        if (error) throw error

        setAuthMessage(
          'تم تعيين كلمة المرور بنجاح. يمكنك استعمالها في المرات القادمة.'
        )

        setPassword('')
        setConfirmPassword('')
      } else if (authMode === 'signup') {
        if (password !== confirmPassword) {
          throw new Error('كلمتا المرور غير متطابقتين.')
        }

        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin
          }
        })

        if (error) throw error

        if (data.session) {
          setShowLogin(false)
          setAuthMessage('تم إنشاء الحساب وتسجيل الدخول بنجاح.')
        } else {
          setAuthMessage(
            'تم إنشاء الحساب. تحقق من بريدك لتأكيده أول مرة، وبعدها استعمل البريد وكلمة المرور للدخول.'
          )
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password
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

  // تحميل طلبات الإدارة
  async function loadAdminOrders() {
    if (!isAdmin) {
      setAdminError('ليس لديك صلاحية الدخول إلى لوحة الإدارة.')
      return
    }

    setAdminBusy(true)
    setAdminError('')

    try {
      const { data: orders, error: ordersError } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })

      if (ordersError) throw ordersError

      const orderIds = (orders || []).map(order => order.id)
      let items = []

      if (orderIds.length > 0) {
        const { data: orderItems, error: itemsError } = await supabase
          .from('order_items')
          .select('*')
          .in('order_id', orderIds)

        if (itemsError) throw itemsError

        items = orderItems || []
      }

      const ordersWithItems = (orders || []).map(order => ({
        ...order,
        items: items.filter(item => item.order_id === order.id)
      }))

      setAdminOrders(ordersWithItems)
    } catch (error) {
      console.error('Admin orders error:', error)
      setAdminError(error.message || 'تعذر تحميل الطلبات.')
    } finally {
      setAdminBusy(false)
    }
  }

  // تحميل منتجات الإدارة
  async function loadAdminProducts() {
    if (!isAdmin) return

    setProductBusy(true)
    setAdminError('')

    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      setAdminError(error.message)
    } else {
      setAdminProducts(data || [])
    }

    setProductBusy(false)
  }

  // تحرير المعاينات الحالية
  function clearImagePreviews() {
    previewUrlsRef.current.forEach(url => {
      URL.revokeObjectURL(url)
    })

    previewUrlsRef.current = []
  }

  // إعادة نموذج المنتج إلى حالته الأصلية
  function resetProductForm() {
    clearImagePreviews()

    setEditingProductId(null)
    setSelectedImages([])
    setImagePreviews([])
    setExistingImageUrls([])

    setProductForm({
      name: '',
      description: '',
      price: '',
      category: '',
      subcategory: '',
      gender: 'رجالي',
      image_url: '',
      sizes: '',
      colors: '',
      stock: '0'
    })
  }

  // تعديل منتج موجود
  function editProduct(product) {
    clearImagePreviews()

    setEditingProductId(product.id)
    setSelectedImages([])
    setImagePreviews([])

    setExistingImageUrls(
      getOptions(product.image_urls)
        .map(normalizeImageUrl)
        .filter(Boolean)
    )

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

  // اختيار عدة صور من الهاتف أو الكمبيوتر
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

    const currentCount =
      (productForm.image_url ? 1 : 0) +
      existingImageUrls.length +
      selectedImages.length

    if (currentCount + files.length > 8) {
      alert('الحد الأقصى هو 8 صور لكل منتج.')
      e.target.value = ''
      return
    }

    const previews = files.map(file => URL.createObjectURL(file))

    previewUrlsRef.current = [
      ...previewUrlsRef.current,
      ...previews
    ]

    setSelectedImages(previous => [...previous, ...files])
    setImagePreviews(previous => [...previous, ...previews])

    e.target.value = ''
  }

  function removeNewImage(index) {
    const preview = imagePreviews[index]

    if (preview?.startsWith('blob:')) {
      URL.revokeObjectURL(preview)

      previewUrlsRef.current =
        previewUrlsRef.current.filter(url => url !== preview)
    }

    setSelectedImages(previous =>
      previous.filter((_, i) => i !== index)
    )

    setImagePreviews(previous =>
      previous.filter((_, i) => i !== index)
    )
  }

  function removeExistingImage(index) {
    setExistingImageUrls(previous =>
      previous.filter((_, i) => i !== index)
    )
  }

  // إضافة منتج أو تعديله ورفع الصور إلى Supabase
  async function saveProduct(e) {
    e.preventDefault()

    if (!isAdmin) {
      return alert('ليس لديك صلاحية إدارة المنتجات.')
    }

    const price = Number(productForm.price)
    const stock = Number(productForm.stock)

    if (
      !productForm.name.trim() ||
      !productForm.category.trim() ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      alert('تحقق من الاسم والقسم والسعر والمخزون.')
      return
    }

    if (
      (productForm.image_url ? 1 : 0) +
      existingImageUrls.length +
      selectedImages.length > 8
    ) {
      alert('الحد الأقصى هو 8 صور لكل منتج.')
      return
    }

    setProductBusy(true)

    try {
      let imageUrl = normalizeImageUrl(productForm.image_url) || null
      const uploadedUrls = []

      for (const selectedImage of selectedImages) {
        const extension = (
          selectedImage.name.split('.').pop() || 'jpg'
        ).toLowerCase()

        const fileName =
          `${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`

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
          .from('product-images')
          .getPublicUrl(filePath)

        if (!publicData?.publicUrl) {
          throw new Error('تعذر الحصول على رابط الصورة المرفوعة.')
        }

        uploadedUrls.push(publicData.publicUrl)
      }

      // استخدام أول صورة مرفوعة كصورة رئيسية عند عدم وجود صورة رئيسية
      if (!imageUrl && uploadedUrls.length > 0) {
        imageUrl = uploadedUrls.shift()
      }

      const payload = {
        name: productForm.name.trim(),
        description: productForm.description.trim(),
        price,
        category: productForm.category.trim(),
        subcategory: productForm.subcategory.trim() || null,
        gender: productForm.gender,
        image_url: imageUrl,
        image_urls: [
          ...existingImageUrls,
          ...uploadedUrls
        ],
        sizes: productForm.sizes
          .split(',')
          .map(x => x.trim())
          .filter(Boolean),
        colors: productForm.colors
          .split(',')
          .map(x => x.trim())
          .filter(Boolean),
        stock,
        is_active: true,
        updated_at: new Date().toISOString()
      }

      const query = editingProductId
        ? supabase
            .from('products')
            .update(payload)
            .eq('id', editingProductId)
            .select()
            .single()
        : supabase
            .from('products')
            .insert(payload)
            .select()
            .single()

      const { data, error } = await query

      if (error) throw error

      setAdminProducts(previous =>
        editingProductId
          ? previous.map(item => item.id === data.id ? data : item)
          : [data, ...previous]
      )

      setProducts(previous =>
        editingProductId
          ? previous.map(item => item.id === data.id ? data : item)
          : [data, ...previous]
      )

      setCategories(previous =>
        [...new Set([...previous, data.category].filter(Boolean))]
      )

      resetProductForm()

      alert(
        editingProductId
          ? 'تم تعديل المنتج بنجاح.'
          : 'تمت إضافة المنتج بنجاح.'
      )
    } catch (error) {
      console.error('Save product error:', error)
      alert('تعذر حفظ المنتج: ' + (error.message || 'حدث خطأ'))
    } finally {
      setProductBusy(false)
    }
  }

  // إخفاء منتج دون حذفه
  async function deactivateProduct(product) {
    if (!isAdmin) return

    if (!window.confirm(
      `هل تريد إخفاء المنتج «${product.name}» من المتجر؟`
    )) {
      return
    }

    const { error } = await supabase
      .from('products')
      .update({
        is_active: false,
        updated_at: new Date().toISOString()
      })
      .eq('id', product.id)

    if (error) {
      alert('تعذر إخفاء المنتج: ' + error.message)
      return
    }

    setAdminProducts(previous =>
      previous.map(item =>
        item.id === product.id
          ? { ...item, is_active: false }
          : item
      )
    )

    setProducts(previous =>
      previous.filter(item => item.id !== product.id)
    )

    alert('تم إخفاء المنتج من المتجر.')
  }

  // تغيير حالة الطلب
  async function changeOrderStatus(orderId, newStatus) {
    if (!isAdmin) {
      alert('ليس لديك صلاحية تغيير حالة الطلب.')
      return
    }

    const { data, error } = await supabase
      .from('orders')
      .update({ status: newStatus })
      .eq('id', orderId)
      .select()
      .single()

    if (error) {
      alert('تعذر تحديث حالة الطلب: ' + error.message)
      return
    }

    setAdminOrders(previous =>
      previous.map(order =>
        order.id === orderId
          ? { ...order, status: data.status }
          : order
      )
    )
  }

  // حذف الطلب وتفاصيله من لوحة الإدارة
  async function deleteAdminOrder(order) {
    if (!isAdmin) {
      alert('ليس لديك صلاحية حذف الطلبات.')
      return
    }

    const confirmed = window.confirm(
      `هل أنت متأكد من حذف الطلب رقم ${order.id}؟ لا يمكن التراجع عن هذا الإجراء.`
    )

    if (!confirmed) return

    setDeletingOrderId(order.id)

    try {
      // حذف تفاصيل الطلب أولاً حتى لا تبقى سجلات مرتبطة به
      const { error: itemsError } = await supabase
        .from('order_items')
        .delete()
        .eq('order_id', order.id)

      if (itemsError) throw itemsError

      const { error: orderError } = await supabase
        .from('orders')
        .delete()
        .eq('id', order.id)

      if (orderError) throw orderError

      setAdminOrders(previous =>
        previous.filter(item => item.id !== order.id)
      )

      alert('تم حذف الطلب بنجاح.')
    } catch (error) {
      console.error('Delete order error:', error)
      alert('تعذر حذف الطلب: ' + (error.message || 'حدث خطأ غير معروف'))
    } finally {
      setDeletingOrderId(null)
    }
  }

  // تسجيل الخروج
  async function signOut() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      alert(error.message)
    } else {
      setUser(null)
      setShowAdmin(false)
      alert('تم تسجيل الخروج.')
    }
  }

  // بدء عملية الشراء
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

  // إرسال الطلب عبر RPC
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

    if (
      !customerName.trim() ||
      !phone.trim() ||
      !address.trim()
    ) {
      alert('يرجى ملء جميع المعلومات.')
      return
    }

    setOrderBusy(true)

    try {
      // الأسعار والمخزون يتم التحقق منهما داخل قاعدة البيانات
      const { data, error } = await supabase.rpc(
        'monyshop_create_order',
        {
          p_customer_name: customerName.trim(),
          p_phone: phone.trim(),
          p_address: address.trim(),
          p_items: cart.map(item => ({
            product_id: item.product.id,
            quantity: item.quantity,
            selected_size: item.selectedSize || null,
            selected_color: item.selectedColor || null
          }))
        }
      )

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

      alert(
        'تم إرسال طلبك بنجاح! رقم الطلب: ' + data.order_id +
        '\nالإجمالي المؤكد: ' +
        Number(data.total).toLocaleString('fr-FR') + ' دج'
      )
    } catch (error) {
      console.error('Order error:', error)

      alert(
        'لم نتمكن من حفظ الطلب: ' +
        (error.message || 'حدث خطأ غير معروف')
      )
    } finally {
      setOrderBusy(false)
    }
  }

  return (
    <div className="app" dir="rtl">

      {/* الهيدر والشعار */}
      <header className="header">
        <div className="header-logo">
          <img
            src="/images/logo.png"
            alt="MONYSHOP"
            className="logo-image"
            onError={e => {
              e.currentTarget.style.display = 'none'
            }}
          />
        </div>

        <div style={{
          display: 'flex',
          gap: '10px',
          flexWrap: 'wrap',
          alignItems: 'center'
        }}>
          {user ? (
            <>
              <button
                style={buttonStyle}
                onClick={() => {
                  setAuthError('')
                  setAuthMessage('')
                  setShowLogin(true)
                }}
              >
                تعيين كلمة المرور
              </button>

              {isAdmin && (
                <button
                  style={buttonStyle}
                  onClick={() => {
                    setShowAdmin(true)
                    setAdminTab('orders')
                    loadAdminOrders()
                    loadAdminProducts()
                  }}
                >
                  لوحة الإدارة
                </button>
              )}

              <button
                style={buttonStyle}
                onClick={signOut}
              >
                تسجيل الخروج
              </button>
            </>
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
        <p style={{
          textAlign: 'center',
          color: '#c9a44c'
        }}>
          مرحباً بك: {user.email}
        </p>
      )}

      <main>
        {/* الواجهة الرئيسية */}
        <section className="hero">
          <p className="gold">WELCOME TO MONYSHOP</p>
          <h1>أناقتك تبدأ من هنا</h1>
          <p>اكتشف أحدث الملابس والأحذية والعطور</p>

          <a href="#products" className="hero-button">
            تسوق الآن
          </a>
        </section>

        {/* الأقسام */}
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

        {/* المنتجات */}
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
                const images = getProductImages(product)

                const activeIndex = Math.min(
                  activeProductImages[product.id] || 0,
                  Math.max(images.length - 1, 0)
                )

                return (
                  <article
                    className="product-card"
                    key={product.id}
                  >
                    <div>
                      {/* الصورة الرئيسية */}
                      {images.length > 0 ? (
                        <>
                          <img
                            src={images[activeIndex] || images[0]}
                            alt={product.name}
                            className="product-image"
                            loading="lazy"
                            onError={e => {
                              e.currentTarget.style.display = 'none'

                              const placeholder =
                                e.currentTarget.nextElementSibling

                              if (placeholder) {
                                placeholder.style.display = 'flex'
                              }
                            }}
                          />

                          <div
                            className="product-image"
                            style={{
                              display: 'none',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '40px'
                            }}
                          >
                            🛍️
                          </div>
                        </>
                      ) : (
                        <div className="product-image">
                          🛍️
                        </div>
                      )}

                      {/* الصور المصغرة */}
                      {images.length > 1 && (
                        <div style={{
                          display: 'flex',
                          gap: '7px',
                          overflowX: 'auto',
                          padding: '8px'
                        }}>
                          {images.map((image, index) => (
                            <img
                              key={`${image}-${index}`}
                              src={image}
                              alt={`${product.name} ${index + 1}`}
                              loading="lazy"
                              onError={e => {
                                e.currentTarget.style.display = 'none'
                              }}
                              onClick={() =>
                                setActiveProductImages(previous => ({
                                  ...previous,
                                  [product.id]: index
                                }))
                              }
                              style={{
                                width: '55px',
                                height: '55px',
                                minWidth: '55px',
                                objectFit: 'cover',
                                borderRadius: '6px',
                                cursor: 'pointer',
                                border: activeIndex === index
                                  ? '2px solid #c9a44c'
                                  : '1px solid #555'
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>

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
                          <label>المقاس:</label>

                          <select
                            value={options.size || sizes[0]}
                            onChange={e =>
                              updateOption(
                                product.id,
                                'size',
                                e.target.value
                              )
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
                              updateOption(
                                product.id,
                                'color',
                                e.target.value
                              )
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
              <h2 style={{ color: '#c9a44c' }}>
                🛒 سلة المشتريات
              </h2>

              <button
                style={buttonStyle}
                onClick={() => setShowCart(false)}
              >
                ✕ إغلاق
              </button>
            </div>

            {cart.length === 0 ? (
              <p style={{
                textAlign: 'center',
                marginTop: '40px'
              }}>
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
                      gap: '10px',
                      alignItems: 'center'
                    }}>
                      <button
                        style={buttonStyle}
                        onClick={() => changeQuantity(item.key, -1)}
                      >
                        −
                      </button>

                      <strong>{item.quantity}</strong>

                      <button
                        style={buttonStyle}
                        onClick={() => changeQuantity(item.key, 1)}
                      >
                        +
                      </button>

                      <button
                        style={{
                          ...buttonStyle,
                          background: '#a83232',
                          color: '#fff'
                        }}
                        onClick={() => removeFromCart(item.key)}
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}

                <h2 style={{ color: '#c9a44c' }}>
                  الإجمالي التقريبي: {cartTotal.toLocaleString('fr-FR')} دج
                </h2>

                <button
                  style={{
                    ...buttonStyle,
                    width: '100%',
                    marginTop: '12px'
                  }}
                  onClick={startCheckout}
                >
                  إتمام الطلب
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* نافذة تسجيل الدخول */}
      {showLogin && (
        <div
          onClick={() => setShowLogin(false)}
          style={centerOverlayStyle}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={loginPanelStyle}
            dir="rtl"
          >
            <div style={topStyle}>
              <h2 style={{ color: '#c9a44c' }}>
                تسجيل الدخول
              </h2>

              <button
                style={buttonStyle}
                onClick={() => setShowLogin(false)}
              >
                ✕
              </button>
            </div>

            {user ? (
              <>
                <p>
                  أنت مسجل الدخول. عيّن كلمة مرور لحسابك حتى لا تحتاج إلى رابط البريد في كل مرة.
                </p>

                <input
                  type="password"
                  placeholder="كلمة المرور الجديدة"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  style={inputStyle}
                  autoComplete="new-password"
                />

                <input
                  type="password"
                  placeholder="تأكيد كلمة المرور"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  style={inputStyle}
                  autoComplete="new-password"
                />
              </>
            ) : (
              <>
                <div style={{
                  display: 'flex',
                  gap: '8px',
                  marginBottom: '14px'
                }}>
                  <button
                    style={{
                      ...buttonStyle,
                      opacity: authMode === 'login' ? 1 : 0.55
                    }}
                    onClick={() => {
                      setAuthMode('login')
                      setAuthError('')
                      setAuthMessage('')
                    }}
                  >
                    دخول
                  </button>

                  <button
                    style={{
                      ...buttonStyle,
                      opacity: authMode === 'signup' ? 1 : 0.55
                    }}
                    onClick={() => {
                      setAuthMode('signup')
                      setAuthError('')
                      setAuthMessage('')
                    }}
                  >
                    إنشاء حساب
                  </button>
                </div>

                <p>
                  {authMode === 'signup'
                    ? 'أنشئ حساباً بالبريد الإلكتروني وكلمة المرور.'
                    : 'ادخل ببريدك الإلكتروني وكلمة المرور دون انتظار رسالة.'}
                </p>

                <input
                  type="email"
                  placeholder="البريد الإلكتروني"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  style={inputStyle}
                  autoComplete="email"
                />

                <input
                  type="password"
                  placeholder="كلمة المرور (6 أحرف على الأقل)"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  style={inputStyle}
                  autoComplete={
                    authMode === 'signup'
                      ? 'new-password'
                      : 'current-password'
                  }
                />

                {authMode === 'signup' && (
                  <input
                    type="password"
                    placeholder="تأكيد كلمة المرور"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    style={inputStyle}
                    autoComplete="new-password"
                  />
                )}
              </>
            )}

            {authError && (
              <p style={{ color: '#ff7777' }}>
                {authError}
              </p>
            )}

            {authMessage && (
              <p style={{ color: '#c9a44c' }}>
                {authMessage}
              </p>
            )}

            <button
              style={{ ...buttonStyle, width: '100%' }}
              disabled={authBusy}
              onClick={handlePasswordAuth}
            >
              {authBusy
                ? 'يرجى الانتظار...'
                : user
                  ? 'حفظ كلمة المرور'
                  : authMode === 'signup'
                    ? 'إنشاء الحساب'
                    : 'تسجيل الدخول'}
            </button>

            {!user && authMode === 'login' && (
              <button
                style={{
                  ...buttonStyle,
                  width: '100%',
                  marginTop: '9px',
                  background: '#333',
                  color: '#fff',
                  border: '1px solid #c9a44c'
                }}
                disabled={authBusy}
                onClick={sendOneTimeLink}
              >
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
            <div style={{
              ...topStyle,
              gap: '12px',
              flexWrap: 'wrap'
            }}>
              <div>
                <h2 style={{
                  color: '#c9a44c',
                  margin: '0 0 6px'
                }}>
                  لوحة إدارة MONYSHOP
                </h2>

                <small style={{ color: '#bbb' }}>
                  إدارة الطلبات والمنتجات
                </small>
              </div>

              <div style={{
                display: 'flex',
                gap: '8px',
                flexWrap: 'wrap'
              }}>
                <button
                  style={buttonStyle}
                  onClick={() => {
                    setAdminTab('orders')
                    loadAdminOrders()
                  }}
                >
                  الطلبات
                </button>

                <button
                  style={buttonStyle}
                  onClick={() => {
                    setAdminTab('products')
                    loadAdminProducts()
                  }}
                >
                  المنتجات
                </button>

                <button
                  style={{
                    ...buttonStyle,
                    background: '#444',
                    color: '#fff'
                  }}
                  onClick={() => setShowAdmin(false)}
                >
                  إغلاق
                </button>
              </div>
            </div>

            {/* الطلبات */}
            {adminTab === 'orders' && (
              <>
                {adminBusy && (
                  <p style={{ textAlign: 'center' }}>
                    جاري تحميل الطلبات...
                  </p>
                )}

                {adminError && (
                  <p style={{ color: '#ff7777' }}>
                    {adminError}
                  </p>
                )}

                {!adminBusy &&
                  !adminError &&
                  adminOrders.length === 0 && (
                    <p style={{
                      textAlign: 'center',
                      marginTop: '35px'
                    }}>
                      لا توجد طلبات حتى الآن.
                    </p>
                  )}

                <div style={{
                  display: 'grid',
                  gap: '16px',
                  marginTop: '18px'
                }}>
                  {adminOrders.map(order => (
                    <article
                      key={order.id}
                      style={adminOrderCardStyle}
                    >
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '10px',
                        flexWrap: 'wrap'
                      }}>
                        <strong style={{ color: '#c9a44c' }}>
                          الطلب: {order.id}
                        </strong>

                        <strong>
                          {Number(order.total || 0).toLocaleString('fr-FR')} دج
                        </strong>
                      </div>

                      <p>
                        <strong>الزبون:</strong> {order.customer_name}
                      </p>

                      <p>
                        <strong>الهاتف:</strong>{' '}
                        <a
                          href={`tel:${order.phone}`}
                          style={{ color: '#c9a44c' }}
                        >
                          {order.phone}
                        </a>
                      </p>

                      <p>
                        <strong>العنوان:</strong> {order.address}
                      </p>

                      <p>
                        <strong>تاريخ الطلب:</strong>{' '}
                        {order.created_at
                          ? new Date(order.created_at).toLocaleString('fr-FR')
                          : '—'}
                      </p>

                      <div style={{
                        borderTop: '1px solid #444',
                        paddingTop: '10px',
                        marginTop: '10px'
                      }}>
                        <strong style={{ color: '#c9a44c' }}>
                          المنتجات:
                        </strong>

                        {!order.items || order.items.length === 0 ? (
                          <p>
                            لا توجد تفاصيل للمنتجات في هذا الطلب.
                          </p>
                        ) : (
                          order.items.map(item => (
                            <div
                              key={item.id}
                              style={{
                                padding: '8px 0',
                                borderBottom: '1px solid #333'
                              }}
                            >
                              <div>
                                {item.product_name} × {item.quantity}
                              </div>

                              <small style={{ color: '#bbb' }}>
                                {item.selected_size
                                  ? `المقاس: ${item.selected_size} `
                                  : ''}
                                {item.selected_color
                                  ? `| اللون: ${item.selected_color} `
                                  : ''}
                                | سعر الوحدة: {Number(item.unit_price).toLocaleString('fr-FR')} دج
                              </small>
                            </div>
                          ))
                        )}
                      </div>

                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        flexWrap: 'wrap',
                        marginTop: '14px'
                      }}>
                        <label htmlFor={`status-${order.id}`}>
                          حالة الطلب:
                        </label>

                        <select
                          id={`status-${order.id}`}
                          value={order.status || 'جديد'}
                          onChange={e =>
                            changeOrderStatus(order.id, e.target.value)
                          }
                          style={adminSelectStyle}
                        >
                          {[
                            'جديد',
                            'قيد التحضير',
                            'تم الشحن',
                            'مكتمل',
                            'ملغى'
                          ].map(status => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={deletingOrderId === order.id}
                          onClick={() => deleteAdminOrder(order)}
                          style={{
                            ...buttonStyle,
                            background: '#a83232',
                            color: '#fff',
                            opacity: deletingOrderId === order.id ? 0.6 : 1,
                            cursor: deletingOrderId === order.id ? 'wait' : 'pointer'
                          }}
                        >
                          {deletingOrderId === order.id ? 'جاري الحذف...' : 'حذف الطلب'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}

            {/* إدارة المنتجات */}
            {adminTab === 'products' && (
              <div style={{ marginTop: '20px' }}>
                <h3 style={{ color: '#c9a44c' }}>
                  {editingProductId
                    ? 'تعديل المنتج'
                    : 'إضافة منتج جديد'}
                </h3>

                <form
                  onSubmit={saveProduct}
                  style={productFormGridStyle}
                >
                  <input
                    style={inputStyle}
                    placeholder="اسم المنتج *"
                    value={productForm.name}
                    onChange={e =>
                      setProductForm(p => ({
                        ...p,
                        name: e.target.value
                      }))
                    }
                    required
                  />

                  <input
                    style={inputStyle}
                    placeholder="السعر بالدينار *"
                    type="number"
                    min="0"
                    step="0.01"
                    value={productForm.price}
                    onChange={e =>
                      setProductForm(p => ({
                        ...p,
                        price: e.target.value
                      }))
                    }
                    required
                  />

                  <input
                    style={inputStyle}
                    placeholder="القسم (مثلاً: ملابس) *"
                    value={productForm.category}
                    onChange={e =>
                      setProductForm(p => ({
                        ...p,
                        category: e.target.value
                      }))
                    }
                    required
                  />

                  <input
                    style={inputStyle}
                    placeholder="القسم الفرعي (اختياري)"
                    value={productForm.subcategory}
                    onChange={e =>
                      setProductForm(p => ({
                        ...p,
                        subcategory: e.target.value
                      }))
                    }
                  />

                  <select
                    style={adminSelectStyle}
                    value={productForm.gender}
                    onChange={e =>
                      setProductForm(p => ({
                        ...p,
                        gender: e.target.value
                      }))
                    }
                  >
                    <option value="رجالي">رجالي</option>
                    <option value="نسائي">نسائي</option>
                    <option value="أطفال">أطفال</option>
                    <option value="للجميع">للجميع</option>
                  </select>

                  <input
                    style={inputStyle}
                    placeholder="المخزون المتوفر *"
                    type="number"
                    min="0"
                    step="1"
                    value={productForm.stock}
                    onChange={e =>
                      setProductForm(p => ({
                        ...p,
                        stock: e.target.value
                      }))
                    }
                    required
                  />

                  <input
                    style={inputStyle}
                    placeholder="المقاسات مفصولة بفاصلة: S, M, L"
                    value={productForm.sizes}
                    onChange={e =>
                      setProductForm(p => ({
                        ...p,
                        sizes: e.target.value
                      }))
                    }
                  />

                  <input
                    style={inputStyle}
                    placeholder="الألوان مفصولة بفاصلة: أسود, أبيض"
                    value={productForm.colors}
                    onChange={e =>
                      setProductForm(p => ({
                        ...p,
                        colors: e.target.value
                      }))
                    }
                  />

                  {/* اختيار عدة صور للمنتج */}
                  <div style={{
                    gridColumn: '1 / -1',
                    margin: '10px 0'
                  }}>
                    <label style={{
                      display: 'block',
                      marginBottom: '10px',
                      color: '#c9a44c'
                    }}>
                      صور المنتج من الهاتف أو الكمبيوتر
                    </label>

                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleImagesChange}
                      style={{
                        ...inputStyle,
                        background: '#292929',
                        cursor: 'pointer'
                      }}
                    />

                    <p style={{ color: '#bbb' }}>
                      اختر عدة صور دفعة واحدة. الحد الأقصى 8 صور لكل منتج،
                      وحجم كل صورة 5 ميغابايت كحد أقصى.
                    </p>

                    <div style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '10px',
                      marginTop: '12px'
                    }}>
                      {productForm.image_url && (
                        <div style={{ textAlign: 'center' }}>
                          <img
                            src={productForm.image_url}
                            alt="الصورة الرئيسية"
                            style={previewImageStyle}
                            onError={e => {
                              e.currentTarget.style.display = 'none'
                            }}
                          />

                          <small style={{
                            display: 'block',
                            color: '#c9a44c'
                          }}>
                            الصورة الرئيسية
                          </small>
                        </div>
                      )}

                      {existingImageUrls.map((image, index) => (
                        <div
                          key={`${image}-${index}`}
                          style={{ textAlign: 'center' }}
                        >
                          <img
                            src={image}
                            alt={`صورة إضافية ${index + 1}`}
                            style={previewImageStyle}
                            onError={e => {
                              e.currentTarget.style.display = 'none'
                            }}
                          />

                          <button
                            type="button"
                            onClick={() => removeExistingImage(index)}
                            style={removeImageButtonStyle}
                          >
                            حذف الصورة
                          </button>
                        </div>
                      ))}

                      {imagePreviews.map((image, index) => (
                        <div
                          key={`${image}-${index}`}
                          style={{ textAlign: 'center' }}
                        >
                          <img
                            src={image}
                            alt={`صورة جديدة ${index + 1}`}
                            style={previewImageStyle}
                          />

                          <button
                            type="button"
                            onClick={() => removeNewImage(index)}
                            style={removeImageButtonStyle}
                          >
                            إزالة
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <textarea
                    style={{
                      ...inputStyle,
                      gridColumn: '1 / -1',
                      minHeight: '85px'
                    }}
                    placeholder="وصف المنتج"
                    value={productForm.description}
                    onChange={e =>
                      setProductForm(p => ({
                        ...p,
                        description: e.target.value
                      }))
                    }
                  />

                  <div style={{
                    display: 'flex',
                    gap: '8px',
                    gridColumn: '1 / -1',
                    flexWrap: 'wrap'
                  }}>
                    <button
                      type="submit"
                      disabled={productBusy}
                      style={buttonStyle}
                    >
                      {productBusy
                        ? 'جاري الحفظ والرفع...'
                        : editingProductId
                          ? 'حفظ التعديلات'
                          : 'إضافة المنتج'}
                    </button>

                    {editingProductId && (
                      <button
                        type="button"
                        style={{
                          ...buttonStyle,
                          background: '#444',
                          color: '#fff'
                        }}
                        onClick={resetProductForm}
                      >
                        إلغاء التعديل
                      </button>
                    )}
                  </div>
                </form>

                <h3 style={{
                  color: '#c9a44c',
                  marginTop: '28px'
                }}>
                  قائمة المنتجات
                </h3>

                {productBusy && (
                  <p>جاري تحميل المنتجات...</p>
                )}

                {!productBusy && adminProducts.length === 0 && (
                  <p>لا توجد منتجات.</p>
                )}

                <div style={{
                  display: 'grid',
                  gap: '12px'
                }}>
                  {adminProducts.map(product => (
                    <article
                      key={product.id}
                      style={adminOrderCardStyle}
                    >
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '10px',
                        flexWrap: 'wrap'
                      }}>
                        <strong>{product.name}</strong>

                        <strong style={{ color: '#c9a44c' }}>
                          {Number(product.price || 0).toLocaleString('fr-FR')} دج
                        </strong>
                      </div>

                      {/* صور المنتج في لوحة الإدارة */}
                      <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '8px',
                        marginTop: '10px'
                      }}>
                        {getProductImages(product).map((image, index) => (
                          <img
                            key={`${image}-${index}`}
                            src={image}
                            alt={`${product.name} ${index + 1}`}
                            loading="lazy"
                            onError={e => {
                              e.currentTarget.style.display = 'none'
                            }}
                            style={{
                              width: '75px',
                              height: '75px',
                              objectFit: 'cover',
                              borderRadius: '8px'
                            }}
                          />
                        ))}
                      </div>

                      <p>
                        القسم: {product.category || '—'}
                        {' | '}
                        المخزون: {product.stock ?? 0}
                      </p>

                      <p style={{
                        color: product.is_active
                          ? '#8bd49b'
                          : '#ff9999'
                      }}>
                        {product.is_active
                          ? 'ظاهر في المتجر'
                          : 'مخفي'}
                      </p>

                      <div style={{
                        display: 'flex',
                        gap: '8px',
                        flexWrap: 'wrap'
                      }}>
                        <button
                          type="button"
                          style={buttonStyle}
                          onClick={() => editProduct(product)}
                        >
                          تعديل
                        </button>

                        {product.is_active && (
                          <button
                            type="button"
                            style={{
                              ...buttonStyle,
                              background: '#a83232',
                              color: '#fff'
                            }}
                            onClick={() => deactivateProduct(product)}
                          >
                            إخفاء من المتجر
                          </button>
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

      {/* نموذج معلومات الزبون */}
      {showCheckout && (
        <div
          onClick={() => setShowCheckout(false)}
          style={centerOverlayStyle}
        >
          <form
            onSubmit={submitOrder}
            onClick={e => e.stopPropagation()}
            style={loginPanelStyle}
            dir="rtl"
          >
            <h2 style={{ color: '#c9a44c' }}>
              معلومات الزبون
            </h2>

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
              style={{
                ...inputStyle,
                minHeight: '90px'
              }}
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="الولاية، البلدية، الحي، الشارع..."
              required
            />

            <h3 style={{ color: '#c9a44c' }}>
              المبلغ الإجمالي التقريبي: {cartTotal.toLocaleString('fr-FR')} دج
            </h3>

            <button
              type="submit"
              disabled={orderBusy}
              style={{
                ...buttonStyle,
                width: '100%',
                marginTop: '12px'
              }}
            >
              {orderBusy
                ? 'جاري إرسال الطلب...'
                : 'تأكيد وإرسال الطلب'}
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

      {/* الفوتر والشعار */}
      <footer>
        <img
          src="/images/logo.png"
          alt="MONYSHOP"
          className="logo-image"
          onError={e => {
            e.currentTarget.style.display = 'none'
          }}
        />

        <p>كل الأناقة في مكان واحد</p>

        <small>© 2026 MONYSHOP - جميع الحقوق محفوظة</small>
      </footer>
    </div>
  )
}

// أنماط النوافذ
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

const adminOverlayStyle = {
  position: 'fixed',
  inset: 0,
  zIndex: 200000,
  background: 'rgba(0,0,0,0.94)',
  overflowY: 'auto',
  padding: '18px',
  boxSizing: 'border-box'
}

const adminPanelStyle = {
  width: 'min(900px, 100%)',
  margin: '0 auto',
  minHeight: '100%',
  background: '#151515',
  color: '#fff',
  padding: '22px',
  border: '1px solid #c9a44c',
  borderRadius: '12px',
  boxSizing: 'border-box'
}

const adminOrderCardStyle = {
  background: '#202020',
  border: '1px solid #444',
  borderRadius: '10px',
  padding: '16px',
  overflowWrap: 'anywhere'
}

const adminSelectStyle = {
  minWidth: '170px',
  padding: '10px',
  borderRadius: '7px',
  border: '1px solid #c9a44c',
  background: '#222',
  color: '#fff',
  fontSize: '15px'
}

const productFormGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
  gap: '8px',
  alignItems: 'start'
}

const previewImageStyle = {
  width: '100px',
  height: '100px',
  objectFit: 'cover',
  borderRadius: '8px',
  border: '2px solid #c9a44c'
}

const removeImageButtonStyle = {
  display: 'block',
  width: '100%',
  marginTop: '5px',
  padding: '5px',
  background: '#a83232',
  color: '#fff',
  border: 'none',
  borderRadius: '5px',
  cursor: 'pointer'
}

