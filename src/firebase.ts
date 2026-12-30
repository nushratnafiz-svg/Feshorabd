import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { Order } from './types';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-ed813ada-0f43-40e5-86fd-9f70833c8f9e';

let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    firestoreDatabaseId
  );
} catch {
  dbInstance = getFirestore(app, firestoreDatabaseId);
}

export const db = dbInstance;
export const auth = getAuth(app);

async function uploadBase64ToImgbb(base64OrDataUrl: string): Promise<string> {
  const apiKey = (import.meta as { env?: Record<string, string> }).env?.VITE_IMGBB_API_KEY;
  if (!apiKey) {
    throw new Error('VITE_IMGBB_API_KEY সেট করা নেই');
  }
  const cleanBase64 = base64OrDataUrl.includes(',')
    ? base64OrDataUrl.split(',')[1]
    : base64OrDataUrl;
  const body = new URLSearchParams({ image: cleanBase64 });
  const res = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    body,
  });
  const data = await res.json();
  const url = data?.data?.url || data?.data?.display_url;
  if (!res.ok || !data?.success || !url) {
    throw new Error('ছবি আপলোড করতে সমস্যা হয়েছে।');
  }
  return String(url);
}

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
];

const googleProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}

// Keep OAuth access token strictly in memory (never in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export function getWorkspaceAccessToken(): string | null {
  return cachedAccessToken;
}

export function subscribeToAuthState(
  onUserChange: (user: User | null, accessToken: string | null) => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
    }
    onUserChange(user, cachedAccessToken);
  });
}

export async function consumeRedirectSignInResult(): Promise<{ user: User; accessToken: string | null } | null> {
  const result = await getRedirectResult(auth);
  if (!result) return null;
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedAccessToken = credential?.accessToken ?? null;
  return { user: result.user, accessToken: cachedAccessToken };
}

export async function signInAdminWithGoogle(): Promise<{ user: User; accessToken: string | null }> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return new Promise(() => {});
    }
    throw err;
  }
}

export async function signInAdminWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

export async function signUpCustomerWithEmail(
  fullName: string,
  email: string,
  password: string
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(result.user, { displayName: fullName });
  return result.user;
}

export async function sendAdminVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function refreshAuthUser(user: User): Promise<boolean> {
  await reload(user);
  await user.getIdToken(true);
  return Boolean(auth.currentUser?.emailVerified);
}

export async function signOutAdmin(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}

export async function uploadAvatarImage(file: File, idToken: string): Promise<string> {
  const reader = new FileReader();
  const base64 = await new Promise<string>((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি'));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/upload-avatar', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      mimeType: file.type,
      data: base64,
    }),
  });
  const json = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !json.url) {
    throw new Error(json.error || 'প্রোফাইল ছবি আপলোড ব্যর্থ হয়েছে।');
  }
  return json.url;
}

export async function uploadPaymentProofImage(file: File): Promise<string> {
  const reader = new FileReader();
  const base64 = await new Promise<string>((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('স্ক্রিনশট পড়া যায়নি'));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/upload-payment-proof', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      mimeType: file.type,
      data: base64,
    }),
  });
  const json = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !json.url) {
    throw new Error(json.error || 'পেমেন্ট স্ক্রিনশট আপলোড ব্যর্থ হয়েছে।');
  }
  return json.url;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

// Google Drive image helpers (authenticated via in-memory Workspace token)
export interface DriveImageFile {
  id: string;
  name: string;
  thumbnailLink?: string;
  webContentLink?: string;
}

export async function listDriveImages(accessToken: string): Promise<DriveImageFile[]> {
  const query = encodeURIComponent("mimeType contains 'image/' and trashed = false");
  const fields = encodeURIComponent('files(id,name,thumbnailLink,webContentLink)');
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&pageSize=18&orderBy=modifiedTime desc`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error('Google Drive থেকে ছবি আনতে ব্যর্থ হয়েছে।');
  }
  const data = (await res.json()) as { files?: DriveImageFile[] };
  return data.files || [];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function escapeHtmlClient(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendOrderEmailViaGmail(
  accessToken: string,
  order: Order,
  pickupAddress: string
): Promise<void> {
  const to = 'jannatarajinu9696@gmail.com';
  const otpPart = order.parcelOtp ? ` [OTP: ${order.parcelOtp}]` : '';
  const subject = `FeshoraBD অর্ডার ${order.orderNumber}${otpPart} — ${order.customerName} (৳ ${order.totalPrice})`;
  const encodedSubject = `=?UTF-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`;

  const itemsRows = order.items
    .map(
      (item) =>
        `<li><strong>${escapeHtmlClient(item.name)}</strong> — রঙ: ${escapeHtmlClient(
          item.colorName
        )}, পরিমাণ: ${item.quantity}, মূল্য: ৳ ${item.price * item.quantity}</li>`
    )
    .join('');

  const otpBlock = order.parcelOtp
    ? `<div style="margin:12px 0;padding:12px 16px;background:#fdf2f7;border:2px dashed #e5006d;border-radius:8px;text-align:center;">
        <div style="font-size:12px;color:#52525b;">পার্সেল OTP কোড</div>
        <div style="font-size:26px;font-weight:bold;letter-spacing:6px;color:#e5006d;">${escapeHtmlClient(order.parcelOtp)}</div>
       </div>`
    : '';

  const htmlBody = `
    <div style="font-family:sans-serif;line-height:1.6;">
      <h2>FeshoraBD — অর্ডার বিবরণী (${escapeHtmlClient(order.orderNumber)})</h2>
      ${otpBlock}
      <div style="margin:12px 0;padding:12px;background:#f8f8fa;border:1px solid #eaecef;border-radius:8px;">
        <p style="margin:2px 0;"><strong>পেমেন্ট পদ্ধতি:</strong> ${
          order.paymentMethod === 'online_full'
            ? 'সম্পূর্ণ অনলাইন পেমেন্ট'
            : 'ক্যাশ অন ডেলিভারি (অগ্রিম ডেলিভারি চার্জ)'
        } (${order.paymentChannel === 'nagad' ? 'Nagad' : order.paymentChannel === 'gateway' ? 'Online Gateway' : 'bKash'})</p>
        <p style="margin:2px 0;"><strong>এখন পরিশোধযোগ্য:</strong> ৳ ${order.payableNow ?? 0} | <strong>ডেলিভারির সময় বাকি:</strong> ৳ ${order.dueOnDelivery ?? 0}</p>
        <p style="margin:2px 0;"><strong>পেমেন্ট অবস্থা:</strong> ${
          order.paymentStatus === 'verified'
            ? 'যাচাইকৃত'
            : order.paymentStatus === 'submitted'
              ? 'প্রমাণ জমা হয়েছে'
              : 'পেমেন্ট অপেক্ষমান'
        }</p>
        ${order.paymentSenderNumber ? `<p style="margin:2px 0;"><strong>প্রেরক নম্বর:</strong> ${escapeHtmlClient(order.paymentSenderNumber)}</p>` : ''}
        ${order.paymentTrxId ? `<p style="margin:2px 0;"><strong>TrxID:</strong> ${escapeHtmlClient(order.paymentTrxId)}</p>` : ''}
      </div>
      <p><strong>ক্রেতার নাম:</strong> ${escapeHtmlClient(order.customerName)}${order.userId ? '' : ' (গেস্ট অর্ডার)'}</p>
      <p><strong>মোবাইল:</strong> ${escapeHtmlClient(order.phone)}</p>
      <p><strong>অর্ডারের ধরন:</strong> ${
        order.orderType === 'pickup' ? 'শপ পিকআপ / বুকিং' : 'হোম ডেলিভারি'
      }</p>
      <p><strong>লোকেশন:</strong> ${escapeHtmlClient(order.location)}</p>
      <p><strong>ঠিকানা:</strong> ${escapeHtmlClient(
        order.orderType === 'pickup' ? pickupAddress : order.address
      )}</p>
      <ul>${itemsRows}</ul>
      <p><strong>মোট মূল্য:</strong> ৳ ${order.totalPrice}</p>
    </div>
  `;

  const mimeMessage = [
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    '',
    htmlBody,
  ].join('\r\n');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: toBase64Url(mimeMessage) }),
  });

  if (!res.ok) {
    throw new Error('Gmail API দিয়ে ইমেইল পাঠাতে সমস্যা হয়েছে।');
  }
}
