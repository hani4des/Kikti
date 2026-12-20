const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { db } = require('../config/db');
const { signAdminToken, requireAdmin, requireRole, logActivity } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: 'تم تجاوز عدد محاولات تسجيل الدخول، يرجى الانتظار قليلاً.' }
});

function slugify(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\u0600-\u06FFa-z0-9-]/g, '')
    || `item-${Date.now()}`;
}

// ==================== AUTH ====================
router.post('/login', loginLimiter, (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
    }

    const admin = db.prepare('SELECT * FROM admins WHERE (username = ? OR email = ?) AND is_active = 1').get(
      String(username).trim(),
      String(username).trim()
    );

    if (!admin || !bcrypt.compareSync(String(password), admin.password_hash)) {
      return res.status(401).json({ success: false, message: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
    }

    db.prepare("UPDATE admins SET last_login = datetime('now') WHERE id = ?").run(admin.id);
    const token = signAdminToken(admin);

    res.cookie('kikati_admin_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    });

    logActivity(admin, 'تسجيل دخول', 'admin', admin.id, 'تم تسجيل الدخول إلى لوحة التحكم');

    res.json({
      success: true,
      data: {
        token,
        admin: {
          id: admin.id,
          username: admin.username,
          email: admin.email,
          full_name: admin.full_name,
          role: admin.role
        }
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'حدث خطأ أثناء تسجيل الدخول.' });
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie('kikati_admin_token');
  res.json({ success: true, message: 'تم تسجيل الخروج بنجاح.' });
});

// All routes below require admin authentication
router.use(requireAdmin);

router.get('/me', (req, res) => {
  res.json({ success: true, data: req.admin });
});

router.post('/change-password', (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password || String(new_password).length < 6) {
      return res.status(400).json({ success: false, message: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' });
    }
    const admin = db.prepare('SELECT * FROM admins WHERE id = ?').get(req.admin.id);
    if (!bcrypt.compareSync(String(current_password), admin.password_hash)) {
      return res.status(400).json({ success: false, message: 'كلمة المرور الحالية غير صحيحة.' });
    }
    const hash = bcrypt.hashSync(String(new_password), 10);
    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hash, req.admin.id);
    logActivity(req.admin, 'تغيير كلمة المرور', 'admin', req.admin.id);
    res.json({ success: true, message: 'تم تحديث كلمة المرور بنجاح.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'تعذر تحديث كلمة المرور.' });
  }
});

// ==================== DASHBOARD OVERVIEW ====================
router.get('/dashboard', (req, res) => {
  try {
    const totalOrders = db.prepare('SELECT COUNT(*) as cnt FROM orders').get().cnt;
    const pendingOrders = db.prepare("SELECT COUNT(*) as cnt FROM orders WHERE status = 'pending'").get().cnt;
    const totalProducts = db.prepare('SELECT COUNT(*) as cnt FROM products').get().cnt;
    const totalRevenueRow = db.prepare("SELECT COALESCE(SUM(total_amount), 0) as rev FROM orders WHERE status != 'cancelled'").get();
    const unreadMessages = db.prepare('SELECT COUNT(*) as cnt FROM contact_messages WHERE is_read = 0').get().cnt;
    const subscribersCount = db.prepare('SELECT COUNT(*) as cnt FROM newsletter_subscribers').get().cnt;

    const recentOrders = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 8').all().map(o => ({
      ...o,
      items: (() => { try { return JSON.parse(o.items_json || '[]'); } catch { return []; } })()
    }));

    const ordersByStatus = db.prepare('SELECT status, COUNT(*) as count FROM orders GROUP BY status').all();
    const dailyRevenue = db.prepare(`
      SELECT substr(created_at, 1, 10) as day, COUNT(*) as orders_count, COALESCE(SUM(total_amount), 0) as revenue
      FROM orders
      WHERE status != 'cancelled'
      GROUP BY substr(created_at, 1, 10)
      ORDER BY day DESC
      LIMIT 7
    `).all().reverse();

    res.json({
      success: true,
      data: {
        stats: {
          totalOrders,
          pendingOrders,
          totalProducts,
          totalRevenue: Math.round(totalRevenueRow.rev * 100) / 100,
          unreadMessages,
          subscribersCount
        },
        recentOrders,
        ordersByStatus,
        dailyRevenue
      }
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ success: false, message: 'تعذر تحميل إحصائيات لوحة التحكم.' });
  }
});

// ==================== IMAGE UPLOAD ====================
router.post('/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'لم يتم اختيار ملف صورة صالح.' });
  }
  const url = `/assets/uploads/${req.file.filename}`;
  logActivity(req.admin, 'رفع صورة', 'media', req.file.filename, url);
  res.json({ success: true, data: { url, filename: req.file.filename } });
});

// ==================== PRODUCTS CRUD ====================
router.get('/products', (req, res) => {
  const rows = db.prepare(`
    SELECT p.*, c.name_ar AS category_name
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    ORDER BY p.sort_order ASC, p.id DESC
  `).all();
  res.json({
    success: true,
    data: rows.map(r => ({
      ...r,
      sizes: (() => { try { return JSON.parse(r.sizes_json || '[]'); } catch { return []; } })(),
      images: (() => { try { return JSON.parse(r.images_json || '[]'); } catch { return []; } })()
    }))
  });
});

router.post('/products', (req, res) => {
  try {
    const {
      category_id, name_ar, name_en, slug, short_description, description,
      price, compare_price, sizes, images, primary_image, badge,
      is_featured, is_bestseller, is_available, stock_quantity, ingredients, sort_order
    } = req.body;

    if (!name_ar || !category_id || price === undefined) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال اسم المنتج والتصنيف والسعر.' });
    }

    const finalSlug = slug ? slugify(slug) : `${slugify(name_en || name_ar)}-${Date.now()}`;
    const imgList = Array.isArray(images) && images.length ? images : [primary_image || '/assets/images/millet-dates-classic.png'];
    const mainImg = primary_image || imgList[0];

    const result = db.prepare(`
      INSERT INTO products (
        category_id, name_ar, name_en, slug, short_description, description,
        price, compare_price, sizes_json, images_json, primary_image, badge,
        is_featured, is_bestseller, is_available, stock_quantity, ingredients, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      Number(category_id),
      String(name_ar).trim(),
      String(name_en || '').trim(),
      finalSlug,
      String(short_description || '').trim(),
      String(description || '').trim(),
      Number(price),
      compare_price ? Number(compare_price) : null,
      JSON.stringify(Array.isArray(sizes) ? sizes : []),
      JSON.stringify(imgList),
      mainImg,
      badge ? String(badge).trim() : null,
      is_featured ? 1 : 0,
      is_bestseller ? 1 : 0,
      is_available !== false && is_available !== 0 ? 1 : 0,
      Number(stock_quantity ?? 50),
      String(ingredients || '').trim(),
      Number(sort_order || 0)
    );

    logActivity(req.admin, 'إضافة منتج', 'product', result.lastInsertRowid, name_ar);
    res.status(201).json({ success: true, data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ success: false, message: 'تعذر إضافة المنتج.' });
  }
});

router.put('/products/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ success: false, message: 'المنتج غير موجود.' });

    const {
      category_id, name_ar, name_en, short_description, description,
      price, compare_price, sizes, images, primary_image, badge,
      is_featured, is_bestseller, is_available, stock_quantity, ingredients, sort_order
    } = req.body;

    const imgList = Array.isArray(images) && images.length ? images : JSON.parse(existing.images_json || '[]');
    const mainImg = primary_image || imgList[0] || existing.primary_image;

    db.prepare(`
      UPDATE products SET
        category_id = ?, name_ar = ?, name_en = ?, short_description = ?, description = ?,
        price = ?, compare_price = ?, sizes_json = ?, images_json = ?, primary_image = ?,
        badge = ?, is_featured = ?, is_bestseller = ?, is_available = ?,
        stock_quantity = ?, ingredients = ?, sort_order = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      Number(category_id ?? existing.category_id),
      String(name_ar ?? existing.name_ar).trim(),
      String(name_en ?? existing.name_en ?? '').trim(),
      String(short_description ?? existing.short_description).trim(),
      String(description ?? existing.description ?? '').trim(),
      Number(price ?? existing.price),
      compare_price !== undefined ? (compare_price ? Number(compare_price) : null) : existing.compare_price,
      sizes !== undefined ? JSON.stringify(sizes) : existing.sizes_json,
      JSON.stringify(imgList),
      mainImg,
      badge !== undefined ? (badge ? String(badge).trim() : null) : existing.badge,
      is_featured !== undefined ? (is_featured ? 1 : 0) : existing.is_featured,
      is_bestseller !== undefined ? (is_bestseller ? 1 : 0) : existing.is_bestseller,
      is_available !== undefined ? (is_available ? 1 : 0) : existing.is_available,
      Number(stock_quantity ?? existing.stock_quantity),
      String(ingredients ?? existing.ingredients ?? '').trim(),
      Number(sort_order ?? existing.sort_order),
      id
    );

    logActivity(req.admin, 'تعديل منتج', 'product', id, name_ar || existing.name_ar);
    res.json({ success: true, message: 'تم تحديث المنتج بنجاح.' });
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ success: false, message: 'تعذر تحديث المنتج.' });
  }
});

router.delete('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT name_ar FROM products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ success: false, message: 'المنتج غير موجود.' });
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  logActivity(req.admin, 'حذف منتج', 'product', id, existing.name_ar);
  res.json({ success: true, message: 'تم حذف المنتج بنجاح.' });
});

// ==================== CATEGORIES CRUD ====================
router.get('/categories', (req, res) => {
  const rows = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
    FROM categories c ORDER BY c.sort_order ASC, c.id ASC
  `).all();
  res.json({ success: true, data: rows });
});

router.post('/categories', (req, res) => {
  try {
    const { name_ar, name_en, slug, description, image_url, sort_order, is_active } = req.body;
    if (!name_ar) return res.status(400).json({ success: false, message: 'يرجى إدخال اسم التصنيف.' });
    const finalSlug = slug ? slugify(slug) : `${slugify(name_en || name_ar)}-${Date.now()}`;
    const result = db.prepare(`
      INSERT INTO categories (name_ar, name_en, slug, description, image_url, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(name_ar.trim(), name_en || '', finalSlug, description || '', image_url || '/assets/images/millet-dates-classic.png', Number(sort_order || 0), is_active !== false ? 1 : 0);
    logActivity(req.admin, 'إضافة تصنيف', 'category', result.lastInsertRowid, name_ar);
    res.status(201).json({ success: true, data: { id: result.lastInsertRowid } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'تعذر إضافة التصنيف.' });
  }
});

router.put('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  const { name_ar, name_en, description, image_url, sort_order, is_active } = req.body;
  db.prepare(`
    UPDATE categories SET name_ar = ?, name_en = ?, description = ?, image_url = ?, sort_order = ?, is_active = ?
    WHERE id = ?
  `).run(name_ar, name_en || '', description || '', image_url || '', Number(sort_order || 0), is_active ? 1 : 0, id);
  logActivity(req.admin, 'تعديل تصنيف', 'category', id, name_ar);
  res.json({ success: true, message: 'تم تحديث التصنيف بنجاح.' });
});

router.delete('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  logActivity(req.admin, 'حذف تصنيف', 'category', id);
  res.json({ success: true, message: 'تم حذف التصنيف.' });
});

// ==================== ORDERS MANAGEMENT ====================
router.get('/orders', (req, res) => {
  const { status, search } = req.query;
  let sql = 'SELECT * FROM orders WHERE 1=1';
  const params = [];
  if (status && status !== 'all') {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    sql += ' AND (order_number LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?)';
    params.push(q, q, q);
  }
  sql += ' ORDER BY id DESC';
  const rows = db.prepare(sql).all(...params).map(o => ({
    ...o,
    items: (() => { try { return JSON.parse(o.items_json || '[]'); } catch { return []; } })()
  }));
  res.json({ success: true, data: rows });
});

router.put('/orders/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body;
  const allowed = ['pending', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ success: false, message: 'حالة الطلب غير صالحة.' });
  }
  db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
  logActivity(req.admin, 'تحديث حالة طلب', 'order', id, status);
  res.json({ success: true, message: 'تم تحديث حالة الطلب بنجاح.' });
});

// ==================== OFFERS & COUPONS ====================
router.get('/offers', (req, res) => {
  res.json({ success: true, data: db.prepare('SELECT * FROM offers ORDER BY id DESC').all() });
});

router.post('/offers', (req, res) => {
  const { title_ar, subtitle_ar, description_ar, discount_type, discount_value, banner_image, start_date, end_date, badge_text, cta_text, cta_link, is_active, is_featured } = req.body;
  if (!title_ar) return res.status(400).json({ success: false, message: 'يرجى إدخال عنوان العرض.' });
  const r = db.prepare(`
    INSERT INTO offers (title_ar, subtitle_ar, description_ar, discount_type, discount_value, banner_image, start_date, end_date, badge_text, cta_text, cta_link, is_active, is_featured)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(title_ar, subtitle_ar || '', description_ar || '', discount_type || 'percentage', Number(discount_value || 0), banner_image || '/assets/images/millet-dates-classic.png', start_date || null, end_date || null, badge_text || '', cta_text || 'اطلب الآن', cta_link || '/products.html', is_active !== false ? 1 : 0, is_featured ? 1 : 0);
  logActivity(req.admin, 'إضافة عرض', 'offer', r.lastInsertRowid, title_ar);
  res.status(201).json({ success: true, data: { id: r.lastInsertRowid } });
});

router.put('/offers/:id', (req, res) => {
  const id = Number(req.params.id);
  const { title_ar, subtitle_ar, description_ar, discount_type, discount_value, banner_image, start_date, end_date, badge_text, cta_text, cta_link, is_active, is_featured } = req.body;
  db.prepare(`
    UPDATE offers SET title_ar=?, subtitle_ar=?, description_ar=?, discount_type=?, discount_value=?, banner_image=?, start_date=?, end_date=?, badge_text=?, cta_text=?, cta_link=?, is_active=?, is_featured=?
    WHERE id=?
  `).run(title_ar, subtitle_ar || '', description_ar || '', discount_type || 'percentage', Number(discount_value || 0), banner_image || '', start_date || null, end_date || null, badge_text || '', cta_text || 'اطلب الآن', cta_link || '/products.html', is_active ? 1 : 0, is_featured ? 1 : 0, id);
  logActivity(req.admin, 'تعديل عرض', 'offer', id, title_ar);
  res.json({ success: true, message: 'تم تحديث العرض بنجاح.' });
});

router.delete('/offers/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM offers WHERE id = ?').run(id);
  logActivity(req.admin, 'حذف عرض', 'offer', id);
  res.json({ success: true, message: 'تم حذف العرض.' });
});

router.get('/coupons', (req, res) => {
  res.json({ success: true, data: db.prepare('SELECT * FROM coupons ORDER BY id DESC').all() });
});

router.post('/coupons', (req, res) => {
  try {
    const { code, discount_type, discount_value, min_order_amount, max_uses, expires_at, is_active } = req.body;
    if (!code || !discount_value) return res.status(400).json({ success: false, message: 'يرجى إدخال الكود وقيمة الخصم.' });
    const r = db.prepare(`
      INSERT INTO coupons (code, discount_type, discount_value, min_order_amount, max_uses, expires_at, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(String(code).trim().toUpperCase(), discount_type || 'percentage', Number(discount_value), Number(min_order_amount || 0), Number(max_uses || 100), expires_at || null, is_active !== false ? 1 : 0);
    logActivity(req.admin, 'إضافة كوبون', 'coupon', r.lastInsertRowid, code);
    res.status(201).json({ success: true, data: { id: r.lastInsertRowid } });
  } catch (err) {
    res.status(400).json({ success: false, message: 'كود الخصم مستخدم مسبقاً.' });
  }
});

router.delete('/coupons/:id', (req, res) => {
  db.prepare('DELETE FROM coupons WHERE id = ?').run(Number(req.params.id));
  logActivity(req.admin, 'حذف كوبون', 'coupon', req.params.id);
  res.json({ success: true, message: 'تم حذف الكوبون.' });
});

// ==================== BANNERS & SLIDERS ====================
router.get('/banners', (req, res) => {
  res.json({ success: true, data: db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id DESC').all() });
});

router.post('/banners', (req, res) => {
  const { title_ar, subtitle_ar, description_ar, image_url, cta_text, cta_link, badge_text, placement, sort_order, is_active } = req.body;
  if (!title_ar || !image_url) return res.status(400).json({ success: false, message: 'يرجى إدخال العنوان والصورة.' });
  const r = db.prepare(`
    INSERT INTO banners (title_ar, subtitle_ar, description_ar, image_url, cta_text, cta_link, badge_text, placement, sort_order, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(title_ar, subtitle_ar || '', description_ar || '', image_url, cta_text || 'اطلب الآن', cta_link || '/products.html', badge_text || '', placement || 'hero', Number(sort_order || 0), is_active !== false ? 1 : 0);
  logActivity(req.admin, 'إضافة بنر', 'banner', r.lastInsertRowid, title_ar);
  res.status(201).json({ success: true, data: { id: r.lastInsertRowid } });
});

router.put('/banners/:id', (req, res) => {
  const id = Number(req.params.id);
  const { title_ar, subtitle_ar, description_ar, image_url, cta_text, cta_link, badge_text, placement, sort_order, is_active } = req.body;
  db.prepare(`
    UPDATE banners SET title_ar=?, subtitle_ar=?, description_ar=?, image_url=?, cta_text=?, cta_link=?, badge_text=?, placement=?, sort_order=?, is_active=?
    WHERE id=?
  `).run(title_ar, subtitle_ar || '', description_ar || '', image_url, cta_text || 'اطلب الآن', cta_link || '/products.html', badge_text || '', placement || 'hero', Number(sort_order || 0), is_active ? 1 : 0, id);
  logActivity(req.admin, 'تعديل بنر', 'banner', id, title_ar);
  res.json({ success: true, message: 'تم تحديث البنر بنجاح.' });
});

router.delete('/banners/:id', (req, res) => {
  db.prepare('DELETE FROM banners WHERE id = ?').run(Number(req.params.id));
  logActivity(req.admin, 'حذف بنر', 'banner', req.params.id);
  res.json({ success: true, message: 'تم حذف البنر.' });
});

// ==================== NEWS / PROMO TICKER ====================
router.get('/ticker', (req, res) => {
  res.json({ success: true, data: db.prepare('SELECT * FROM ticker_items ORDER BY sort_order ASC, id DESC').all() });
});

router.post('/ticker', (req, res) => {
  const { text_ar, link_url, badge_text, sort_order, is_active } = req.body;
  if (!text_ar) return res.status(400).json({ success: false, message: 'يرجى إدخال نص الإعلان.' });
  const r = db.prepare('INSERT INTO ticker_items (text_ar, link_url, badge_text, sort_order, is_active) VALUES (?, ?, ?, ?, ?)').run(
    text_ar.trim(), (link_url || '/offers.html').trim(), (badge_text || 'إعلان').trim(), Number(sort_order || 0), is_active !== false ? 1 : 0
  );
  logActivity(req.admin, 'إضافة خبر للشريط المتحرك', 'ticker', r.lastInsertRowid, text_ar);
  res.status(201).json({ success: true, data: { id: r.lastInsertRowid } });
});

router.put('/ticker/:id', (req, res) => {
  const id = Number(req.params.id);
  const { text_ar, link_url, badge_text, sort_order, is_active } = req.body;
  db.prepare('UPDATE ticker_items SET text_ar=?, link_url=?, badge_text=?, sort_order=?, is_active=? WHERE id=?').run(
    text_ar, link_url || '/offers.html', badge_text || '', Number(sort_order || 0), is_active ? 1 : 0, id
  );
  logActivity(req.admin, 'تعديل الشريط المتحرك', 'ticker', id, text_ar);
  res.json({ success: true, message: 'تم تحديث الشريط المتحرك.' });
});

router.delete('/ticker/:id', (req, res) => {
  db.prepare('DELETE FROM ticker_items WHERE id = ?').run(Number(req.params.id));
  logActivity(req.admin, 'حذف عنصر من الشريط المتحرك', 'ticker', req.params.id);
  res.json({ success: true, message: 'تم الحذف.' });
});

// ==================== CONTENT SECTIONS & NAV ====================
router.get('/sections', (req, res) => {
  res.json({ success: true, data: db.prepare('SELECT * FROM sections ORDER BY page_key, sort_order').all() });
});

router.put('/sections/:id', (req, res) => {
  const id = Number(req.params.id);
  const { title_ar, subtitle_ar, content_json, is_visible, sort_order } = req.body;
  const contentStr = typeof content_json === 'string' ? content_json : JSON.stringify(content_json || {});
  db.prepare(`
    UPDATE sections SET title_ar=?, subtitle_ar=?, content_json=?, is_visible=?, sort_order=?, updated_at=datetime('now')
    WHERE id=?
  `).run(title_ar, subtitle_ar || '', contentStr, is_visible ? 1 : 0, Number(sort_order || 0), id);
  logActivity(req.admin, 'تعديل قسم محتوى', 'section', id, title_ar);
  res.json({ success: true, message: 'تم تحديث القسم بنجاح.' });
});

router.get('/nav', (req, res) => {
  res.json({ success: true, data: db.prepare('SELECT * FROM nav_items ORDER BY sort_order ASC').all() });
});

router.put('/nav/:id', (req, res) => {
  const id = Number(req.params.id);
  const { label_ar, url, sort_order, is_visible } = req.body;
  db.prepare('UPDATE nav_items SET label_ar=?, url=?, sort_order=?, is_visible=? WHERE id=?').run(
    label_ar, url, Number(sort_order || 0), is_visible ? 1 : 0, id
  );
  logActivity(req.admin, 'تعديل قائمة التنقل', 'nav', id, label_ar);
  res.json({ success: true, message: 'تم تحديث عنصر القائمة.' });
});

// ==================== MESSAGES, TESTIMONIALS, FAQS ====================
router.get('/testimonials', (req, res) => {
  res.json({ success: true, data: db.prepare('SELECT * FROM testimonials ORDER BY id DESC').all() });
});

router.post('/testimonials', (req, res) => {
  const { customer_name, rating, comment_ar, product_name, is_active } = req.body;
  if (!customer_name || !comment_ar) {
    return res.status(400).json({ success: false, message: 'يرجى إدخال اسم العميل والتعليق.' });
  }
  const r = db.prepare(`
    INSERT INTO testimonials (customer_name, rating, comment_ar, product_name, is_active)
    VALUES (?, ?, ?, ?, ?)
  `).run(customer_name.trim(), Number(rating || 5), comment_ar.trim(), (product_name || '').trim(), is_active !== false ? 1 : 0);
  logActivity(req.admin, 'إضافة تجربة عميل', 'testimonial', r.lastInsertRowid, customer_name);
  res.status(201).json({ success: true, data: { id: r.lastInsertRowid } });
});

router.put('/testimonials/:id', (req, res) => {
  const id = Number(req.params.id);
  const { customer_name, rating, comment_ar, product_name, is_active } = req.body;
  db.prepare(`
    UPDATE testimonials SET customer_name=?, rating=?, comment_ar=?, product_name=?, is_active=? WHERE id=?
  `).run(customer_name, Number(rating || 5), comment_ar, product_name || '', is_active ? 1 : 0, id);
  logActivity(req.admin, 'تعديل تجربة عميل', 'testimonial', id, customer_name);
  res.json({ success: true, message: 'تم تحديث تجربة العميل.' });
});

router.delete('/testimonials/:id', (req, res) => {
  db.prepare('DELETE FROM testimonials WHERE id = ?').run(Number(req.params.id));
  logActivity(req.admin, 'حذف تجربة عميل', 'testimonial', req.params.id);
  res.json({ success: true, message: 'تم حذف تجربة العميل.' });
});

router.get('/messages', (req, res) => {
  res.json({ success: true, data: db.prepare('SELECT * FROM contact_messages ORDER BY id DESC').all() });
});

router.put('/messages/:id/read', (req, res) => {
  db.prepare('UPDATE contact_messages SET is_read = 1 WHERE id = ?').run(Number(req.params.id));
  res.json({ success: true });
});

router.delete('/messages/:id', (req, res) => {
  db.prepare('DELETE FROM contact_messages WHERE id = ?').run(Number(req.params.id));
  res.json({ success: true });
});

// ==================== SETTINGS ====================
router.get('/settings', (req, res) => {
  const rows = db.prepare('SELECT * FROM site_settings').all();
  const map = {};
  for (const r of rows) map[r.setting_key] = r.setting_value;
  res.json({ success: true, data: map });
});

router.put('/settings', (req, res) => {
  const updates = req.body || {};
  const upsert = db.prepare(`
    INSERT INTO site_settings (setting_key, setting_value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = datetime('now')
  `);
  for (const [k, v] of Object.entries(updates)) {
    upsert.run(String(k), String(v ?? ''));
  }
  logActivity(req.admin, 'تحديث إعدادات الموقع', 'settings', 'bulk');
  res.json({ success: true, message: 'تم حفظ الإعدادات بنجاح.' });
});

// ==================== ADMIN USERS & LOGS & BACKUP ====================
router.get('/admins', requireRole('super_admin'), (req, res) => {
  const rows = db.prepare('SELECT id, username, email, full_name, role, is_active, last_login, created_at FROM admins ORDER BY id ASC').all();
  res.json({ success: true, data: rows });
});

router.post('/admins', requireRole('super_admin'), (req, res) => {
  try {
    const { username, email, full_name, password, role } = req.body;
    if (!username || !email || !password || String(password).length < 6) {
      return res.status(400).json({ success: false, message: 'يرجى تعبئة كافة الحقول (كلمة المرور 6 أحرف على الأقل).' });
    }
    const hash = bcrypt.hashSync(String(password), 10);
    const r = db.prepare('INSERT INTO admins (username, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)').run(
      username.trim(), email.trim(), hash, full_name || username, ['super_admin', 'editor', 'order_manager'].includes(role) ? role : 'editor'
    );
    logActivity(req.admin, 'إضافة مشرف', 'admin', r.lastInsertRowid, username);
    res.status(201).json({ success: true, data: { id: r.lastInsertRowid } });
  } catch (err) {
    res.status(400).json({ success: false, message: 'اسم المستخدم أو البريد الإلكتروني مستخدم بالفعل.' });
  }
});

router.get('/logs', (req, res) => {
  const rows = db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 100').all();
  res.json({ success: true, data: rows });
});

router.get('/backup', requireRole('super_admin'), (req, res) => {
  const tables = ['categories', 'products', 'offers', 'coupons', 'orders', 'banners', 'sections', 'nav_items', 'testimonials', 'faqs', 'site_settings'];
  const backup = { exported_at: new Date().toISOString(), tables: {} };
  for (const t of tables) {
    backup.tables[t] = db.prepare(`SELECT * FROM ${t}`).all();
  }
  logActivity(req.admin, 'تصدير نسخة احتياطية', 'backup');
  res.setHeader('Content-Disposition', `attachment; filename="kikati-backup-${Date.now()}.json"`);
  res.json(backup);
});

module.exports = router;
