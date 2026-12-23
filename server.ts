import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { createServer as createViteServer } from 'vite';

dotenv.config();
process.env.DISABLE_HMR = 'true';

const PORT = 3000;
const ADMIN_EMAILS = ['nushratnafiz@gmail.com', 'jannatarajinu9696@gmail.com'];
const ORDER_NOTIFICATION_EMAIL = 'jannatarajinu9696@gmail.com';
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const UPLOADS_DIR = path.resolve(PUBLIC_DIR, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

interface FirebaseAppletConfig {
  apiKey?: string;
}

function getFirebaseApiKey(): string {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
      return parsed.apiKey || '';
    }
  } catch {
    // Ignore config read errors
  }
  return '';
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeImageUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const AVATARS_DIR = path.resolve(UPLOADS_DIR, 'avatars');
if (!fs.existsSync(AVATARS_DIR)) {
  fs.mkdirSync(AVATARS_DIR, { recursive: true });
}

const PAYMENTS_DIR = path.resolve(UPLOADS_DIR, 'payments');
if (!fs.existsSync(PAYMENTS_DIR)) {
  fs.mkdirSync(PAYMENTS_DIR, { recursive: true });
}

function hasValidImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

const paymentUploadRateMap = new Map<string, number[]>();
function isRateLimited(ip: string, maxCount = 15, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const prev = (paymentUploadRateMap.get(ip) || []).filter((t) => now - t < windowMs);
  if (prev.length >= maxCount) {
    paymentUploadRateMap.set(ip, prev);
    return true;
  }
  prev.push(now);
  paymentUploadRateMap.set(ip, prev);
  return false;
}

async function verifyUserFirebaseIdToken(
  idToken: string
): Promise<{ localId: string; email?: string; emailVerified?: boolean } | null> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey || !idToken) return null;
  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    return {
      localId: user.localId,
      email: user.email,
      emailVerified: user.emailVerified,
    };
  } catch {
    return null;
  }
}

async function verifyAdminFirebaseIdToken(idToken: string): Promise<boolean> {
  const user = await verifyUserFirebaseIdToken(idToken);
  return Boolean(
    user &&
      user.email &&
      ADMIN_EMAILS.includes(user.email.trim().toLowerCase()) &&
      user.emailVerified === true
  );
}

interface NotifyItem {
  name?: string;
  image?: string;
  colorName?: string;
  colorHex?: string;
  quantity?: number;
  price?: number;
}

interface NotifyOrderBody {
  orderNumber?: string;
  orderType?: 'home_delivery' | 'pickup';
  deliveryZone?: string;
  customerName?: string;
  phone?: string;
  location?: string;
  address?: string;
  pickupAddress?: string;
  subtotal?: number;
  deliveryCharge?: number;
  totalPrice?: number;
  paymentMethod?: 'cod_advance' | 'online_full';
  paymentChannel?: 'bkash' | 'nagad' | 'gateway';
  paymentTiming?: 'paid_now' | 'pay_later_whatsapp';
  payableNow?: number;
  dueOnDelivery?: number;
  paymentStatus?: 'pending' | 'submitted' | 'verified' | 'rejected';
  paymentSenderNumber?: string;
  paymentTrxId?: string;
  paymentScreenshotUrl?: string;
  parcelOtp?: string;
  isGuest?: boolean;
  notes?: string;
  items?: NotifyItem[];
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));
  app.use('/assets', express.static(path.resolve(PUBLIC_DIR, 'assets'), { maxAge: '7d' }));
  app.use(express.static(PUBLIC_DIR, { maxAge: '1d' }));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      status: 'active_24_7',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/payments/gateway-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const bkashApiConfigured = Boolean(
      process.env.BKASH_APP_KEY?.trim() && process.env.BKASH_APP_SECRET?.trim()
    );
    const sslcommerzConfigured = Boolean(
      process.env.SSLCOMMERZ_STORE_ID?.trim() && process.env.SSLCOMMERZ_STORE_PASSWD?.trim()
    );
    const activeProvider = bkashApiConfigured
      ? 'bkash_api'
      : sslcommerzConfigured
        ? 'sslcommerz'
        : 'manual_mfs';
    res.json({
      manualModeActive: true,
      bkashApiConfigured,
      sslcommerzConfigured,
      autoVerificationAvailable: bkashApiConfigured || sslcommerzConfigured,
      activeProvider,
    });
  });

  app.post('/api/upload-payment-proof', async (req, res) => {
    try {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      if (isRateLimited(clientIp)) {
        res.status(429).json({
          error: 'অনেকবার ছবি আপলোড করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
        });
        return;
      }

      const { mimeType, data } = (req.body || {}) as { mimeType?: string; data?: string };
      const allowedExt: Record<string, string> = {
        'image/jpeg': '.jpg',
        'image/jpg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
      };

      if (!mimeType || !allowedExt[mimeType] || typeof data !== 'string') {
        res.status(400).json({ error: 'কেবল JPG, PNG বা WEBP স্ক্রিনশট আপলোড করা যাবে।' });
        return;
      }

      const base64Clean = data.includes(',') ? data.split(',')[1] : data;
      const buffer = Buffer.from(base64Clean, 'base64');
      if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
        res.status(400).json({ error: 'পেমেন্ট স্ক্রিনশটের আকার সর্বোচ্চ ৪ মেগাবাইট হতে পারবে।' });
        return;
      }
      if (!hasValidImageMagicBytes(buffer, mimeType)) {
        res.status(400).json({ error: 'ফাইলটি বৈধ ছবি হিসেবে যাচাই করা যায়নি।' });
        return;
      }

      const filename = `pay-${crypto.randomUUID()}${allowedExt[mimeType]}`;
      const resolvedPath = path.resolve(PAYMENTS_DIR, filename);
      if (!resolvedPath.startsWith(PAYMENTS_DIR + path.sep)) {
        res.status(400).json({ error: 'অবৈধ ফাইল পাথ।' });
        return;
      }

      await fs.promises.writeFile(resolvedPath, buffer);
      res.json({ url: `/uploads/payments/${filename}` });
    } catch (error) {
      console.error('Payment proof upload error:', error);
      res.status(500).json({ error: 'পেমেন্ট স্ক্রিনশট সংরক্ষণে সমস্যা হয়েছে।' });
    }
  });

  app.post('/api/upload-avatar', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const verifiedUser = await verifyUserFirebaseIdToken(token);
      if (!verifiedUser) {
        res.status(401).json({ error: 'প্রোফাইল ছবি আপলোড করতে লগইন প্রয়োজন।' });
        return;
      }

      const { mimeType, data } = (req.body || {}) as { mimeType?: string; data?: string };
      const allowedExt: Record<string, string> = {
        'image/jpeg': '.jpg',
        'image/jpg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
      };

      if (!mimeType || !allowedExt[mimeType] || typeof data !== 'string') {
        res.status(400).json({ error: 'কেবল JPG, PNG বা WEBP ছবি আপলোড করা যাবে।' });
        return;
      }

      const base64Clean = data.includes(',') ? data.split(',')[1] : data;
      const buffer = Buffer.from(base64Clean, 'base64');
      if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
        res.status(400).json({ error: 'প্রোফাইল ছবির আকার সর্বোচ্চ ২ মেগাবাইট হতে পারবে।' });
        return;
      }

      const filename = `${crypto.randomUUID()}${allowedExt[mimeType]}`;
      const resolvedPath = path.resolve(AVATARS_DIR, filename);
      if (!resolvedPath.startsWith(AVATARS_DIR + path.sep)) {
        res.status(400).json({ error: 'অবৈধ ফাইল পাথ।' });
        return;
      }

      await fs.promises.writeFile(resolvedPath, buffer);
      res.json({ url: `/uploads/avatars/${filename}` });
    } catch (error) {
      console.error('Avatar upload error:', error);
      res.status(500).json({ error: 'প্রোফাইল ছবি সংরক্ষণে সমস্যা হয়েছে।' });
    }
  });

  app.post('/api/upload', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const isAdmin = await verifyAdminFirebaseIdToken(token);
      if (!isAdmin) {
        res.status(401).json({ error: 'অনুমোদিত অ্যাডমিন লগইন প্রয়োজন।' });
        return;
      }

      const { mimeType, data } = (req.body || {}) as { mimeType?: string; data?: string };
      const allowedExt: Record<string, string> = {
        'image/jpeg': '.jpg',
        'image/jpg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
      };

      if (!mimeType || !allowedExt[mimeType] || typeof data !== 'string') {
        res.status(400).json({ error: 'কেবল JPG, PNG বা WEBP ছবি আপলোড করা যাবে।' });
        return;
      }

      const base64Clean = data.includes(',') ? data.split(',')[1] : data;
      const buffer = Buffer.from(base64Clean, 'base64');
      if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
        res.status(400).json({ error: 'ছবির আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারবে।' });
        return;
      }

      const filename = `${crypto.randomUUID()}${allowedExt[mimeType]}`;
      const resolvedPath = path.resolve(UPLOADS_DIR, filename);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'অবৈধ ফাইল পাথ।' });
        return;
      }

      await fs.promises.writeFile(resolvedPath, buffer);
      res.json({ url: `/uploads/${filename}` });
    } catch (error) {
      console.error('Upload error:', error);
      res.status(500).json({ error: 'ছবি সংরক্ষণে সমস্যা হয়েছে।' });
    }
  });

  app.post('/api/orders/notify', async (req, res) => {
    const body = (req.body || {}) as NotifyOrderBody;
    if (!body.orderNumber || !body.customerName || !body.phone || !Array.isArray(body.items) || body.items.length === 0) {
      res.status(400).json({ sent: false, error: 'অর্ডারের প্রয়োজনীয় তথ্য অসম্পূর্ণ।' });
      return;
    }

    const smtpHost = process.env.SMTP_HOST?.trim();
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPass = process.env.SMTP_PASS?.trim();
    const smtpPort = Number(process.env.SMTP_PORT || '587');
    const recipient = process.env.ORDER_NOTIFY_EMAIL?.trim() || ORDER_NOTIFICATION_EMAIL;
    const safeOtp =
      typeof body.parcelOtp === 'string' && /^[0-9]{6}$/.test(body.parcelOtp.trim())
        ? body.parcelOtp.trim()
        : '';

    if (!smtpHost || !smtpUser || !smtpPass) {
      res.json({
        sent: false,
        mode: 'dashboard_only',
        recipient,
        message: 'Order saved in database. Configure SMTP env vars for automatic server email.',
      });
      return;
    }

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      const baseUrl = (process.env.APP_URL || '').replace(/\/$/, '');
      const itemsHtml = body.items
        .map((item) => {
          const safeName = escapeHtml(item.name || 'পণ্য');
          const safeColor = escapeHtml(item.colorName || 'ডিফল্ট');
          const qty = Number(item.quantity || 1);
          const price = Number(item.price || 0);
          const rawImg = item.image || '';
          const fullImg =
            rawImg.startsWith('/') && baseUrl ? `${baseUrl}${rawImg}` : isSafeImageUrl(rawImg) ? rawImg : '';
          const imgTag = fullImg
            ? `<img src="${escapeHtml(fullImg)}" alt="${safeName}" width="64" height="48" style="object-fit:cover;border-radius:6px;border:1px solid #eaecef;" />`
            : '';

          return `
            <tr>
              <td style="padding:10px;border-bottom:1px solid #eaecef;">${imgTag}</td>
              <td style="padding:10px;border-bottom:1px solid #eaecef;">
                <strong>${safeName}</strong><br/>
                <span style="color:#52525b;font-size:13px;">রঙ: ${safeColor}</span>
              </td>
              <td style="padding:10px;border-bottom:1px solid #eaecef;text-align:center;">${qty}</td>
              <td style="padding:10px;border-bottom:1px solid #eaecef;text-align:right;">৳ ${(price * qty).toLocaleString('en-US')}</td>
            </tr>
          `;
        })
        .join('');

      const orderTypeLabel =
        body.orderType === 'pickup' ? 'শপ পিকআপ / বুকিং (দোকান থেকে সংগ্রহ)' : 'হোম ডেলিভারি';
      const addressBlock =
        body.orderType === 'pickup'
          ? escapeHtml(body.pickupAddress || body.location || '')
          : escapeHtml(body.address || '');

      const rawShot = body.paymentScreenshotUrl || '';
      const fullShotUrl =
        rawShot.startsWith('/') && baseUrl
          ? `${baseUrl}${rawShot}`
          : isSafeImageUrl(rawShot)
            ? rawShot
            : '';
      const paymentMethodLabel =
        body.paymentMethod === 'online_full'
          ? 'সম্পূর্ণ অনলাইন পেমেন্ট'
          : 'ক্যাশ অন ডেলিভারি (অগ্রিম ডেলিভারি চার্জ)';
      const paymentChannelLabel =
        body.paymentChannel === 'nagad'
          ? 'Nagad'
          : body.paymentChannel === 'gateway'
            ? 'Online Gateway'
            : 'bKash';
      const paymentStatusLabel =
        body.paymentStatus === 'verified'
          ? 'যাচাইকৃত'
          : body.paymentStatus === 'submitted'
            ? 'TrxID ও স্ক্রিনশট জমা হয়েছে (অ্যাডমিন যাচাই বাকি)'
            : 'পেমেন্ট অপেক্ষমান (WhatsApp-এ প্রমাণ পাঠানো হবে)';

      const html = `
        <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #eaecef;border-radius:10px;overflow:hidden;">
          <div style="background:#111111;color:#ffffff;padding:20px 24px;">
            <h2 style="margin:0;font-size:20px;">FeshoraBD — নতুন অর্ডার কনফার্মেশন</h2>
            <p style="margin:6px 0 0;color:#f472b6;font-size:14px;">অর্ডার নম্বর: ${escapeHtml(body.orderNumber)}${body.isGuest ? ' · গেস্ট অর্ডার' : ''}</p>
          </div>
          <div style="padding:24px;">
            ${
              safeOtp
                ? `<div style="margin-bottom:20px;padding:16px;background:#fdf2f7;border:2px dashed #e5006d;border-radius:10px;text-align:center;">
                    <p style="margin:0;font-size:12px;color:#52525b;font-weight:bold;">পার্সেল যাচাই OTP কোড (Parcel Delivery OTP)</p>
                    <p style="margin:6px 0 0;font-size:30px;letter-spacing:8px;font-weight:bold;color:#e5006d;">${escapeHtml(safeOtp)}</p>
                   </div>`
                : ''
            }
            <div style="margin-bottom:18px;padding:14px 16px;background:#f8f8fa;border:1px solid #eaecef;border-radius:8px;font-size:13px;">
              <h3 style="margin:0 0 8px;color:#111111;font-size:15px;">পেমেন্ট তথ্য (অ্যাডমিন যাচাই প্রয়োজন)</h3>
              <p style="margin:3px 0;"><strong>পদ্ধতি:</strong> ${escapeHtml(paymentMethodLabel)} (${escapeHtml(paymentChannelLabel)})</p>
              <p style="margin:3px 0;"><strong>অবস্থা:</strong> ${escapeHtml(paymentStatusLabel)}</p>
              <p style="margin:3px 0;"><strong>এখন পরিশোধযোগ্য:</strong> ৳ ${Number(body.payableNow ?? 0).toLocaleString('en-US')} | <strong>ডেলিভারির সময় বাকি:</strong> ৳ ${Number(body.dueOnDelivery ?? 0).toLocaleString('en-US')}</p>
              ${body.paymentSenderNumber ? `<p style="margin:3px 0;"><strong>প্রেরক নম্বর:</strong> ${escapeHtml(body.paymentSenderNumber)}</p>` : ''}
              ${body.paymentTrxId ? `<p style="margin:3px 0;"><strong>TrxID:</strong> ${escapeHtml(body.paymentTrxId)}</p>` : ''}
              ${fullShotUrl ? `<p style="margin:6px 0 0;"><a href="${escapeHtml(fullShotUrl)}" style="color:#e5006d;font-weight:bold;">পেমেন্ট স্ক্রিনশট দেখুন</a></p>` : ''}
            </div>

            <h3 style="margin:0 0 12px;color:#111111;font-size:16px;">ক্রেতার তথ্য</h3>
            <p style="margin:4px 0;"><strong>নাম:</strong> ${escapeHtml(body.customerName)}</p>
            <p style="margin:4px 0;"><strong>ফোন নম্বর:</strong> ${escapeHtml(body.phone)}</p>
            <p style="margin:4px 0;"><strong>অর্ডারের ধরন:</strong> ${escapeHtml(orderTypeLabel)}</p>
            <p style="margin:4px 0;"><strong>লোকেশন / এলাকা:</strong> ${escapeHtml(body.location)}</p>
            <p style="margin:4px 0;"><strong>ঠিকানা:</strong> ${addressBlock}</p>
            ${body.notes ? `<p style="margin:4px 0;"><strong>বিশেষ নোট:</strong> ${escapeHtml(body.notes)}</p>` : ''}

            <h3 style="margin:24px 0 12px;color:#111111;font-size:16px;">অর্ডারকৃত পণ্য</h3>
            <table style="width:100%;border-collapse:collapse;font-size:14px;">
              <thead>
                <tr style="background:#f8f8fa;text-align:left;">
                  <th style="padding:10px;">ছবি</th>
                  <th style="padding:10px;">পণ্য ও রঙ</th>
                  <th style="padding:10px;text-align:center;">পরিমাণ</th>
                  <th style="padding:10px;text-align:right;">মূল্য</th>
                </tr>
              </thead>
              <tbody>${itemsHtml}</tbody>
            </table>

            <div style="margin-top:16px;text-align:right;font-size:15px;">
              <p style="margin:4px 0;">সাবটোটাল: ৳ ${Number(body.subtotal || 0).toLocaleString('en-US')}</p>
              <p style="margin:4px 0;">ডেলিভারি চার্জ: ৳ ${Number(body.deliveryCharge || 0).toLocaleString('en-US')}</p>
              <p style="margin:8px 0 0;font-size:18px;color:#e5006d;"><strong>সর্বমোট মূল্য: ৳ ${Number(body.totalPrice || 0).toLocaleString('en-US')}</strong></p>
            </div>
          </div>
        </div>
      `;

      await transporter.sendMail({
        from: `"FeshoraBD Shop" <${smtpUser}>`,
        to: recipient,
        subject: `নতুন অর্ডার ${body.orderNumber}${safeOtp ? ` [OTP: ${safeOtp}]` : ''} — ${body.customerName} (৳ ${Number(body.totalPrice || 0)})`,
        html,
      });

      res.json({ sent: true, mode: 'smtp', recipient });
    } catch (error) {
      console.error('SMTP email error:', error);
      res.json({ sent: false, mode: 'error', error: 'ইমেইল পাঠাতে ব্যর্থ হয়েছে।' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-hmr-websocket-connect',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              return code.replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* Vite HMR WebSocket disabled */'
              );
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '7d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`FeshoraBD server listening 24/7 on http://0.0.0.0:${PORT}`);
  });

  // Keep connections alive cleanly behind load balancers / reverse proxies
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;

  const gracefulShutdown = (signal: string) => {
    console.log(`Received ${signal}, closing server gracefully...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection (caught to keep 24/7 uptime):', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception (caught to keep 24/7 uptime):', err);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
