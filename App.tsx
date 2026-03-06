
import React, { useState, useEffect } from 'react';
import Login from './components/Login';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import POS from './components/POS';
import Inventory from './components/Inventory';
import Assets from './components/Assets';
import WhatsAppOrders from './components/WhatsAppOrders';
import KitchenDisplay from './components/KitchenDisplay';
import CustomerMenu from './components/CustomerMenu';
import MenuManager from './components/MenuManager'; // Import new component
import { User, Product, Asset, Sale, Role, WhatsAppOrder, OrderStatus } from './types';
import { DataService } from './services/dataService';
import { db, auth } from './services/firebaseConfig';
import { INITIAL_TABLES, MOCK_USERS } from './constants';
import { ShieldAlert } from 'lucide-react';
import { onAuthStateChanged, signOut } from 'firebase/auth';

const App: React.FC = () => {
  // --- SESSION STATE ---
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('currentUser');
    return saved ? JSON.parse(saved) : null;
  });

  const [currentView, setCurrentView] = useState<string>(() => {
    return localStorage.getItem('currentView') || 'dashboard';
  });

  // --- DATA STATE ---
  const [products, setProducts] = useState<Product[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [whatsappOrders, setWhatsappOrders] = useState<WhatsAppOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);

  // --- SECURE CUSTOMER MODE CHECK ---
  const [isCustomerMode, setIsCustomerMode] = useState(false);
  const [customerLocationId, setCustomerLocationId] = useState('');
  const [customerTableLabel, setCustomerTableLabel] = useState('');
  const [locationError, setLocationError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    
    const locId = params.get('location_id');
    const view = params.get('view');
    const oldTableParam = params.get('table'); // Backwards compatibility handling

    if (view === 'customer') {
        setIsCustomerMode(true);
        
        if (locId) {
            // 1. Secure Flow (New UUIDs)
            const validLocation = INITIAL_TABLES.find(t => t.id === locId);
            if (validLocation) {
                setCustomerLocationId(validLocation.id);
                setCustomerTableLabel(validLocation.label);
            } else {
                // Invalid UUID
                setLocationError("Código de ubicación inválido o expirado.");
            }
        } else if (oldTableParam) {
             // 2. Legacy/Simple Flow (Old QRs or Manual Entry)
             if (oldTableParam === 'DELIVERY') {
                 setCustomerLocationId('DELIVERY');
                 setCustomerTableLabel('Pedido Delivery');
             } else {
                 // Map simple numbers "1" to "Mesa 1" for compatibility
                 setCustomerLocationId(`legacy-${oldTableParam}`);
                 setCustomerTableLabel(`Mesa ${oldTableParam}`);
             }
        } else {
            // 3. No Location Data
            setLocationError("No se detectó información de ubicación. Por favor escanee el código QR de su mesa nuevamente.");
        }
    }
  }, []);

  // --- FIREBASE SUBSCRIPTIONS ---
  useEffect(() => {
    // 1. Auth Listener
    let unsubAuth = () => {};
    if (auth) {
      unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
        if (firebaseUser) {
          // Si el usuario está en Firebase, buscamos su rol en MOCK_USERS
          const user = MOCK_USERS.find(u => u.email.toLowerCase() === firebaseUser.email?.toLowerCase());
          if (user) {
            setCurrentUser(user);
          }
        } else {
          // Si no hay usuario en Firebase y no estamos en modo offline, deslogueamos
          if (db) {
            setCurrentUser(null);
          }
        }
      });
    }

    const handleFirebaseError = (e: any) => {
        setFirebaseError(e.detail);
    };
    window.addEventListener('firebase_error', handleFirebaseError);

    const unsubProducts = DataService.subscribeProducts(setProducts);
    const unsubSales = DataService.subscribeSales(setSales);
    const unsubAssets = DataService.subscribeAssets(setAssets);
    const unsubWA = DataService.subscribeWhatsAppOrders(setWhatsappOrders);

    setLoading(false);

    return () => {
      unsubAuth();
      unsubProducts();
      unsubSales();
      unsubAssets();
      unsubWA();
      window.removeEventListener('firebase_error', handleFirebaseError);
    };
  }, []);

  // --- PERSISTENCE ---
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('currentUser', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('currentUser');
    }
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('currentView', currentView);
  }, [currentView]);

  // --- HANDLERS ---
  const handleLogin = (user: User) => {
    setCurrentUser(user);
    if (user.role === Role.ADMIN) setCurrentView('dashboard');
    else if (user.role === Role.CAJERO) setCurrentView('pos');
    else if (user.role === Role.ALMACEN) setCurrentView('inventory');
  };

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
    }
    setCurrentUser(null);
    localStorage.removeItem('currentView');
  };

  const handleSystemUpdate = async () => {
    if (!db) {
        alert("Modo Offline: No hay conexión a base de datos en la nube.");
        return;
    }
    if (products.length === 0) {
        const confirm = window.confirm("La base de datos está vacía. ¿Cargar datos de ejemplo?");
        if(confirm) await DataService.seedProducts();
    } else {
        alert("✅ El sistema está conectado a la nube y sincronizado.");
    }
  };

  const handleExportData = () => {
    const data = { timestamp: new Date().toISOString(), products, sales, assets, whatsappOrders };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `control_alfajores_cloud_backup.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportData = (jsonData: string) => {
     alert("La importación masiva está deshabilitada en modo Cloud.");
  };

  const handleCompleteSale = (newSale: Sale) => DataService.addSale(newSale, products);
  const handleAddWhatsAppOrder = (order: WhatsAppOrder) => DataService.addWhatsAppOrder(order);
  const handleUpdateWhatsAppStatus = (orderId: string, status: OrderStatus) => DataService.updateWhatsAppStatus(orderId, status);
  
  const handleFinalizeWhatsAppOrder = (order: WhatsAppOrder) => {
    const newSale: Sale = {
      id: Math.random().toString(36).substr(2, 9),
      date: new Date().toISOString(),
      items: order.items,
      total: order.total,
      paymentMethod: 'Efectivo', 
      cashierName: currentUser?.name || 'Sistema WA',
      customerName: order.customerName,
      documentType: 'RECIBO'
    };
    DataService.addSale(newSale, products);
    DataService.updateWhatsAppStatus(order.id, 'ENTREGADO');
    alert(`Pedido de ${order.customerName} registrado y sincronizado.`);
  };

  const handleUpdateProduct = (updatedProduct: Product) => DataService.updateProduct(updatedProduct);
  const handleAddProduct = (newProduct: Product) => DataService.addProduct(newProduct);

  // --- RENDER ---

  if (isCustomerMode) {
    if (locationError) {
        return (
            <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-8 text-center">
                <ShieldAlert className="w-16 h-16 text-red-500 mb-4" />
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Error de Enlace</h2>
                <p className="text-gray-600 mb-6 max-w-xs mx-auto">{locationError}</p>
                <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 text-sm text-gray-500">
                    <p>Intente escanear nuevamente el código QR de su mesa.</p>
                </div>
            </div>
        );
    }
    return (
        <CustomerMenu 
            products={products} 
            tableId={customerTableLabel} 
            locationId={customerLocationId} 
        />
    );
  }

  if (!currentUser) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <Layout 
      currentUser={currentUser} 
      currentView={currentView} 
      onChangeView={setCurrentView} 
      onLogout={handleLogout}
    >
      <div className="flex flex-col">
        {!db && (
            <div className="bg-red-500 text-white p-2 text-center text-sm font-bold animate-pulse">
                ⚠️ MODO DEMO: Configura firebaseConfig.ts para activar la base de datos real.
            </div>
        )}
        {firebaseError && (
            <div className="bg-orange-500 text-white p-2 text-center text-sm font-bold flex justify-center items-center gap-2">
                <span>⚠️ {firebaseError}</span>
                <button onClick={() => setFirebaseError(null)} className="underline opacity-80 hover:opacity-100">Cerrar</button>
            </div>
        )}
      </div>

      {currentView === 'dashboard' && currentUser.role === Role.ADMIN && (
        <Dashboard sales={sales} products={products} onSystemUpdate={handleSystemUpdate} />
      )}
      
      {currentView === 'pos' && (currentUser.role === Role.ADMIN || currentUser.role === Role.CAJERO) && (
        <POS 
          products={products} 
          currentUser={currentUser} 
          onCompleteSale={handleCompleteSale}
          onAddProduct={handleAddProduct}
          onUpdateProduct={handleUpdateProduct}
          onExportData={handleExportData}
          onImportData={handleImportData}
        />
      )}
      
      {currentView === 'menu_manager' && (currentUser.role === Role.ADMIN || currentUser.role === Role.ALMACEN) && (
        <MenuManager products={products} onUpdateProduct={handleUpdateProduct} onAddProduct={handleAddProduct} />
      )}

      {currentView === 'kitchen' && (currentUser.role === Role.ADMIN || currentUser.role === Role.CAJERO) && (
        <KitchenDisplay />
      )}

      {currentView === 'whatsapp' && (
        <WhatsAppOrders 
          products={products}
          orders={whatsappOrders}
          onAddOrder={handleAddWhatsAppOrder}
          onUpdateStatus={handleUpdateWhatsAppStatus}
          onFinalizeOrder={handleFinalizeWhatsAppOrder}
        />
      )}

      {currentView === 'inventory' && (
        <Inventory 
          products={products} 
          currentUser={currentUser}
          onUpdateProduct={handleUpdateProduct}
          onAddProduct={handleAddProduct}
        />
      )}

      {currentView === 'assets' && (currentUser.role === Role.ADMIN || currentUser.role === Role.ALMACEN) && (
        <Assets assets={assets} currentUser={currentUser} />
      )}
    </Layout>
  );
};

export default App;
