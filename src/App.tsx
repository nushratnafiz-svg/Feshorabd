import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { AuthGate } from './components/AuthGate';
import { BottomTabBar } from './components/BottomTabBar';
import { CartDeliveryPage } from './components/CartDeliveryPage';
import { CartDrawer } from './components/CartDrawer';
import { ChatPage } from './components/ChatPage';
import { CheckoutModal } from './components/CheckoutModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroShowcase } from './components/HeroShowcase';
import { ProductDetailPage } from './components/ProductDetailPage';
import { ProductGrid } from './components/ProductGrid';
import { ProfileModal } from './components/ProfileModal';
import {
  DEFAULT_SHOP_SETTINGS,
  isAdminEmail,
  normalizeShopSettings,
} from './data/starterCatalog';
import {
  db,
  handleFirestoreError,
  OperationType,
  refreshAuthUser,
  subscribeToAuthState,
} from './firebase';
import {
  CartItem,
  Order,
  Product,
  ProductColor,
  Promotion,
  Review,
  ShopSettings,
  SortOption,
  SpaTab,
  UserProfile,
  Variety,
} from './types';

function StorefrontApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authEmailVerified, setAuthEmailVerified] = useState(false);
  const [hasAdminRoleDoc, setHasAdminRoleDoc] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [isGuest, setIsGuest] = useState<boolean>(true);
  const [authPromptOpen, setAuthPromptOpen] = useState<boolean>(false);
  const [guestOrders, setGuestOrders] = useState<Order[]>(() => {
    try {
      const saved = window.localStorage.getItem('feshora_guest_orders');
      if (saved) {
        const parsed = JSON.parse(saved) as Order[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore malformed storage
    }
    return [];
  });

  const [spaTab, setSpaTab] = useState<SpaTab>('home');
  const [adminViewOpen, setAdminViewOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [hasUnreadChat, setHasUnreadChat] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [varieties, setVarieties] = useState<Variety[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);

  // Storefront filters & UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVariety, setSelectedVariety] = useState('সবগুলো');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartHydratedForKey, setCartHydratedForKey] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [directBuyItems, setDirectBuyItems] = useState<CartItem[] | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const isAdmin = Boolean(
    user &&
      (user.emailVerified === true || authEmailVerified) &&
      (isAdminEmail(user.email) || hasAdminRoleDoc)
  );

  // Track online/offline network status so app recovers gracefully
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Load persisted shopping cart per user or guest session
  const activeCartKey = user
    ? `feshora_cart_${user.uid}`
    : isGuest
      ? 'feshora_cart_guest'
      : null;

  useEffect(() => {
    if (!activeCartKey) {
      setCartItems([]);
      setCartHydratedForKey(null);
      return;
    }
    try {
      const saved = window.localStorage.getItem(activeCartKey);
      if (saved) {
        const parsed = JSON.parse(saved) as CartItem[];
        setCartItems(Array.isArray(parsed) ? parsed : []);
      } else {
        setCartItems([]);
      }
    } catch {
      setCartItems([]);
    } finally {
      setCartHydratedForKey(activeCartKey);
    }
  }, [activeCartKey]);

  useEffect(() => {
    if (!activeCartKey || cartHydratedForKey !== activeCartKey) return;
    try {
      window.localStorage.setItem(activeCartKey, JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota issues
    }
  }, [activeCartKey, cartHydratedForKey, cartItems]);

  // Listen to Firebase Auth state and load user's profile
  useEffect(() => {
    const unsubscribe = subscribeToAuthState((nextUser, nextToken) => {
      setUser(nextUser);
      setAuthEmailVerified(Boolean(nextUser?.emailVerified));
      setAccessToken(nextToken);
      setAuthReady(true);
      if (nextUser) {
        setIsGuest(false);
        setAuthPromptOpen(false);
      } else {
        setIsGuest(true);
        setUserProfile(null);
        setHasAdminRoleDoc(false);
        setProfileModalOpen(false);
        setHasUnreadChat(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user || !(user.emailVerified || authEmailVerified) || isAdminEmail(user.email)) {
      setHasAdminRoleDoc(false);
      return;
    }
    let active = true;
    getDoc(doc(db, 'admins', user.uid))
      .then((snap) => {
        if (!active) return;
        setHasAdminRoleDoc(snap.exists() && snap.data()?.role === 'admin');
      })
      .catch(() => {
        if (active) setHasAdminRoleDoc(false);
      });
    return () => {
      active = false;
    };
  }, [user, authEmailVerified]);

  const handleRefreshAuthState = useCallback(async (): Promise<boolean> => {
    if (!user) return false;
    const verified = await refreshAuthUser(user);
    setAuthEmailVerified(verified);
    return verified;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setProfileLoading(true);
    getDoc(doc(db, 'users', user.uid))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        } else {
          setUserProfile((prev) => (prev?.uid === user.uid ? prev : null));
        }
      })
      .catch((error) => {
        if (!active) return;
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  // Listen for unread admin replies on customer's chat thread
  useEffect(() => {
    if (!user || !userProfile) return;
    const unsubscribe = onSnapshot(
      doc(db, 'chats', user.uid),
      (snap) => {
        if (snap.exists()) {
          setHasUnreadChat(Boolean(snap.data()?.unreadByCustomer));
        } else {
          setHasUnreadChat(false);
        }
      },
      () => {
        setHasUnreadChat(false);
      }
    );
    return unsubscribe;
  }, [user, userProfile]);

  const loadStorefrontData = useCallback(async () => {
    try {
      const [prodSnap, varSnap, promoSnap, revSnap, setSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'varieties'), orderBy('sortOrder', 'asc'), limit(30))),
        getDocs(query(collection(db, 'promotions'), orderBy('createdAt', 'desc'), limit(20))),
        getDocs(query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(60))),
        getDoc(doc(db, 'settings', 'main')),
      ]);

      const dbProducts = prodSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Product, 'id'>),
      }));
      const dbVarieties = varSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Variety, 'id'>),
      }));
      const dbPromos = promoSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Promotion, 'id'>),
      }));
      const dbReviews = revSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Review, 'id'>),
      }));

      setProducts(dbProducts);
      setVarieties(dbVarieties);
      setPromotions(dbPromos);
      setReviews(dbReviews);
      if (setSnap.exists()) {
        setSettings(normalizeShopSettings(setSnap.data() as Partial<ShopSettings>));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'products');
    }
  }, []);

  // 24/7 Live Real-Time Storefront Sync (automatically reflects Admin updates for users & guests)
  useEffect(() => {
    if (!(user && userProfile) && !isGuest) return;

    const unsubProducts = onSnapshot(
      query(collection(db, 'products'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        const dbProducts = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }));
        setProducts(dbProducts);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'products')
    );

    const unsubVarieties = onSnapshot(
      query(collection(db, 'varieties'), orderBy('sortOrder', 'asc'), limit(30)),
      (snap) => {
        const dbVarieties = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Variety, 'id'>),
        }));
        setVarieties(dbVarieties);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'varieties')
    );

    const unsubPromos = onSnapshot(
      query(collection(db, 'promotions'), orderBy('createdAt', 'desc'), limit(20)),
      (snap) => {
        const dbPromos = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Promotion, 'id'>),
        }));
        setPromotions(dbPromos);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'promotions')
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        const dbReviews = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Review, 'id'>),
        }));
        setReviews(dbReviews);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'reviews')
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'main'),
      (snap) => {
        if (snap.exists()) {
          setSettings(normalizeShopSettings(snap.data() as Partial<ShopSettings>));
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'settings/main')
    );

    return () => {
      unsubProducts();
      unsubVarieties();
      unsubPromos();
      unsubReviews();
      unsubSettings();
    };
  }, [user, userProfile, isGuest]);

  // Sync URL hash for full-screen product page & dedicated #admin workspace
  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash;
      if (hash === '#admin') {
        setSelectedProductId(null);
        setAdminViewOpen(true);
        return;
      }
      if (hash.startsWith('#product=')) {
        const id = decodeURIComponent(hash.slice('#product='.length));
        if (id) {
          setSelectedProductId(id);
          setAdminViewOpen(false);
          return;
        }
      }
      setSelectedProductId(null);
      setAdminViewOpen(false);
    };

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const clearHash = () => {
    if (window.location.hash) {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
    }
    setSelectedProductId(null);
  };

  const handleOpenAdminWorkspace = () => {
    setSelectedProductId(null);
    setAdminViewOpen(true);
    window.location.hash = 'admin';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExitAdminWorkspace = () => {
    clearHash();
    setAdminViewOpen(false);
    setSpaTab('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenProductPage = (product: Product) => {
    setAdminViewOpen(false);
    setSelectedProductId(product.id);
    window.location.hash = `product=${encodeURIComponent(product.id)}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectSpaTab = (tab: SpaTab) => {
    clearHash();
    setAdminViewOpen(false);
    setSpaTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleContinueAsGuest = () => {
    setIsGuest(true);
    setAuthPromptOpen(false);
    setSpaTab('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRequestLogin = () => {
    setAuthPromptOpen(true);
    clearHash();
    setAdminViewOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = (product: Product, color: ProductColor, quantity = 1) => {
    setCartItems((prev) => {
      const idx = prev.findIndex(
        (item) =>
          item.product.id === product.id && item.selectedColor.name === color.name
      );
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: Math.min(20, updated[idx].quantity + quantity),
        };
        return updated;
      }
      return [...prev, { product, selectedColor: color, quantity }];
    });
    showToast(`"${product.name}" ব্যাগে যোগ হয়েছে`);
  };

  const handleBuyNow = (product: Product, color: ProductColor, quantity: number) => {
    setDirectBuyItems([{ product, selectedColor: color, quantity }]);
    setCheckoutOpen(true);
  };

  const handleUpdateCartQuantity = (
    productId: string,
    colorName: string,
    delta: number
  ) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (
            item.product.id === productId &&
            item.selectedColor.name === colorName
          ) {
            return { ...item, quantity: Math.max(0, Math.min(20, item.quantity + delta)) };
          }
          return item;
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (productId: string, colorName: string) => {
    setCartItems((prev) =>
      prev.filter(
        (item) =>
          !(item.product.id === productId && item.selectedColor.name === colorName)
      )
    );
  };

  const handleReviewLiked = (reviewId: string) => {
    setReviews((prev) =>
      prev.map((r) =>
        r.id === reviewId ? { ...r, likesCount: (r.likesCount || 0) + 1 } : r
      )
    );
  };

  const latestProducts = useMemo(() => {
    const news = products.filter((p) => p.isNew || p.isFeatured);
    return news.length > 0 ? news : products.slice(0, 4);
  }, [products]);

  const totalCartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const checkoutItems = directBuyItems ?? cartItems;

  // Loading state while auth & profile initialize
  if (!authReady || (user && profileLoading && !userProfile)) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center px-4">
        <div className="text-center space-y-2">
          <p className="font-display text-xl font-bold text-[#111111]">
            Feshora<span className="text-[#E5006D]">BD</span>
          </p>
          <p className="text-xs text-[#52525B]">লোড হচ্ছে...</p>
        </div>
      </div>
    );
  }

  // Separate Dedicated Full-Screen Admin Workspace (accessible directly via #admin)
  if (adminViewOpen) {
    return (
      <AdminPanel
        user={user}
        accessToken={accessToken}
        isAdmin={isAdmin}
        products={products}
        varieties={varieties}
        promotions={promotions}
        settings={settings}
        onRefreshCatalog={loadStorefrontData}
        onRefreshAuth={handleRefreshAuthState}
        onBackToStore={handleExitAdminWorkspace}
      />
    );
  }

  // On-demand Login / Sign-Up Gate (never blocks first-time guest visits)
  if ((user && !userProfile) || (authPromptOpen && !user)) {
    return (
      <AuthGate
        user={user}
        needsProfileCompletion={Boolean(user && !userProfile)}
        onProfileReady={(savedProfile) => {
          setUserProfile(savedProfile);
          setIsGuest(false);
          setAuthPromptOpen(false);
          setSpaTab('home');
        }}
        onContinueAsGuest={handleContinueAsGuest}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111]">
      <Header
        profile={userProfile}
        isAdmin={isAdmin}
        onGoHome={() => handleSelectSpaTab('home')}
        onOpenProfile={() => setProfileModalOpen(true)}
        onOpenAdmin={handleOpenAdminWorkspace}
        onRequestLogin={handleRequestLogin}
      />

      <main className="flex-1 pb-20">
        {selectedProduct ? (
          <ProductDetailPage
            product={selectedProduct}
            allProducts={products}
            reviews={reviews}
            settings={settings}
            onBack={() => handleSelectSpaTab('products')}
            onSelectProduct={handleOpenProductPage}
            onAddToCart={(p, color, qty) => {
              handleAddToCart(p, color, qty);
              setCartOpen(true);
            }}
            onBuyNow={handleBuyNow}
            onReviewAdded={(newReview) => setReviews((prev) => [newReview, ...prev])}
            onReviewLiked={handleReviewLiked}
          />
        ) : spaTab === 'chat' ? (
          <ChatPage
            user={user}
            profile={userProfile}
            onRequestLogin={handleRequestLogin}
          />
        ) : spaTab === 'cart_delivery' ? (
          <CartDeliveryPage
            user={user}
            guestOrders={guestOrders}
            items={cartItems}
            settings={settings}
            onUpdateQuantity={handleUpdateCartQuantity}
            onRemoveItem={handleRemoveCartItem}
            onProceedToCheckout={() => {
              setDirectBuyItems(null);
              setCheckoutOpen(true);
            }}
            onExploreProducts={() => handleSelectSpaTab('products')}
            onRequestLogin={handleRequestLogin}
          />
        ) : spaTab === 'products' ? (
          <ProductGrid
            products={products}
            varieties={varieties}
            reviews={reviews}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedVariety={selectedVariety}
            onVarietyChange={setSelectedVariety}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onSelectProduct={handleOpenProductPage}
            onQuickAddToCart={(p, color) => handleAddToCart(p, color, 1)}
            onDirectBuy={(p, color) => handleBuyNow(p, color, 1)}
          />
        ) : (
          /* Home Tab: Showcase + Featured Catalog */
          <>
            <HeroShowcase
              promotions={promotions}
              latestProducts={latestProducts}
              settings={settings}
              onSelectProduct={handleOpenProductPage}
              onExploreCatalog={() => handleSelectSpaTab('products')}
            />
            <ProductGrid
              products={products}
              varieties={varieties}
              reviews={reviews}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedVariety={selectedVariety}
              onVarietyChange={setSelectedVariety}
              sortBy={sortBy}
              onSortChange={setSortBy}
              onSelectProduct={handleOpenProductPage}
              onQuickAddToCart={(p, color) => handleAddToCart(p, color, 1)}
              onDirectBuy={(p, color) => handleBuyNow(p, color, 1)}
            />
          </>
        )}
      </main>

      {spaTab === 'home' && !selectedProduct && (
        <Footer
          settings={settings}
          isAdmin={isAdmin}
          onOpenAdmin={handleOpenAdminWorkspace}
        />
      )}

      {/* Bottom 4-Icon SPA Navigation Bar */}
      <BottomTabBar
        activeTab={spaTab}
        cartCount={totalCartCount}
        hasUnreadChat={hasUnreadChat}
        onSelectTab={handleSelectSpaTab}
      />

      {/* Top-Right Profile Modal (authenticated users only) */}
      {user && userProfile && (
        <ProfileModal
          isOpen={profileModalOpen}
          user={user}
          profile={userProfile}
          isAdmin={isAdmin}
          settings={settings}
          onClose={() => setProfileModalOpen(false)}
          onProfileUpdated={(updated) => setUserProfile(updated)}
          onOpenAdmin={handleOpenAdminWorkspace}
        />
      )}

      {/* Shopping Bag Drawer (from quick cart actions) */}
      <CartDrawer
        isOpen={cartOpen}
        items={cartItems}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setDirectBuyItems(null);
          setCheckoutOpen(true);
        }}
      />

      {/* Checkout & Order Confirmation Modal */}
      <CheckoutModal
        isOpen={checkoutOpen}
        items={checkoutItems}
        settings={settings}
        userId={user?.uid}
        userProfile={userProfile}
        isGuest={!user}
        onClose={() => {
          setCheckoutOpen(false);
          setDirectBuyItems(null);
        }}
        onOrderCompleted={(completedOrder) => {
          if (!user) {
            setGuestOrders((prev) => {
              const next = [completedOrder, ...prev].slice(0, 30);
              try {
                window.localStorage.setItem(
                  'feshora_guest_orders',
                  JSON.stringify(next)
                );
              } catch {
                // Ignore storage quota error
              }
              return next;
            });
          }
          if (!directBuyItems) {
            setCartItems([]);
          }
        }}
      />

      {/* Non-intrusive Offline Banner (shown only if internet drops) */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-16 left-4 z-50 px-3.5 py-2 text-xs font-semibold bg-amber-600 text-white rounded-xl shadow-lg"
        >
          ইন্টারনেট সংযোগ বিচ্ছিন্ন — সংযোগ ফিরলে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে
        </div>
      )}

      {/* Lightweight Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-16 right-4 z-50 px-4 py-2.5 text-sm font-medium bg-[#111111] text-white rounded-xl shadow-lg border border-white/10"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StorefrontApp />
    </ErrorBoundary>
  );
}
