const ADMIN = {
  user: null,

  esc(str) {
    const d = document.createElement('div');
    d.textContent = str ?? '';
    return d.innerHTML;
  },

  toast(msg) {
    let c = document.getElementById('toast-container');
    if (!c) {
      c = document.createElement('div');
      c.id = 'toast-container';
      c.className = 'toast-container';
      document.body.appendChild(c);
    }
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  },

  async req(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'include',
      headers: {
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers || {})
      },
      ...options
    });
    if (res.status === 401 && !window.location.pathname.endsWith('/login.html')) {
      window.location.href = '/admin/login.html';
      throw new Error('انتهت الجلسة');
    }
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'حدث خطأ');
    }
    return json.data;
  },

  get(url) { return this.req(url); },
  post(url, body) { return this.req(url, { method: 'POST', body: JSON.stringify(body) }); },
  put(url, body) { return this.req(url, { method: 'PUT', body: JSON.stringify(body) }); },
  del(url) { return this.req(url, { method: 'DELETE' }); },

  async uploadImage(file) {
    const fd = new FormData();
    fd.append('image', file);
    const data = await this.req('/api/admin/upload', { method: 'POST', body: fd });
    return data.url;
  },

  async init(pageTitle) {
    try {
      this.user = await this.get('/api/admin/me');
    } catch {
      return;
    }

    const path = window.location.pathname;
    const links = [
      { url: '/admin/index.html', icon: 'layout-dashboard', label: 'نظرة عامة' },
      { url: '/admin/orders.html', icon: 'shopping-cart', label: 'إدارة الطلبات' },
      { url: '/admin/products.html', icon: 'cake', label: 'المنتجات' },
      { url: '/admin/categories.html', icon: 'folder-tree', label: 'التصنيفات' },
      { url: '/admin/offers.html', icon: 'percent', label: 'العروض والكوبونات' },
      { url: '/admin/banners.html', icon: 'image', label: 'البنرات والسلايدر' },
      { url: '/admin/content.html', icon: 'file-text', label: 'المحتوى والرسائل' },
      { url: '/admin/settings.html', icon: 'settings', label: 'الإعدادات والصلاحيات' }
    ];

    const sidebarMount = document.getElementById('admin-sidebar-mount');
    if (sidebarMount) {
      sidebarMount.innerHTML = `
        <aside class="admin-sidebar" id="admin-sidebar">
          <div class="admin-brand">
            <img src="/assets/images/logo.png" alt="كيكتي">
            <div>
              <div style="font-weight:900;font-size:1.05rem;">لوحة تحكم كيكتي</div>
              <div style="font-size:0.76rem;color:var(--kikati-gold);">${this.esc(this.user.full_name)}</div>
            </div>
          </div>
          ${links.map(l => `
            <a href="${l.url}" class="admin-nav-link ${path === l.url ? 'active' : ''}">
              <i data-lucide="${l.icon}" style="width:18px;height:18px;"></i>
              <span>${l.label}</span>
            </a>
          `).join('')}
          <div style="margin-top:auto;padding-top:16px;border-top:1px solid rgba(255,255,255,0.12);display:grid;gap:8px;">
            <a href="/index.html" target="_blank" class="admin-nav-link">
              <i data-lucide="external-link" style="width:18px;height:18px;"></i>
              <span>معاينة المتجر</span>
            </a>
            <button type="button" id="admin-logout-btn" class="admin-nav-link" style="border:none;background:rgba(220,38,38,0.18);cursor:pointer;width:100%;text-align:right;">
              <i data-lucide="log-out" style="width:18px;height:18px;"></i>
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </aside>
      `;
    }

    const topbarMount = document.getElementById('admin-topbar-mount');
    if (topbarMount) {
      topbarMount.innerHTML = `
        <header class="admin-topbar">
          <div style="display:flex;align-items:center;gap:12px;">
            <button type="button" class="icon-btn" id="admin-menu-toggle" style="display:inline-flex;" aria-label="القائمة">
              <i data-lucide="menu" style="width:18px;height:18px;"></i>
            </button>
            <h1 style="font-size:1.3rem;font-weight:900;color:var(--kikati-brown);">${this.esc(pageTitle)}</h1>
          </div>
          <div style="font-size:0.88rem;color:var(--kikati-muted);font-weight:700;">
            مرحباً، <strong style="color:var(--kikati-pink);">${this.esc(this.user.username)}</strong> (${this.esc(this.user.role)})
          </div>
        </header>
      `;
    }

    document.getElementById('admin-menu-toggle')?.addEventListener('click', () => {
      document.getElementById('admin-sidebar')?.classList.toggle('open');
    });

    document.getElementById('admin-logout-btn')?.addEventListener('click', async () => {
      await fetch('/api/admin/logout', { method: 'POST', credentials: 'include' });
      window.location.href = '/admin/login.html';
    });

    if (window.lucide) window.lucide.createIcons();
  }
};

window.ADMIN = ADMIN;
