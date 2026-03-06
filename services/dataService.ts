
import { db } from './firebaseConfig';
import { collection, addDoc, updateDoc, doc, onSnapshot, query, orderBy, writeBatch } from "firebase/firestore";
import { Product, Sale, Asset, WhatsAppOrder, OrderStatus } from '../types';
import { INITIAL_PRODUCTS, INITIAL_ASSETS, MOCK_SALES, MOCK_WHATSAPP_ORDERS } from '../constants';

// Helper for LocalStorage Events
const dispatchLocalUpdate = (key: string) => {
  window.dispatchEvent(new Event(`local_update_${key}`));
};

const handleFirestoreError = (error: any, context: string, fallback?: () => void) => {
    console.error(`Error en ${context}:`, error);
    if (error.code === 'permission-denied') {
        const msg = `Error de permisos en ${context}: Verifica las Reglas de Firestore. Usando datos locales temporalmente.`;
        console.warn(msg);
        window.dispatchEvent(new CustomEvent('firebase_error', { detail: msg }));
        if (fallback) fallback();
    }
};

const cleanPayload = (data: any) => {
    return Object.entries(data).reduce((acc, [key, value]) => {
        if (value !== undefined) {
            acc[key] = value;
        }
        return acc;
    }, {} as any);
};

export const DataService = {
  // --- PRODUCTS ---
  subscribeProducts: (callback: (products: Product[]) => void) => {
    if (!db) {
        const loadLocal = () => {
            const stored = localStorage.getItem('products');
            callback(stored ? JSON.parse(stored) : INITIAL_PRODUCTS);
        };
        loadLocal();
        window.addEventListener('local_update_products', loadLocal);
        const storageListener = (e: StorageEvent) => { if (e.key === 'products') loadLocal(); };
        window.addEventListener('storage', storageListener);
        return () => {
            window.removeEventListener('local_update_products', loadLocal);
            window.removeEventListener('storage', storageListener);
        };
    }
    return onSnapshot(collection(db, 'products'), (snapshot) => {
      const products: Product[] = [];
      snapshot.forEach((doc) => products.push({ id: doc.id, ...doc.data() } as Product));
      callback(products);
    }, (error) => handleFirestoreError(error, 'Products', () => {
        const stored = localStorage.getItem('products');
        callback(stored ? JSON.parse(stored) : INITIAL_PRODUCTS);
    }));
  },

  addProduct: async (product: Product) => {
    const saveLocal = () => {
        const current = JSON.parse(localStorage.getItem('products') || JSON.stringify(INITIAL_PRODUCTS));
        localStorage.setItem('products', JSON.stringify([...current, product]));
        dispatchLocalUpdate('products');
    };

    if (!db) {
        saveLocal();
        return;
    }
    try {
        const { id, ...data } = product;
        await addDoc(collection(db, 'products'), cleanPayload(data));
    } catch (error) {
        handleFirestoreError(error, 'Add Product', saveLocal);
    }
  },

  updateProduct: async (product: Product) => {
    const saveLocal = () => {
        const current = JSON.parse(localStorage.getItem('products') || '[]');
        const updated = current.map((p: Product) => p.id === product.id ? product : p);
        localStorage.setItem('products', JSON.stringify(updated));
        dispatchLocalUpdate('products');
    };

    if (!db) {
        saveLocal();
        return;
    }
    try {
        const ref = doc(db, 'products', product.id);
        const { id, ...data } = product;
        await updateDoc(ref, cleanPayload(data));
    } catch (error) {
        handleFirestoreError(error, 'Update Product', saveLocal);
    }
  },

  seedProducts: async (): Promise<boolean> => {
      if(!db) return false;
      try {
          const batch = writeBatch(db);
          INITIAL_PRODUCTS.forEach(p => {
              const {id, ...data} = p;
              const ref = doc(db, 'products', id);
              batch.set(ref, cleanPayload(data));
          });
          INITIAL_ASSETS.forEach(a => {
              const {id, ...data} = a;
              const ref = doc(db, 'assets', id);
              batch.set(ref, cleanPayload(data));
          });
          await batch.commit();
          return true;
      } catch (error) {
          console.error("Error al sembrar datos:", error);
          return false;
      }
  },

  // --- SALES ---
  subscribeSales: (callback: (sales: Sale[]) => void) => {
    if (!db) {
        const loadLocal = () => {
            const stored = localStorage.getItem('sales');
            callback(stored ? JSON.parse(stored) : MOCK_SALES);
        };
        loadLocal();
        window.addEventListener('local_update_sales', loadLocal);
        return () => window.removeEventListener('local_update_sales', loadLocal);
    }
    const q = query(collection(db, 'sales'), orderBy('date', 'desc'));
    return onSnapshot(q, (snapshot) => {
      const sales: Sale[] = [];
      snapshot.forEach((doc) => sales.push({ id: doc.id, ...doc.data() } as Sale));
      callback(sales);
    }, (error) => handleFirestoreError(error, 'Sales', () => {
        const stored = localStorage.getItem('sales');
        callback(stored ? JSON.parse(stored) : MOCK_SALES);
    }));
  },

  addSale: async (sale: Sale, products: Product[]) => {
    const saveLocal = () => {
        const currentSales = JSON.parse(localStorage.getItem('sales') || JSON.stringify(MOCK_SALES));
        localStorage.setItem('sales', JSON.stringify([sale, ...currentSales]));
        dispatchLocalUpdate('sales');

        const currentProducts = JSON.parse(localStorage.getItem('products') || JSON.stringify(INITIAL_PRODUCTS));
        const updatedProducts = currentProducts.map((p: Product) => {
            const soldItem = sale.items.find(i => i.id === p.id);
            return soldItem ? { ...p, stock: p.stock - soldItem.quantity } : p;
        });
        localStorage.setItem('products', JSON.stringify(updatedProducts));
        dispatchLocalUpdate('products');
    };

    if (!db) {
        saveLocal();
        return;
    }
    try {
        const { id, ...saleData } = sale;
        await addDoc(collection(db, 'sales'), cleanPayload(saleData));
        products.forEach(p => {
            const soldItem = sale.items.find(i => i.id === p.id || i.name === p.name);
            if (soldItem) {
                 const ref = doc(db, 'products', p.id);
                 updateDoc(ref, { stock: p.stock - soldItem.quantity });
            }
        });
    } catch (error) {
        handleFirestoreError(error, 'Add Sale', saveLocal);
    }
  },

  // --- ASSETS ---
  subscribeAssets: (callback: (assets: Asset[]) => void) => {
    if (!db) {
        const loadLocal = () => {
            const stored = localStorage.getItem('assets');
            callback(stored ? JSON.parse(stored) : INITIAL_ASSETS);
        };
        loadLocal();
        // Added listeners for Assets to ensure they appear
        window.addEventListener('local_update_assets', loadLocal);
        return () => window.removeEventListener('local_update_assets', loadLocal);
    }
    return onSnapshot(collection(db, 'assets'), (snapshot) => {
      const assets: Asset[] = [];
      snapshot.forEach((doc) => assets.push({ id: doc.id, ...doc.data() } as Asset));
      callback(assets);
    }, (error) => handleFirestoreError(error, 'Assets', () => {
        const stored = localStorage.getItem('assets');
        callback(stored ? JSON.parse(stored) : INITIAL_ASSETS);
    }));
  },

  // --- WHATSAPP ORDERS ---
  subscribeWhatsAppOrders: (callback: (orders: WhatsAppOrder[]) => void) => {
    if (!db) {
        const loadLocal = () => {
            const stored = localStorage.getItem('whatsappOrders');
            callback(stored ? JSON.parse(stored) : MOCK_WHATSAPP_ORDERS);
        };
        loadLocal();
        window.addEventListener('local_update_wa', loadLocal);
        return () => window.removeEventListener('local_update_wa', loadLocal);
    }
    const q = query(collection(db, 'whatsapp_orders'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snapshot) => {
      const orders: WhatsAppOrder[] = [];
      snapshot.forEach((doc) => orders.push({ id: doc.id, ...doc.data() } as WhatsAppOrder));
      callback(orders);
    }, (error) => handleFirestoreError(error, 'WhatsApp Orders', () => {
        const stored = localStorage.getItem('whatsappOrders');
        callback(stored ? JSON.parse(stored) : MOCK_WHATSAPP_ORDERS);
    }));
  },

  addWhatsAppOrder: async (order: WhatsAppOrder) => {
      const saveLocal = () => {
          const current = JSON.parse(localStorage.getItem('whatsappOrders') || JSON.stringify(MOCK_WHATSAPP_ORDERS));
          localStorage.setItem('whatsappOrders', JSON.stringify([order, ...current]));
          dispatchLocalUpdate('wa');
      };

      if(!db) {
          saveLocal();
          return;
      }
      try {
          const { id, ...data } = order;
          await addDoc(collection(db, 'whatsapp_orders'), cleanPayload(data));
      } catch (error) {
          handleFirestoreError(error, 'Add WhatsApp Order', saveLocal);
      }
  },

  updateWhatsAppStatus: async (orderId: string, status: OrderStatus) => {
      const saveLocal = () => {
          const current = JSON.parse(localStorage.getItem('whatsappOrders') || JSON.stringify(MOCK_WHATSAPP_ORDERS));
          const updated = current.map((o: WhatsAppOrder) => o.id === orderId ? { ...o, status } : o);
          localStorage.setItem('whatsappOrders', JSON.stringify(updated));
          dispatchLocalUpdate('wa');
      };

      if(!db) {
          saveLocal();
          return;
      }
      try {
          const ref = doc(db, 'whatsapp_orders', orderId);
          await updateDoc(ref, { status });
      } catch (error) {
          handleFirestoreError(error, 'Update WhatsApp Status', saveLocal);
      }
  }
};
