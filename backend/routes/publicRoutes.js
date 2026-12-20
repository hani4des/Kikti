const express = require('express');
const router = express.Router();
const { db } = require('../config/db');

function parseProduct(row) {
  if (!row) return null;
  let sizes = [];
  let images = [];
  try { sizes = JSON.parse(row.sizes_json || '[]'); } catch { sizes = []; }
  try { images = JSON.parse(row.images_json || '[]'); } catch { images = []; }
  return {
    ...row,
    sizes,
    images: images.length ? images : [row.primary_image],
    is_featured: Boolean(row.is_featured),
    is_bestseller: Boolean(row.is_bestseller),
    is_available: Boolean(row.is_available)
  };
}

function getSettingsMap() {
  const rows = db.prepare('SELECT setting_key, setting_value FROM site_settings').all();
  const map = {};
  for (const r of rows) {
    map[r.setting_key] = r.setting_value;
  }
  return map;
}

// Bootstrap endpoint for storefront pages
router.get('/bootstrap', (req, res) => {
  try {
    const settings = getSettingsMap();
    const navItems = db.prepare('SELECT id, label_ar, url, sort_order FROM nav_items WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC').all();
    const categories = db.prepare('SELECT id, name_ar, name_en, slug, description, image_url FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all();
    const banners = db.prepare('SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all();
    const tickerItems = db.prepare('SELECT * FROM ticker_items WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all();
    const rawSections = db.prepare('SELECT page_key, section_key, title_ar, subtitle_ar, content_json, is_visible FROM sections WHERE is_visible = 1 ORDER BY sort_order ASC').all();
    const sections = {};
    for (const s of rawSections) {
      if (!sections[s.page_key]) sections[s.page_key] = {};
      let content = {};
      try { content = JSON.parse(s.content_json || '{}'); } catch { content = {}; }
      sections[s.page_key][s.section_key] = {
        title_ar: s.title_ar,
        subtitle_ar: s.subtitle_ar,
        content
      };
    }

    res.json({
      success: true,
      data: {
        settings,
        navItems,
        categories,
        banners,
        tickerItems,
        sections,
        paymentGatewayEnabled: process.env.PAYMENT_GATEWAY_ENABLED === 'true'
      }
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ success: false, message: 'حدث خطأ أثناء تحميل بيانات المتجر.' });
  }
});

// List products with filtering, search, sorting
router.get('/products', (req, res) => {
  try {
    const { category, search, sort, featured, bestseller } = req.query;
    let sql = `
      SELECT p.*, c.name_ar AS category_name, c.slug AS category_slug
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE c.is_active = 1
    `;
    const params = [];

    if (category && category !== 'all') {
      sql += ' AND c.slug = ?';
      params.push(String(category).trim());
    }
    if (featured === '1' || featured === 'true') {
      sql += ' AND p.is_featured = 1';
    }
    if (bestseller === '1' || bestseller === 'true') {
      sql += ' AND p.is_bestseller = 1';
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      sql += ' AND (p.name_ar LIKE ? OR p.short_description LIKE ? OR p.description LIKE ?)';
      params.push(q, q, q);
    }

    switch (sort) {
      case 'price_asc':
        sql += ' ORDER BY p.price ASC, p.sort_order ASC';
        break;
      case 'price_desc':
        sql += ' ORDER BY p.price DESC, p.sort_order ASC';
        break;
      case 'bestseller':
        sql += ' ORDER BY p.is_bestseller DESC, p.sort_order ASC';
        break;
      case 'newest':
        sql += ' ORDER BY p.id DESC';
        break;
      default:
        sql += ' ORDER BY p.sort_order ASC, p.id DESC';
    }

    const rows = db.prepare(sql).all(...params);
    res.json({ success: true, data: rows.map(parseProduct) });
  } catch (err) {
    console.error('Products list error:', err);
    res.status(500).json({ success: false, message: 'تعذر تحميل المنتجات.' });
  }
});

// Single product by slug or id
router.get('/products/:identifier', (req, res) => {
  try {
    const { identifier } = req.params;
    const isId = /^\d+$/.test(identifier);
    const row = db.prepare(`
      SELECT p.*, c.name_ar AS category_name, c.slug AS category_slug
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE ${isId ? 'p.id = ?' : 'p.slug = ?'}
    `).get(isId ? Number(identifier) : identifier);

    if (!row) {
      return res.status(404).json({ success: false, message: 'المنتج غير موجود.' });
    }

    const relatedRows = db.prepare(`
      SELECT p.*, c.name_ar AS category_name, c.slug AS category_slug
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.id != ? AND p.is_available = 1
      ORDER BY (p.category_id = ?) DESC, p.is_bestseller DESC
      LIMIT 4
    `).all(row.id, row.category_id);

    res.json({
      success: true,
      data: {
        product: parseProduct(row),
        related: relatedRows.map(parseProduct)
      }
    });
  } catch (err) {
    console.error('Product detail error:', err);
    res.status(500).json({ success: false, message: 'تعذر تحميل تفاصيل المنتج.' });
  }
});

// Active offers
router.get('/offers', (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM offers WHERE is_active = 1 ORDER BY is_featured DESC, id DESC').all();
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'تعذر تحميل العروض.' });
  }
});

// Testimonials
router.get('/testimonials', (req, res) => {
  try {
    const rows = db.prepare('SELECT id, customer_name, rating, comment_ar, product_name, created_at FROM testimonials WHERE is_active = 1 ORDER BY id DESC').all();
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'تعذر تحميل آراء العملاء.' });
  }
});

router.post('/testimonials', (req, res) => {
  try {
    const name = String(req.body.customer_name || '').trim();
    const email = String(req.body.customer_email || '').trim().toLowerCase();
    const comment = String(req.body.comment_ar || '').trim();
    const productName = String(req.body.product_name || '').trim();
    const rating = Math.min(5, Math.max(1, parseInt(req.body.rating, 10) || 5));

    if (name.length < 2) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال الاسم الكامل.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال بريد إلكتروني صحيح.' });
    }
    if (comment.length < 5 || comment.length > 500) {
      return res.status(400).json({ success: false, message: 'يرجى كتابة رأيك (من 5 إلى 500 حرف).' });
    }

    const r = db.prepare(`
      INSERT INTO testimonials (customer_name, customer_email, rating, comment_ar, product_name, is_active)
      VALUES (?, ?, ?, ?, ?, 1)
    `).run(name, email, rating, comment, productName);

    res.status(201).json({
      success: true,
      data: {
        id: r.lastInsertRowid,
        customer_name: name,
        rating,
        comment_ar: comment,
        product_name: productName
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'تعذر حفظ رأيك حالياً، يرجى المحاولة لاحقاً.' });
  }
});

// FAQs
router.get('/faqs', (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM faqs WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all();
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'تعذر تحميل الأسئلة الشائعة.' });
  }
});

// Validate coupon
router.post('/coupons/validate', (req, res) => {
  try {
    const code = String(req.body.code || '').trim().toUpperCase();
    const subtotal = Number(req.body.subtotal || 0);
    if (!code) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال كود الخصم.' });
    }

    const coupon = db.prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1').get(code);
    if (!coupon) {
      return res.status(404).json({ success: false, message: 'كود الخصم غير صحيح أو غير مفعل.' });
    }
    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
      return res.status(400).json({ success: false, message: 'انتهت صلاحية كود الخصم.' });
    }
    if (coupon.used_count >= coupon.max_uses) {
      return res.status(400).json({ success: false, message: 'تم استنفاد الحد الأقصى لاستخدام هذا الكود.' });
    }
    if (subtotal < coupon.min_order_amount) {
      return res.status(400).json({
        success: false,
        message: `الحد الأدنى للطلب لاستخدام هذا الكود هو ${coupon.min_order_amount} ر.س.`
      });
    }

    let discountAmount = 0;
    if (coupon.discount_type === 'percentage') {
      discountAmount = Math.round((subtotal * coupon.discount_value) / 100 * 100) / 100;
    } else {
      discountAmount = Math.min(subtotal, coupon.discount_value);
    }

    res.json({
      success: true,
      data: {
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        discount_amount: discountAmount
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'تعذر التحقق من كود الخصم.' });
  }
});

// Create order
router.post('/orders', (req, res) => {
  try {
    const {
      customer_name,
      customer_phone,
      customer_email,
      delivery_city,
      delivery_address,
      delivery_type,
      delivery_notes,
      payment_method,
      coupon_code,
      items
    } = req.body;

    if (!customer_name || String(customer_name).trim().length < 2) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال الاسم الكامل.' });
    }
    const cleanPhone = String(customer_phone || '').replace(/\s+/g, '');
    if (!/^05\d{8}$|^\+?9665\d{8}$/.test(cleanPhone)) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال رقم جوال سعودي صحيح (مثال: 0566449774).' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'سلة التسوق فارغة.' });
    }

    const delType = delivery_type === 'pickup' ? 'pickup' : 'delivery';
    if (delType === 'delivery' && (!delivery_address || String(delivery_address).trim().length < 4)) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال عنوان التوصيل بالتفصيل.' });
    }

    const payMethod = ['whatsapp', 'cod', 'online_gateway'].includes(payment_method) ? payment_method : 'whatsapp';
    if (payMethod === 'online_gateway' && process.env.PAYMENT_GATEWAY_ENABLED !== 'true') {
      return res.status(400).json({
        success: false,
        message: 'الدفع الإلكتروني قيد التفعيل حالياً. يرجى اختيار الدفع عند الاستلام أو الطلب عبر الواتساب.'
      });
    }

    // Recalculate prices from database
    let subtotal = 0;
    const verifiedItems = [];

    for (const item of items) {
      const qty = Math.max(1, Math.min(50, parseInt(item.quantity, 10) || 1));
      const prod = db.prepare('SELECT * FROM products WHERE id = ? AND is_available = 1').get(Number(item.product_id));
      if (!prod) {
        return res.status(400).json({ success: false, message: 'أحد المنتجات في السلة غير متوفر حالياً.' });
      }
      let unitPrice = Number(prod.price);
      let sizeLabel = item.size || 'الحجم القياسي';
      try {
        const sizes = JSON.parse(prod.sizes_json || '[]');
        if (sizes.length > 0 && item.size) {
          const matched = sizes.find(s => s.label === item.size);
          if (matched) {
            unitPrice = Number(matched.price);
            sizeLabel = matched.label;
          }
        }
      } catch { /* fallback to base price */ }

      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;
      verifiedItems.push({
        product_id: prod.id,
        name_ar: prod.name_ar,
        size: sizeLabel,
        quantity: qty,
        price: unitPrice,
        line_total: lineTotal,
        image: prod.primary_image
      });
    }

    // Apply coupon if provided
    let discountAmount = 0;
    let appliedCoupon = null;
    if (coupon_code && String(coupon_code).trim()) {
      const code = String(coupon_code).trim().toUpperCase();
      const coupon = db.prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1').get(code);
      if (coupon && (!coupon.expires_at || new Date(coupon.expires_at) >= new Date()) && coupon.used_count < coupon.max_uses && subtotal >= coupon.min_order_amount) {
        if (coupon.discount_type === 'percentage') {
          discountAmount = Math.round((subtotal * coupon.discount_value) / 100 * 100) / 100;
        } else {
          discountAmount = Math.min(subtotal, coupon.discount_value);
        }
        appliedCoupon = coupon.code;
        db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').run(coupon.id);
      }
    }

    const settings = getSettingsMap();
    const baseDeliveryFee = Number(settings.delivery_fee || 15);
    const freeThreshold = Number(settings.free_delivery_threshold || 120);
    const deliveryFee = delType === 'pickup' ? 0 : (subtotal - discountAmount >= freeThreshold ? 0 : baseDeliveryFee);
    const totalAmount = Math.max(0, Math.round((subtotal - discountAmount + deliveryFee) * 100) / 100);

    const orderNumber = `KIK-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    db.prepare(`
      INSERT INTO orders (
        order_number, customer_name, customer_phone, customer_email,
        delivery_city, delivery_address, delivery_type, delivery_notes,
        payment_method, payment_status, subtotal, discount_amount, coupon_code,
        delivery_fee, total_amount, status, items_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, 'pending', ?)
    `).run(
      orderNumber,
      String(customer_name).trim(),
      cleanPhone,
      String(customer_email || '').trim(),
      String(delivery_city || 'الرياض').trim(),
      delType === 'pickup' ? 'استلام من الفرع' : String(delivery_address).trim(),
      delType,
      String(delivery_notes || '').trim(),
      payMethod,
      subtotal,
      discountAmount,
      appliedCoupon,
      deliveryFee,
      totalAmount,
      JSON.stringify(verifiedItems)
    );

    const whatsappNumber = settings.whatsapp || '966566449774';
    const itemsText = verifiedItems.map(i => `• ${i.name_ar} (${i.size}) × ${i.quantity} = ${i.line_total} ر.س`).join('\n');
    const waText = [
      `مرحباً كيكتي 🍰، أود تأكيد طلبي رقم: *${orderNumber}*`,
      `الاسم: ${String(customer_name).trim()}`,
      `الجوال: ${cleanPhone}`,
      `الاستلام: ${delType === 'pickup' ? 'استلام من الفرع' : `${String(delivery_city || 'الرياض').trim()} - ${String(delivery_address).trim()}`}`,
      ``,
      `*المنتجات:*`,
      itemsText,
      ``,
      `المجموع الفرعي: ${subtotal} ر.س`,
      discountAmount > 0 ? `الخصم (${appliedCoupon}): -${discountAmount} ر.س` : null,
      `التوصيل: ${deliveryFee === 0 ? 'مجاني' : `${deliveryFee} ر.س`}`,
      `*الإجمالي النهائي: ${totalAmount} ر.س*`
    ].filter(Boolean).join('\n');

    const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(waText)}`;

    res.status(201).json({
      success: true,
      data: {
        order_number: orderNumber,
        subtotal,
        discount_amount: discountAmount,
        coupon_code: appliedCoupon,
        delivery_fee: deliveryFee,
        total_amount: totalAmount,
        items: verifiedItems,
        whatsapp_url: whatsappUrl
      }
    });
  } catch (err) {
    console.error('Order creation error:', err);
    res.status(500).json({ success: false, message: 'حدث خطأ أثناء إرسال الطلب، يرجى المحاولة مرة أخرى.' });
  }
});

// Track order status
router.get('/orders/track/:orderNumber', (req, res) => {
  try {
    const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
    const order = db.prepare(`
      SELECT order_number, customer_name, delivery_type, delivery_city,
             subtotal, discount_amount, delivery_fee, total_amount, status, items_json, created_at
      FROM orders WHERE UPPER(order_number) = ?
    `).get(orderNumber);

    if (!order) {
      return res.status(404).json({ success: false, message: 'لم يتم العثور على طلب بهذا الرقم.' });
    }
    let items = [];
    try { items = JSON.parse(order.items_json || '[]'); } catch { items = []; }
    res.json({ success: true, data: { ...order, items } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'تعذر تتبع الطلب.' });
  }
});

// Newsletter subscription
router.post('/newsletter', (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال بريد إلكتروني صحيح.' });
    }
    db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)').run(email);
    res.json({ success: true, message: 'شكراً لاشتراكك في نشرة كيكتي! ستصلك أحدث العروض والنكهات.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'تعذر الاشتراك حالياً.' });
  }
});

// Contact form submission
router.post('/contact', (req, res) => {
  try {
    const { name, phone, email, subject, message } = req.body;
    if (!name || !phone || !message) {
      return res.status(400).json({ success: false, message: 'يرجى تعبئة الاسم ورقم الجوال والرسالة.' });
    }
    db.prepare(`
      INSERT INTO contact_messages (name, phone, email, subject, message)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      String(name).trim(),
      String(phone).trim(),
      String(email || '').trim(),
      String(subject || 'استفسار عام').trim(),
      String(message).trim()
    );
    res.status(201).json({ success: true, message: 'تم استلام رسالتك بنجاح! سيتواصل معك فريق كيكتي قريباً.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'تعذر إرسال الرسالة.' });
  }
});

module.exports = router;
