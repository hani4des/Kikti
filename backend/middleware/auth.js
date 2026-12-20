const jwt = require('jsonwebtoken');
const { queryOne, execute } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'kikati_dev_jwt_secret_2026_x9k2m8p4';

function signAdminToken(admin) {
  return jwt.sign(
    { id: admin.id, username: admin.username, role: admin.role },
    JWT_SECRET,
    { expiresIn: process.env.SESSION_EXPIRES_IN || '24h' }
  );
}

async function requireAdmin(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    } else if (req.cookies && req.cookies.kikati_admin_token) {
      token = req.cookies.kikati_admin_token;
    }

    if (!token) {
      return res.status(401).json({ success: false, message: 'يرجى تسجيل الدخول للوصول إلى لوحة التحكم.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const admin = await queryOne('SELECT id, username, email, full_name, role, is_active FROM admins WHERE id = ?', [decoded.id]);
    if (!admin || !admin.is_active) {
      return res.status(401).json({ success: false, message: 'الجلسة غير صالحة أو الحساب معطل.' });
    }

    req.admin = admin;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.admin || !roles.includes(req.admin.role)) {
      return res.status(403).json({ success: false, message: 'ليس لديك صلاحية لتنفيذ هذا الإجراء.' });
    }
    next();
  };
}

async function logActivity(admin, action, entityType = null, entityId = null, details = null) {
  try {
    await execute(
      'INSERT INTO activity_logs (admin_id, admin_username, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?, ?)',
      [
        admin ? admin.id : null,
        admin ? admin.username : 'system',
        action,
        entityType,
        entityId !== null && entityId !== undefined ? String(entityId) : null,
        details
      ]
    );
  } catch (e) {
    console.error('Failed to log activity:', e.message);
  }
}

module.exports = { signAdminToken, requireAdmin, requireRole, logActivity };
