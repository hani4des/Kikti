require('dotenv').config();
const bcrypt = require('bcryptjs');
const { db } = require('./db');

function seedIfEmpty() {
  const adminCount = db.prepare('SELECT COUNT(*) as cnt FROM admins').get().cnt;
  if (adminCount === 0) {
    const adminUsername = process.env.ADMIN_USERNAME || 'admin';
    const adminEmail = process.env.ADMIN_EMAIL || 'order@kikaty.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'Kikati@2026!';
    const hash = bcrypt.hashSync(adminPassword, 10);

    db.prepare(`
      INSERT INTO admins (username, email, password_hash, full_name, role)
      VALUES (?, ?, ?, ?, ?)
    `).run(adminUsername, adminEmail, hash, 'مدير متجر كيكتي', 'super_admin');
  }

  const catCount = db.prepare('SELECT COUNT(*) as cnt FROM categories').get().cnt;
  if (catCount === 0) {
    const insertCat = db.prepare(`
      INSERT INTO categories (name_ar, name_en, slug, description, image_url, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    insertCat.run('كيكة الدخن بالتمر', 'Dates Millet Cake', 'dates-millet', 'كيكة الدخن التقليدية المحضرة بالتمر الطبيعي الفاخر والدخن العضوي', '/assets/images/millet-dates-classic.png', 1);
    insertCat.run('كيكة الدخن بالجالكسي', 'Galaxy Millet Cake', 'galaxy-millet', 'مزيج فاخر من كيكة الدخن الصحية مع شوكولاتة جالكسي الذائبة', '/assets/images/millet-galaxy.png', 2);
    insertCat.run('كيكة الدخن بالنوتيلا', 'Nutella Millet Cake', 'nutella-millet', 'كيكة الدخن الغنية بتغميسة النوتيلا الأصلية والبندق المحمص', '/assets/images/millet-nutella.png', 3);
    insertCat.run('كيكة الدخن باللوتس', 'Lotus Millet Cake', 'lotus-millet', 'نكهة اللوتس بيسكوف الكراميلية مع قوام الدخن الطري', '/assets/images/millet-lotus.png', 4);
    insertCat.run('إصدارات خاصة وموسمية', 'Seasonal & Gift Boxes', 'seasonal-specials', 'قوالب المناسبات وبوكسات الهدايا الموسمية الفاخرة من كيكتي', '/assets/images/millet-dates-royal.png', 5);
  }

  const prodCount = db.prepare('SELECT COUNT(*) as cnt FROM products').get().cnt;
  if (prodCount === 0) {
    const cats = db.prepare('SELECT id, slug FROM categories').all();
    const catMap = Object.fromEntries(cats.map(c => [c.slug, c.id]));

    const insertProd = db.prepare(`
      INSERT INTO products (
        category_id, name_ar, name_en, slug, short_description, description,
        price, compare_price, sizes_json, images_json, primary_image, badge,
        is_featured, is_bestseller, is_available, stock_quantity, ingredients, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);

    insertProd.run(
      catMap['dates-millet'],
      'كيكة الدخن بالتمر الكلاسيكية',
      'Classic Dates Millet Cake',
      'classic-dates-millet-cake',
      'كيكة صحية وغنية بمذاق التمر الطبيعي والدخن المغذي مع رشة حبة البركة.',
      'كيكة الدخن بالتمر الكلاسيكية من كيكتي، محضرة يومياً من أجود أنواع الدخن البلدي والتمر الفاخر بدون مواد حافظة. خيار مثالي للقهوة العربية وجمعات العائلة.',
      40,
      48,
      JSON.stringify([
        { label: 'حجم وسط (يكفي 6-8 أشخاص)', price: 40 },
        { label: 'حجم عائلي (يكفي 10-12 شخص)', price: 65 },
        { label: 'بوكس ميني (12 قطعة)', price: 55 }
      ]),
      JSON.stringify(['/assets/images/millet-dates-classic.png', '/assets/images/millet-dates-royal.png']),
      '/assets/images/millet-dates-classic.png',
      'الأكثر مبيعاً',
      1, 1, 45,
      'دقيق دخن فاخر، معجون تمر طبيعي، زيت نباتي نقي، حبة البركة، هيل، فانيليا.',
      1
    );

    insertProd.run(
      catMap['galaxy-millet'],
      'كيكة الدخن بالجالكسي',
      'Galaxy Chocolate Millet Cake',
      'galaxy-millet-cake',
      'لذة صحية بطعم لا يُقاوم! مغطاة بصوص شوكولاتة جالكسي الفاخرة ورقائق الشوكولاتة.',
      'تجمع كيكة الدخن بالجالكسي بين الفوائد الغذائية العالية للدخن ونعومة شوكولاتة جالكسي الغنية، لتمنحك توازناً رائعاً بين الطعم الشهي والقيمة الغذائية.',
      40,
      45,
      JSON.stringify([
        { label: 'حجم وسط (يكفي 6-8 أشخاص)', price: 40 },
        { label: 'حجم عائلي (يكفي 10-12 شخص)', price: 68 }
      ]),
      JSON.stringify(['/assets/images/millet-galaxy.png']),
      '/assets/images/millet-galaxy.png',
      'مميز',
      1, 1, 35,
      'دقيق دخن طبيعي، شوكولاتة جالكسي ذائبة، كاكاو فاخر، مكسرات، فانيليا.',
      2
    );

    insertProd.run(
      catMap['lotus-millet'],
      'كيكة الدخن باللوتس',
      'Lotus Biscoff Millet Cake',
      'lotus-millet-cake',
      'مزيج شهي من الدخن الصحي ونكهة اللوتس الغنية مع بسكويت بيسكوف المقرمش.',
      'كيكة الدخن باللوتس، محضرة من مكونات طبيعية 100%، قليلة السكر وغنية بالألياف، ومزينة بكريمة اللوتس الدافئة وبسكويت اللوتس الأصلي.',
      40,
      48,
      JSON.stringify([
        { label: 'حجم وسط (يكفي 6-8 أشخاص)', price: 40 },
        { label: 'حجم عائلي (يكفي 10-12 شخص)', price: 68 }
      ]),
      JSON.stringify(['/assets/images/millet-lotus.png']),
      '/assets/images/millet-lotus.png',
      'جديد',
      1, 1, 40,
      'دقيق دخن عضوي، زبدة وبسكويت لوتس بيسكوف الأصلي، تمر طبيعي، قرفة.',
      3
    );

    insertProd.run(
      catMap['nutella-millet'],
      'كيكة الدخن بالنوتيلا',
      'Nutella Hazelnut Millet Cake',
      'nutella-millet-cake',
      'تغميسة نوتيلا الغنية ولذة تفوق التوقعات، تأتي في علبة كيكتي الفاخرة.',
      'لعشاق الشوكولاتة والبندق! كيكة الدخن الطرية مغطاة بطبقة سخية من النوتيلا الأصلية مع أصابع الويفر المقرمشة والبندق المحمص.',
      40,
      46,
      JSON.stringify([
        { label: 'حجم وسط (يكفي 6-8 أشخاص)', price: 40 },
        { label: 'حجم عائلي (يكفي 10-12 شخص)', price: 70 },
        { label: 'بوكس هدايا فاخر', price: 58 }
      ]),
      JSON.stringify(['/assets/images/millet-nutella.png']),
      '/assets/images/millet-nutella.png',
      'الأكثر طلباً',
      1, 1, 30,
      'دقيق دخن فاخر، نوتيلا بالبندق، رقائق ويفر مقرمشة، بندق محمص.',
      4
    );

    insertProd.run(
      catMap['seasonal-specials'],
      'قالب الدخن بالتمر والسمسم (مستطيل)',
      'Dates & Millet Loaf Cake',
      'dates-millet-loaf',
      'مذاق طبيعي وفوائد لا تُعد! قالب مستطيل مزين بحبات التمر الكاملة وحبوب الدخن.',
      'مصنوع خصيصاً ليكون غذاءً متكاملاً يمنحك الطاقة طوال اليوم. غني بالألياف والمعادن ومناسب لمحبي الخيارات الصحية الأصيلة.',
      42,
      50,
      JSON.stringify([
        { label: 'قالب مستطيل قياسي', price: 42 },
        { label: 'قالبين (عرض العائلة)', price: 78 }
      ]),
      JSON.stringify(['/assets/images/millet-dates-loaf.png']),
      '/assets/images/millet-dates-loaf.png',
      'صحي 100%',
      1, 0, 28,
      'دقيق دخن، تمر خلاص فاخر، حبوب دخن محمصة، زيت زيتون بكر، هيل.',
      5
    );

    insertProd.run(
      catMap['seasonal-specials'],
      'كيكة الدخن الملكية بالتمر',
      'Royal Dates Millet Cake',
      'royal-dates-millet-cake',
      'طبيعي وصحي ولذيذ! مزينة بشرائح التمر الفاخر وحبوب الدخن الذهبية.',
      'إصدار كيكتي الملكي للمناسبات والضيافة، خالٍ من المواد الحافظة ومصنوع من مكونات طبيعية تمنحك طاقة وصحة وطعماً أصيلاً.',
      45,
      55,
      JSON.stringify([
        { label: 'حجم وسط ملكي', price: 45 },
        { label: 'حجم كبير للمناسبات', price: 75 }
      ]),
      JSON.stringify(['/assets/images/millet-dates-royal.png', '/assets/images/millet-dates-classic.png']),
      '/assets/images/millet-dates-royal.png',
      'إصدار ملكي',
      1, 1, 25,
      'دقيق دخن، تمر سكري فاخر، حبوب دخن كاملة، عسل طبيعي، هيل وزعفران.',
      6
    );
  }

  const bannerCount = db.prepare('SELECT COUNT(*) as cnt FROM banners').get().cnt;
  if (bannerCount === 0) {
    const insertBanner = db.prepare(`
      INSERT INTO banners (title_ar, subtitle_ar, description_ar, image_url, cta_text, cta_link, badge_text, placement, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insertBanner.run(
      'كيكة الدخن بالتمر.. طعم أصيل وفائدة متكاملة',
      'مخبوزة طازجة يومياً من أجود حبوب الدخن والتمر الطبيعي',
      'استمتع بمذاق كيكتي الفريد بسعر 40 ريال فقط! توصيل سريع وتغليف فاخر يناسب ضيافتك.',
      '/assets/images/millet-dates-classic.png',
      'اطلب الآن',
      '/products.html',
      '40 ريال فقط',
      'hero',
      1
    );
    insertBanner.run(
      'كيكة الدخن باللوتس.. لذة كراميلية لا تُقاوم',
      'مكونات طبيعية 100% مع كريمة اللوتس الأصلية',
      'مزيج شهي من الدخن الصحي ونكهة اللوتس الغنية، مناسبة للجميع كباراً وصغاراً.',
      '/assets/images/millet-lotus.png',
      'تصفح النكهات',
      '/products.html?category=lotus-millet',
      'جديدنا',
      'hero',
      2
    );
    insertBanner.run(
      'تشكيلة الشوكولاتة الفاخرة: نوتيلا وجالكسي',
      'تغميسة غنية وطعم يفوق التوقعات',
      'احتفل بلحظاتك الخاصة مع بوكس كيكتي الأنيق ونكهات الشوكولاتة المحبوبة.',
      '/assets/images/millet-nutella.png',
      'اكتشف العروض',
      '/offers.html',
      'تغليف هدايا',
      'hero',
      3
    );
  }

  const offerCount = db.prepare('SELECT COUNT(*) as cnt FROM offers').get().cnt;
  if (offerCount === 0) {
    const insertOffer = db.prepare(`
      INSERT INTO offers (title_ar, subtitle_ar, description_ar, discount_type, discount_value, banner_image, start_date, end_date, badge_text, cta_text, cta_link, is_active, is_featured)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insertOffer.run(
      'عرض الجمعة والويكند: 3 كيكات بـ 105 ريال',
      'اختر نكهاتك المفضلة (تمر، جالكسي، نوتيلا، لوتس)',
      'وفّر 15 ريال عند طلب باقة الويكند العائلية شاملة التغليف الفاخر.',
      'fixed',
      15,
      '/assets/images/millet-nutella.png',
      '2026-12-01',
      '2027-01-31',
      'وفر 15 ريال',
      'اطلب الباقة الآن',
      '/products.html',
      1
    );
    insertOffer.run(
      'خصم 15% على أول طلب عبر الموقع',
      'استخدم كود الخصم WELCOME15 عند إتمام الطلب',
      'عرض ترحيبي خاص لعملاء متجر كيكتي الإلكتروني على جميع أنواع كيكات الدخن.',
      'percentage',
      15,
      '/assets/images/millet-dates-royal.png',
      '2026-12-01',
      '2027-02-28',
      'كود: WELCOME15',
      'تسوق الآن',
      '/products.html',
      1
    );
    insertOffer.run(
      'عرض الضيافة الصحية (كيكة التمر الملكية + القالب المستطيل)',
      'مذاق طبيعي وفوائد صحية متكاملة',
      'ثنائي الضيافة الصحية المثالي خالٍ من المواد الحافظة وغني بالألياف.',
      'percentage',
      10,
      '/assets/images/millet-dates-loaf.png',
      '2026-12-01',
      '2027-01-15',
      'خصم 10%',
      'اطلب العرض',
      '/products.html',
      0
    );
  }

  const couponCount = db.prepare('SELECT COUNT(*) as cnt FROM coupons').get().cnt;
  if (couponCount === 0) {
    const insertCoupon = db.prepare(`
      INSERT INTO coupons (code, discount_type, discount_value, min_order_amount, max_uses, expires_at, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    insertCoupon.run('WELCOME15', 'percentage', 15, 40, 500, '2027-12-31');
    insertCoupon.run('KIKATI10', 'fixed', 10, 60, 300, '2027-12-31');
  }

  const navCount = db.prepare('SELECT COUNT(*) as cnt FROM nav_items').get().cnt;
  if (navCount === 0) {
    const insertNav = db.prepare('INSERT INTO nav_items (label_ar, url, sort_order, is_visible) VALUES (?, ?, ?, 1)');
    insertNav.run('الرئيسية', '/index.html', 1);
    insertNav.run('من نحن', '/about.html', 2);
    insertNav.run('ماذا نقدم', '/services.html', 3);
    insertNav.run('منتجاتنا', '/products.html', 4);
    insertNav.run('العروض', '/offers.html', 5);
    insertNav.run('تواصل معنا', '/contact.html', 6);
  }

  const testCount = db.prepare('SELECT COUNT(*) as cnt FROM testimonials').get().cnt;
  if (testCount === 0) {
    const insertTest = db.prepare('INSERT INTO testimonials (customer_name, rating, comment_ar, product_name) VALUES (?, ?, ?, ?)');
    insertTest.run('نورة العتيبي', 5, 'والله ألذ كيكة دخن جربتها بحياتي! هشة وطازجة والتمر فيها موزون مع القهوة العربية.', 'كيكة الدخن بالتمر الكلاسيكية');
    insertTest.run('عبدالله القحطاني', 5, 'طلبت كيكة اللوتس والنوتيلا لجمعة الأهل، التغليف يواجه والطعم فخم جداً وسرعة في التوصيل.', 'كيكة الدخن باللوتس');
    insertTest.run('سارة الدوسري', 5, 'كيكة الدخن بالجالكسي خيار رائع للأطفال، صحية ومغذية وبنفس الوقت يعشقون طعمها.', 'كيكة الدخن بالجالكسي');
    insertTest.run('فهد الشمري', 5, 'التعامل راقي عبر الواتساب والطلب وصل ساخن وطازج في الموعد المحدد.', 'كيكة الدخن الملكية بالتمر');
  }

  const faqCount = db.prepare('SELECT COUNT(*) as cnt FROM faqs').get().cnt;
  if (faqCount === 0) {
    const insertFaq = db.prepare('INSERT INTO faqs (question_ar, answer_ar, sort_order) VALUES (?, ?, ?)');
    insertFaq.run('هل كيكات الدخن خالية من الجلوتين؟', 'نعم، الدخن بطبيعته خالٍ من الجلوتين، ونحرص على تحضيره بمكونات طبيعية نقية تناسب محبي الأكل الصحي.', 1);
    insertFaq.run('كم تستغرق مدة التوصيل؟', 'يتم خبز الكيكات طازجة عند الطلب، ويستغرق التوصيل داخل المدينة من ساعتين إلى 4 ساعات أو حسب الموعد الذي تختاره.', 2);
    insertFaq.run('هل يمكن طلب أحجام خاصة أو كميات للمناسبات؟', 'بالتأكيد! نوفر بوكسات ضيافة ومناسبات وتوزيعات حسب الطلب، يمكنك التواصل معنا مباشرة عبر الواتساب لتنسيق طلبك.', 3);
    insertFaq.run('ما هي طرق الدفع المتاحة؟', 'يمكنك إتمام الطلب والدفع عند الاستلام أو عبر التحويل البنكي والتنسيق المباشر عبر الواتساب.', 4);
  }

  const orderCount = db.prepare('SELECT COUNT(*) as cnt FROM orders').get().cnt;
  if (orderCount === 0) {
    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_number, customer_name, customer_phone, customer_email,
        delivery_city, delivery_address, delivery_type, payment_method, payment_status,
        subtotal, discount_amount, coupon_code, delivery_fee, total_amount, status, items_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertOrder.run(
      'KIK-2026-1001', 'أم فيصل الحربي', '0551234567', 'omfaisal@example.com',
      'الرياض', 'حي الملقا، شارع أنس بن مالك', 'delivery', 'cod', 'pending',
      80, 0, null, 15, 95, 'delivered',
      JSON.stringify([
        { name_ar: 'كيكة الدخن بالتمر الكلاسيكية', size: 'حجم وسط', quantity: 1, price: 40 },
        { name_ar: 'كيكة الدخن باللوتس', size: 'حجم وسط', quantity: 1, price: 40 }
      ]),
      '2026-12-11 14:20:00'
    );
    insertOrder.run(
      'KIK-2026-1002', 'خالد السبيعي', '0509876543', '',
      'الرياض', 'حي الياسمين، طريق الملك عبدالعزيز', 'delivery', 'whatsapp', 'pending',
      120, 18, 'WELCOME15', 0, 102, 'preparing',
      JSON.stringify([
        { name_ar: 'كيكة الدخن بالنوتيلا', size: 'حجم وسط', quantity: 2, price: 40 },
        { name_ar: 'كيكة الدخن بالجالكسي', size: 'حجم وسط', quantity: 1, price: 40 }
      ]),
      '2026-12-12 18:45:00'
    );
    insertOrder.run(
      'KIK-2026-1003', 'ريم المنصور', '0543219876', 'reem@example.com',
      'الرياض', 'استلام من الفرع', 'pickup', 'cod', 'pending',
      45, 0, null, 0, 45, 'pending',
      JSON.stringify([
        { name_ar: 'كيكة الدخن الملكية بالتمر', size: 'حجم وسط ملكي', quantity: 1, price: 45 }
      ]),
      '2026-12-13 11:10:00'
    );
  }

  const settingCount = db.prepare('SELECT COUNT(*) as cnt FROM site_settings').get().cnt;
  if (settingCount === 0) {
    const insertSetting = db.prepare('INSERT INTO site_settings (setting_key, setting_value, setting_group) VALUES (?, ?, ?)');
    const defaults = [
      ['brand_name_ar', 'كيكتي', 'general'],
      ['brand_name_en', 'KIKATI', 'general'],
      ['tagline_ar', 'طعم أصيل .. فائدة متكاملة', 'general'],
      ['meta_description', 'متجر كيكتي المتخصص في تقديم أشهى أنواع كيكة الدخن الطازجة بالتمر، اللوتس، النوتيلا والجالكسي في المملكة العربية السعودية.', 'seo'],
      ['meta_keywords', 'كيكتي, كيكة الدخن, كيكة الدخن بالتمر, كيكة الدخن باللوتس, كيكة الدخن بالنوتيلا, حلويات صحية', 'seo'],
      ['logo_url', '/assets/images/logo.png', 'general'],
      ['favicon_url', '/assets/images/logo.png', 'general'],
      ['phone', '0566449774', 'contact'],
      ['whatsapp', '966566449774', 'contact'],
      ['email', 'order@kikaty.com', 'contact'],
      ['address_ar', 'المملكة العربية السعودية - الرياض', 'contact'],
      ['working_hours_ar', 'يومياً من 9:00 صباحاً حتى 11:00 مساءً', 'contact'],
      ['instagram_url', 'https://instagram.com/kikati.sa', 'social'],
      ['snapchat_url', 'https://snapchat.com/add/kikati.sa', 'social'],
      ['tiktok_url', 'https://tiktok.com/@kikati.sa', 'social'],
      ['twitter_url', 'https://x.com/kikati_sa', 'social'],
      ['delivery_fee', '15', 'ecommerce'],
      ['free_delivery_threshold', '120', 'ecommerce'],
      ['currency_ar', 'ر.س', 'ecommerce']
    ];
    for (const [k, v, g] of defaults) {
      insertSetting.run(k, v, g);
    }
  }

  const secCount = db.prepare('SELECT COUNT(*) as cnt FROM sections').get().cnt;
  if (secCount === 0) {
    const insertSec = db.prepare(`
      INSERT INTO sections (page_key, section_key, title_ar, subtitle_ar, content_json, is_visible, sort_order)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `);
    insertSec.run('home', 'why_kikati', 'لماذا تختار كيكتي؟', 'نجمع بين الأصالة والجودة العالية في كل قطعة', JSON.stringify({
      items: [
        { icon: 'wheat', title: 'دخن طبيعي 100%', desc: 'نستخدم أجود أنواع الدخن البلدي الغني بالألياف والمعادن.' },
        { icon: 'sparkles', title: 'مخبوزة طازجة يومياً', desc: 'نخبز طلباتكم طازجة يومياً لضمان أعلى درجات الطراوة والمذاق.' },
        { icon: 'heart', title: 'خالية من المواد الحافظة', desc: 'مكونات طبيعية آمنة ومناسبة للكبار والصغار ومرضى حساسية الجلوتين.' },
        { icon: 'truck', title: 'توصيل سريع وتغليف فاخر', desc: 'علب أنيقة تحفظ حرارة الكيكة وطزاجتها حتى باب منزلك.' }
      ]
    }), 1);

    insertSec.run('about', 'story', 'قصتنا في كيكتي', 'من شغفنا بالمخبوزات الصحية الأصيلة وُلدت كيكتي', JSON.stringify({
      paragraph1: 'بدأت رحلة كيكتي من فكرة بسيطة: كيف نقدّم كيكة الدخن التقليدية الأصيلة بروح عصرية ونكهات مبتكرة تناسب جميع الأذواق، مع الحفاظ الكامل على قيمتها الغذائية العالية.',
      paragraph2: 'نحرص في مطبخ كيكتي على انتقاء أجود حبوب الدخن والتمور الفاخرة والشوكولاتة الأصلية، لنصنع لكل عميل تجربة تذوق لا تُنسى تجمع بين الدفء، الطزاجة، والفخامة.',
      vision: 'أن نكون العلامة الرائدة والأولى في المملكة العربية السعودية في تقديم مخبوزات الدخن الصحية بنكهات مبتكرة.',
      mission: 'تقديم منتجات طازجة يومياً من مكونات طبيعية 100% بمعايير جودة فائقة وتجربة طلب سلسة وسريعة.'
    }), 1);
  }

  // Ensure new controllable sections (services & gallery) exist even on already-seeded DBs
  const insertSecIgnore = db.prepare(`
    INSERT OR IGNORE INTO sections (page_key, section_key, title_ar, subtitle_ar, content_json, is_visible, sort_order)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);

  insertSecIgnore.run('services', 'offerings', 'ماذا نقدم في كيكتي؟', 'تجربة متكاملة من الخبز الطازج حتى التغليف الفاخر والتوصيل السريع لجميع مناسباتكم.', JSON.stringify({
    items: [
      { icon: 'flame', title: 'كيكات دخن طازجة يومياً', desc: 'نخبز كل طلب طازجاً في نفس اليوم باستخدام دقيق الدخن البلدي الفاخر لضمان طراوة مثالية ومذاق دافئ.' },
      { icon: 'layers', title: 'نكهات وحشوات متعددة', desc: 'من التمر الطبيعي الأصيل وحبة البركة إلى الجالكسي والنوتيلا واللوتس بيسكوف لتناسب جميع الأذواق.' },
      { icon: 'sparkles', title: 'طلبات الكيك المخصصة', desc: 'نوفر تجهيز طلبات خاصة حسب اختيارك للحجم والنكهة ومستوى التحلية لتلبية رغباتك بدقة.' },
      { icon: 'party-popper', title: 'كيكات المناسبات والجمعات', desc: 'صوانٍ عائلية وتوزيعات ميني أنيقة للأعياد، التخرج، حفلات الاستقبال، والاجتماعات الرسمية.' },
      { icon: 'gift', title: 'باقات وبوكسات الهدايا', desc: 'تغليف كيكتي الرسمي الفاخر مع إمكانية إضافة بطاقة إهداء مخصصة لمن تحب.' },
      { icon: 'calendar-heart', title: 'إصدارات موسمية وحصرية', desc: 'تشكيلات خاصة لرمضان والأعياد والشتاء بنكهات غنية مثل التمر الملكي والعسل والهيل.' }
    ]
  }), 1);

  insertSecIgnore.run('home', 'gallery', 'لقطات شهية من مطبخ كيكتي', 'صور حقيقية لمنتجاتنا الطازجة وتغليف الهدايا الفاخر', JSON.stringify({
    tag: '@kikati.sa',
    images: [
      { url: '/assets/images/millet-dates-classic.png', alt: 'كيكة الدخن بالتمر', link: '/products.html' },
      { url: '/assets/images/millet-galaxy.png', alt: 'كيكة الدخن بالجالكسي', link: '/products.html' },
      { url: '/assets/images/millet-lotus.png', alt: 'كيكة الدخن باللوتس', link: '/products.html' },
      { url: '/assets/images/millet-nutella.png', alt: 'كيكة الدخن بالنوتيلا', link: '/products.html' },
      { url: '/assets/images/millet-dates-loaf.png', alt: 'قالب الدخن بالتمر', link: '/products.html' },
      { url: '/assets/images/millet-dates-royal.png', alt: 'كيكة الدخن الملكية', link: '/products.html' }
    ]
  }), 2);

  const tickerCount = db.prepare('SELECT COUNT(*) as cnt FROM ticker_items').get().cnt;
  if (tickerCount === 0) {
    const insertTicker = db.prepare('INSERT INTO ticker_items (text_ar, link_url, badge_text, sort_order, is_active) VALUES (?, ?, ?, ?, 1)');
    insertTicker.run('عرض الويكند: اطلب 3 كيكات دخن بـ 105 ريال فقط ووفّر 15 ريال!', '/offers.html', 'عرض خاص', 1);
    insertTicker.run('توصيل مجاني لجميع الطلبات فوق 120 ريال — استخدم كود WELCOME15 لخصم 15%', '/products.html', 'توصيل مجاني', 2);
    insertTicker.run('مخبوزة طازجة يومياً من أجود حبوب الدخن الطبيعي 100% — اطلب الآن عبر الواتساب', '/contact.html', 'طازج يومياً', 3);
  }
}

seedIfEmpty();
console.log('KIKATI database initialized & seeded successfully.');

module.exports = { seedIfEmpty };
