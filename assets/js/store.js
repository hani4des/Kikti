const KIKATI = {
  settings: {
    brand_name_ar: 'كيكتي',
    brand_name_en: 'KIKATI',
    phone: '0566449774',
    whatsapp: '966566449774',
    email: 'order@kikaty.com',
    address_ar: 'المملكة العربية السعودية - الرياض',
    working_hours_ar: 'يومياً من 9:00 صباحاً حتى 11:00 مساءً',
    delivery_fee: '15',
    free_delivery_threshold: '120',
    logo_url: '/assets/images/logo.png'
  },
  navItems: [],
  categories: [],
  banners: [],
  tickerItems: [],
  sections: {},
  cart: JSON.parse(localStorage.getItem('kikati_cart_v1') || '[]'),
  coupon: JSON.parse(localStorage.getItem('kikati_coupon_v1') || 'null'),

  esc(str) {
    const div = document.createElement('div');
    div.textContent = str ?? '';
    return div.innerHTML;
  },

  async apiGet(url) {
    const res = await fetch(url);
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'تعذر تحميل البيانات');
    }
    return json.data;
  },

  async apiPost(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'تعذر تنفيذ الطلب');
    }
    return json.data;
  },

  toast(msg) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  },

  saveCart() {
    localStorage.setItem('kikati_cart_v1', JSON.stringify(this.cart));
    this.updateCartBadge();
    this.renderCartDrawer();
  },

  addToCart(product, sizeObj = null, qty = 1) {
    const chosenSize = sizeObj || (product.sizes && product.sizes[0]) || { label: 'حجم وسط', price: product.price };
    const key = `${product.id}__${chosenSize.label}`;
    const existing = this.cart.find(i => i.key === key);
    if (existing) {
      existing.quantity += qty;
    } else {
      this.cart.push({
        key,
        product_id: product.id,
        slug: product.slug,
        name_ar: product.name_ar,
        size: chosenSize.label,
        price: Number(chosenSize.price),
        image: product.primary_image,
        quantity: qty
      });
    }
    this.saveCart();
    this.toast(`تمت إضافة "${product.name_ar}" إلى السلة`);
    this.openCartDrawer();
  },

  updateQty(key, delta) {
    const item = this.cart.find(i => i.key === key);
    if (!item) return;
    item.quantity += delta;
    if (item.quantity <= 0) {
      this.cart = this.cart.filter(i => i.key !== key);
    }
    this.saveCart();
  },

  removeFromCart(key) {
    this.cart = this.cart.filter(i => i.key !== key);
    this.saveCart();
  },

  clearCart() {
    this.cart = [];
    this.coupon = null;
    localStorage.removeItem('kikati_coupon_v1');
    this.saveCart();
  },

  getSubtotal() {
    return this.cart.reduce((sum, i) => sum + (Number(i.price) * Number(i.quantity)), 0);
  },

  buildWhatsAppProductUrl(productName, sizeLabel, price, qty = 1) {
    const wa = this.settings.whatsapp || '966566449774';
    const text = `مرحباً كيكتي 🍰، أرغب في طلب:\n• الصنف: ${productName}\n• الحجم: ${sizeLabel}\n• الكمية: ${qty}\n• السعر: ${price * qty} ر.س`;
    return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
  },

  buildWhatsAppCartUrl() {
    const wa = this.settings.whatsapp || '966566449774';
    if (!this.cart.length) {
      return `https://wa.me/${wa}?text=${encodeURIComponent('مرحباً كيكتي 🍰، أود الاستفسار عن كيكات الدخن.')}`;
    }
    const lines = this.cart.map(i => `• ${i.name_ar} (${i.size}) × ${i.quantity} = ${i.price * i.quantity} ر.س`);
    const text = `مرحباً كيكتي 🍰، أود طلب السلة التالية:\n${lines.join('\n')}\n\nالمجموع: ${this.getSubtotal()} ر.س`;
    return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
  },

  updateCartBadge() {
    const totalQty = this.cart.reduce((s, i) => s + i.quantity, 0);
    document.querySelectorAll('.js-cart-count').forEach(el => {
      el.textContent = totalQty;
    });
  },

  renderProductCard(p) {
    const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : [{ label: 'حجم وسط', price: p.price }];
    const defaultSize = sizes[0];
    const compareHtml = p.compare_price && Number(p.compare_price) > Number(p.price)
      ? `<span class="product-compare">${p.compare_price} ر.س</span>` : '';
    const badgeHtml = p.badge ? `<span class="product-badge">${this.esc(p.badge)}</span>` : '';
    const availHtml = !p.is_available
      ? `<span class="product-badge" style="background:#6b7280;right:auto;left:12px;">غير متوفر</span>` : '';

    return `
      <article class="product-card reveal">
        <div class="product-media">
          <a href="/product.html?slug=${encodeURIComponent(p.slug)}">
            <img src="${this.esc(p.primary_image)}" alt="${this.esc(p.name_ar)}" loading="lazy" />
          </a>
          ${badgeHtml}
          ${availHtml}
          <button type="button" class="product-quick-btn js-quick-view" data-slug="${this.esc(p.slug)}" title="نظرة سريعة" aria-label="نظرة سريعة">
            <i data-lucide="eye" style="width:18px;height:18px;"></i>
          </button>
        </div>
        <div class="product-body">
          <div class="product-cat">${this.esc(p.category_name || 'كيكة الدخن')}</div>
          <h3 class="product-title"><a href="/product.html?slug=${encodeURIComponent(p.slug)}">${this.esc(p.name_ar)}</a></h3>
          <p class="product-desc">${this.esc(p.short_description)}</p>
          <div class="product-price-row">
            <span class="product-price">${defaultSize.price} ر.س</span>
            ${compareHtml}
          </div>
          <div class="product-actions">
            <button type="button" class="btn btn-primary js-add-cart" data-id="${p.id}" ${!p.is_available ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''}>
              <i data-lucide="shopping-bag" style="width:17px;height:17px;"></i>
              <span>${p.is_available ? 'أضف للسلة' : 'نفذت الكمية'}</span>
            </button>
            <a href="${this.buildWhatsAppProductUrl(p.name_ar, defaultSize.label, defaultSize.price, 1)}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" title="طلب سريع عبر واتساب">
              <i data-lucide="message-circle" style="width:17px;height:17px;"></i>
            </a>
          </div>
        </div>
      </article>
    `;
  },

  async openQuickView(slug) {
    try {
      const data = await this.apiGet(`/api/public/products/${encodeURIComponent(slug)}`);
      const p = data.product;
      const sizes = p.sizes && p.sizes.length ? p.sizes : [{ label: 'حجم وسط', price: p.price }];
      let modal = document.getElementById('kikati-quick-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'kikati-quick-modal';
        modal.className = 'modal-overlay';
        document.body.appendChild(modal);
      }

      modal.innerHTML = `
        <div class="modal-card">
          <button type="button" class="icon-btn" id="close-quick-modal" style="position:absolute;top:16px;left:16px;" aria-label="إغلاق">
            <i data-lucide="x"></i>
          </button>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px;align-items:center;">
            <div style="border-radius:18px;overflow:hidden;background:#f7efe5;">
              <img src="${this.esc(p.primary_image)}" alt="${this.esc(p.name_ar)}" style="width:100%;aspect-ratio:4/3;object-fit:cover;">
            </div>
            <div>
              <span class="section-tag">${this.esc(p.category_name || 'كيكتي')}</span>
              <h2 style="font-size:1.5rem;font-weight:900;color:var(--kikati-brown);margin-bottom:8px;">${this.esc(p.name_ar)}</h2>
              <p style="color:var(--kikati-muted);font-size:0.94rem;margin-bottom:14px;">${this.esc(p.description || p.short_description)}</p>
              <div class="form-group">
                <label class="form-label">اختر الحجم:</label>
                <select id="qv-size" class="form-control">
                  ${sizes.map((s, idx) => `<option value="${idx}" data-price="${s.price}">${this.esc(s.label)} — ${s.price} ر.س</option>`).join('')}
                </select>
              </div>
              <div style="display:flex;align-items:center;gap:14px;margin-bottom:18px;">
                <span class="form-label" style="margin:0;">الكمية:</span>
                <div class="qty-control">
                  <button type="button" id="qv-minus">-</button>
                  <span id="qv-qty">1</span>
                  <button type="button" id="qv-plus">+</button>
                </div>
                <strong id="qv-price" style="font-size:1.35rem;color:var(--kikati-pink);margin-right:auto;">${sizes[0].price} ر.س</strong>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" id="qv-add-btn" class="btn btn-primary" style="flex:1;">أضف إلى السلة</button>
                <a id="qv-wa-btn" href="${this.buildWhatsAppProductUrl(p.name_ar, sizes[0].label, sizes[0].price, 1)}" target="_blank" rel="noopener" class="btn btn-whatsapp">اطلب واتساب</a>
              </div>
              <div style="margin-top:12px;">
                <a href="/product.html?slug=${encodeURIComponent(p.slug)}" style="color:var(--kikati-pink);font-weight:700;font-size:0.9rem;">عرض صفحة المنتج الكاملة &larr;</a>
              </div>
            </div>
          </div>
        </div>
      `;

      modal.classList.add('open');
      if (window.lucide) window.lucide.createIcons();

      let qty = 1;
      const sizeSel = document.getElementById('qv-size');
      const qtyEl = document.getElementById('qv-qty');
      const priceEl = document.getElementById('qv-price');
      const waBtn = document.getElementById('qv-wa-btn');

      const syncState = () => {
        const chosen = sizes[Number(sizeSel.value)] || sizes[0];
        qtyEl.textContent = qty;
        priceEl.textContent = `${chosen.price * qty} ر.س`;
        waBtn.href = this.buildWhatsAppProductUrl(p.name_ar, chosen.label, chosen.price, qty);
      };

      sizeSel.addEventListener('change', syncState);
      document.getElementById('qv-minus').onclick = () => { if (qty > 1) { qty--; syncState(); } };
      document.getElementById('qv-plus').onclick = () => { qty++; syncState(); };
      document.getElementById('qv-add-btn').onclick = () => {
        const chosen = sizes[Number(sizeSel.value)] || sizes[0];
        this.addToCart(p, chosen, qty);
        modal.classList.remove('open');
      };
      document.getElementById('close-quick-modal').onclick = () => modal.classList.remove('open');
      modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('open'); };
    } catch (err) {
      this.toast(err.message);
    }
  },

  openCartDrawer() {
    document.getElementById('cart-backdrop')?.classList.add('open');
    document.getElementById('cart-drawer')?.classList.add('open');
  },

  closeCartDrawer() {
    document.getElementById('cart-backdrop')?.classList.remove('open');
    document.getElementById('cart-drawer')?.classList.remove('open');
  },

  renderCartDrawer() {
    const body = document.getElementById('drawer-cart-items');
    const subtotalEl = document.getElementById('drawer-subtotal');
    const waBtn = document.getElementById('drawer-wa-btn');
    if (!body) return;

    if (!this.cart.length) {
      body.innerHTML = `
        <div style="text-align:center;padding:48px 16px;color:var(--kikati-muted);">
          <i data-lucide="shopping-bag" style="width:48px;height:48px;margin:0 auto 12px;opacity:0.45;"></i>
          <p style="font-weight:700;margin-bottom:14px;">سلة التسوق فارغة حالياً</p>
          <a href="/products.html" class="btn btn-primary btn-sm">تصفح كيكات الدخن</a>
        </div>
      `;
    } else {
      body.innerHTML = this.cart.map(item => `
        <div class="cart-item-row">
          <img src="${this.esc(item.image)}" alt="${this.esc(item.name_ar)}">
          <div style="flex:1;">
            <div style="font-weight:800;font-size:0.95rem;color:var(--kikati-brown);">${this.esc(item.name_ar)}</div>
            <div style="font-size:0.8rem;color:var(--kikati-muted);margin-bottom:8px;">${this.esc(item.size)}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <div class="qty-control">
                <button type="button" onclick="KIKATI.updateQty('${this.esc(item.key)}', -1)">-</button>
                <span>${item.quantity}</span>
                <button type="button" onclick="KIKATI.updateQty('${this.esc(item.key)}', 1)">+</button>
              </div>
              <strong style="color:var(--kikati-pink);">${item.price * item.quantity} ر.س</strong>
              <button type="button" onclick="KIKATI.removeFromCart('${this.esc(item.key)}')" style="border:none;background:none;color:var(--kikati-danger);cursor:pointer;" title="حذف">
                <i data-lucide="trash-2" style="width:16px;height:16px;"></i>
              </button>
            </div>
          </div>
        </div>
      `).join('');
    }

    if (subtotalEl) subtotalEl.textContent = `${this.getSubtotal()} ر.س`;
    if (waBtn) waBtn.href = this.buildWhatsAppCartUrl();
    if (window.lucide) window.lucide.createIcons();
  },

  renderShell() {
    const currentPath = window.location.pathname === '/' ? '/index.html' : window.location.pathname;
    const navHtml = (this.navItems.length ? this.navItems : [
      { label_ar: 'الرئيسية', url: '/index.html' },
      { label_ar: 'من نحن', url: '/about.html' },
      { label_ar: 'ماذا نقدم', url: '/services.html' },
      { label_ar: 'منتجاتنا', url: '/products.html' },
      { label_ar: 'العروض', url: '/offers.html' },
      { label_ar: 'تواصل معنا', url: '/contact.html' }
    ]).map(item => `
      <a href="${this.esc(item.url)}" class="nav-link ${currentPath === item.url ? 'active' : ''}">${this.esc(item.label_ar)}</a>
    `).join('');

    const headerTarget = document.getElementById('site-header-mount');
    if (headerTarget) {
      headerTarget.innerHTML = `
        <div class="top-bar">
          <div class="container">
            <div>🍰 <span class="top-bar-highlight">${this.esc(this.settings.tagline_ar || 'طعم أصيل .. فائدة متكاملة')}</span> — توصيل مجاني للطلبات فوق ${this.esc(this.settings.free_delivery_threshold || '120')} ر.س</div>
            <div class="top-bar-links">
              <a href="tel:${this.esc(this.settings.phone)}"><i data-lucide="phone" style="width:14px;height:14px;"></i> ${this.esc(this.settings.phone)}</a>
              <a href="https://wa.me/${this.esc(this.settings.whatsapp)}" target="_blank" rel="noopener"><i data-lucide="message-circle" style="width:14px;height:14px;"></i> واتساب مباشر</a>
            </div>
          </div>
        </div>
        <header class="site-header" id="main-site-header">
          <div class="container header-inner">
            <a href="/index.html" class="brand-logo">
              <img src="${this.esc(this.settings.logo_url || '/assets/images/logo.png')}" alt="شعار كيكتي KIKATI">
            </a>
            <nav class="main-nav" id="main-nav">${navHtml}</nav>
            <div class="header-actions">
              <a href="/products.html" class="icon-btn" title="البحث عن منتجات" aria-label="بحث">
                <i data-lucide="search" style="width:20px;height:20px;"></i>
              </a>
              <button type="button" class="icon-btn" id="open-cart-btn" title="سلة التسوق" aria-label="سلة التسوق">
                <i data-lucide="shopping-bag" style="width:20px;height:20px;"></i>
                <span class="cart-badge js-cart-count">0</span>
              </button>
              <a href="/checkout.html" class="btn btn-primary btn-sm" style="display:inline-flex;">إتمام الطلب</a>
              <button type="button" class="icon-btn mobile-menu-btn" id="mobile-menu-toggle" aria-label="القائمة">
                <i data-lucide="menu" style="width:20px;height:20px;"></i>
              </button>
            </div>
          </div>
        </header>
        <div class="drawer-backdrop" id="cart-backdrop"></div>
        <aside class="cart-drawer" id="cart-drawer" aria-label="سلة التسوق">
          <div class="drawer-header">
            <h3 style="font-weight:900;color:var(--kikati-brown);">سلة التسوق</h3>
            <button type="button" class="icon-btn" id="close-cart-btn" aria-label="إغلاق"><i data-lucide="x"></i></button>
          </div>
          <div class="drawer-body" id="drawer-cart-items"></div>
          <div class="drawer-footer">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
              <span style="font-weight:700;">المجموع الفرعي:</span>
              <strong id="drawer-subtotal" style="font-size:1.25rem;color:var(--kikati-pink);">0 ر.س</strong>
            </div>
            <div style="display:grid;gap:8px;">
              <a href="/checkout.html" class="btn btn-primary">إتمام الطلب الآن</a>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <a href="/cart.html" class="btn btn-outline btn-sm">عرض السلة</a>
                <a id="drawer-wa-btn" href="#" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">طلب واتساب</a>
              </div>
            </div>
          </div>
        </aside>
      `;
    }

    const footerTarget = document.getElementById('site-footer-mount');
    if (footerTarget) {
      footerTarget.innerHTML = `
        <footer class="site-footer">
          <div class="container">
            <div class="footer-grid">
              <div>
                <img src="${this.esc(this.settings.logo_url || '/assets/images/logo.png')}" alt="كيكتي" class="footer-logo">
                <p style="font-size:0.92rem;line-height:1.8;color:#E7D5C6;">
                  كيكتي علامة متخصصة في تحضير أشهى كيكات الدخن الطازجة يومياً بمكونات طبيعية 100% ونكهات فاخرة تناسب جميع المناسبات.
                </p>
              </div>
              <div>
                <h4 class="footer-title">روابط سريعة</h4>
                <ul class="footer-links">
                  <li><a href="/index.html">الرئيسية</a></li>
                  <li><a href="/about.html">من نحن</a></li>
                  <li><a href="/services.html">ماذا نقدم</a></li>
                  <li><a href="/products.html">منتجاتنا</a></li>
                  <li><a href="/offers.html">العروض والخصومات</a></li>
                </ul>
              </div>
              <div>
                <h4 class="footer-title">خدمة العملاء</h4>
                <ul class="footer-links">
                  <li><a href="/cart.html">سلة التسوق</a></li>
                  <li><a href="/checkout.html">إتمام الطلب</a></li>
                  <li><a href="/contact.html#track">تتبع طلبك</a></li>
                  <li><a href="/contact.html">الأسئلة الشائعة</a></li>
                  <li><a href="/admin/login.html">لوحة التحكم</a></li>
                </ul>
              </div>
              <div>
                <h4 class="footer-title">تواصل معنا</h4>
                <ul class="footer-links">
                  <li>📞 <a href="tel:${this.esc(this.settings.phone)}">${this.esc(this.settings.phone)}</a></li>
                  <li>💬 <a href="https://wa.me/${this.esc(this.settings.whatsapp)}" target="_blank" rel="noopener">واتساب: ${this.esc(this.settings.phone)}</a></li>
                  <li>✉️ <a href="mailto:${this.esc(this.settings.email)}">${this.esc(this.settings.email)}</a></li>
                  <li>📍 ${this.esc(this.settings.address_ar)}</li>
                  <li>🕒 ${this.esc(this.settings.working_hours_ar)}</li>
                </ul>
              </div>
            </div>
            <div class="footer-bottom">
              <div>&copy; ${new Date().getFullYear()} كيكتي | <span class="font-brand-en">KIKATI</span> — جميع الحقوق محفوظة.</div>
              <div>صُنع بحب لعشاق كيكة الدخن الصحية 🍰</div>
            </div>
          </div>
        </footer>
        <a href="https://wa.me/${this.esc(this.settings.whatsapp)}" target="_blank" rel="noopener" class="floating-whatsapp" title="تواصل معنا عبر واتساب" aria-label="واتساب">
          <i data-lucide="message-circle" style="width:28px;height:28px;"></i>
        </a>
      `;
    }

    document.getElementById('open-cart-btn')?.addEventListener('click', () => this.openCartDrawer());
    document.getElementById('close-cart-btn')?.addEventListener('click', () => this.closeCartDrawer());
    document.getElementById('cart-backdrop')?.addEventListener('click', () => this.closeCartDrawer());
    document.getElementById('mobile-menu-toggle')?.addEventListener('click', () => {
      document.getElementById('main-nav')?.classList.toggle('open');
    });

    window.addEventListener('scroll', () => {
      const h = document.getElementById('main-site-header');
      if (h) h.classList.toggle('scrolled', window.scrollY > 20);
    });

    this.updateCartBadge();
    this.renderCartDrawer();
    if (window.lucide) window.lucide.createIcons();
  },

  initScrollReveal() {
    const els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      els.forEach(el => el.classList.add('visible'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          e.target.classList.add('visible');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.1 });
    els.forEach(el => io.observe(el));
  },

  bindProductEvents(container, productsList) {
    if (!container) return;
    container.querySelectorAll('.js-add-cart').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.id);
        const prod = productsList.find(p => p.id === id);
        if (prod) this.addToCart(prod);
      });
    });
    container.querySelectorAll('.js-quick-view').forEach(btn => {
      btn.addEventListener('click', () => {
        this.openQuickView(btn.dataset.slug);
      });
    });
  },

  async init() {
    try {
      const boot = await this.apiGet('/api/public/bootstrap');
      this.settings = { ...this.settings, ...boot.settings };
      this.navItems = boot.navItems || [];
      this.categories = boot.categories || [];
      this.banners = boot.banners || [];
      this.tickerItems = boot.tickerItems || [];
      this.sections = boot.sections || {};
      this.paymentGatewayEnabled = boot.paymentGatewayEnabled;
    } catch (e) {
      console.warn('Bootstrap fallback:', e.message);
    }
    this.renderShell();
    this.initScrollReveal();
  }
};

window.KIKATI = KIKATI;
