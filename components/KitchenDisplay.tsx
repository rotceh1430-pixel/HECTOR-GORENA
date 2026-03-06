
import React, { useEffect, useState } from 'react';
import { KitchenService } from '../services/kitchenService';
import { KitchenOrder } from '../types';
import { INITIAL_TABLES } from '../constants'; // Import secure tables
import { Clock, CheckCircle, Utensils, Flame, ChefHat, QrCode, X, Printer, ExternalLink } from 'lucide-react';

const KitchenDisplay: React.FC = () => {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  // B. La Magia del Tiempo Real (onSnapshot simulation)
  useEffect(() => {
    const unsubscribe = KitchenService.subscribeToOrders((updatedOrders) => {
      setOrders(updatedOrders);
    });
    return () => unsubscribe();
  }, []);

  // C. Lógica de la Interfaz (UI) - Filtro y Clasificación
  const pendingOrders = orders
    .filter(o => o.status === 'PENDING')
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()); // Oldest first for kitchen

  // D. La Acción de Entrega
  const handleMarkDelivered = (id: string) => {
    KitchenService.updateOrderStatus(id, 'DELIVERED');
  };

  const formatTime = (isoString: string) => {
    return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getElapsedMinutes = (isoString: string) => {
    const diff = Date.now() - new Date(isoString).getTime();
    return Math.floor(diff / 60000);
  };

  // GENERACIÓN DE QRs SEGUROS (Coincide con MenuManager)
  const generateQrUrl = (locationId: string) => {
      const baseUrl = window.location.origin + window.location.pathname;
      const params = `?view=customer&location_id=${locationId}`;
      return `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(baseUrl + params)}`;
  };

  const openTableLink = (locationId: string) => {
      const url = `${window.location.origin}${window.location.pathname}?view=customer&location_id=${locationId}`;
      window.open(url, '_blank');
  };

  return (
    <div className="h-full bg-gray-100 p-4 overflow-hidden flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
          <ChefHat className="w-8 h-8 text-coffee-600" />
          Pedidos de Mesa
        </h2>
        <div className="flex items-center gap-4">
            <button 
                onClick={() => setIsQrModalOpen(true)}
                className="bg-coffee-600 hover:bg-coffee-700 text-white px-4 py-2 rounded-lg font-bold shadow-sm flex items-center gap-2 transition-colors"
            >
                <QrCode className="w-5 h-5" /> Ver QRs de Mesas
            </button>
            <div className="text-sm text-gray-500 flex gap-4 border-l pl-4 border-gray-300">
                <span className="flex items-center gap-2"><div className="w-3 h-3 bg-white border border-red-500 rounded-full"></div> Pendientes: {pendingOrders.length}</span>
            </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        {/* PENDING ORDERS GRID */}
        <div className="h-full flex flex-col bg-white/50 rounded-2xl border border-gray-200 overflow-hidden shadow-inner">
          <div className="bg-coffee-50 p-4 border-b border-coffee-100 flex justify-between items-center">
            <h3 className="font-bold text-coffee-900 text-lg flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-500 animate-pulse" /> PEDIDOS PENDIENTES
            </h3>
            <span className="bg-coffee-600 text-white px-4 py-1 rounded-full text-sm font-black shadow-sm">
                {pendingOrders.length} ACTIVOS
            </span>
          </div>
          
          <div className="flex-1 overflow-y-auto p-6">
            {pendingOrders.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-400 opacity-50">
                    <Utensils className="w-20 h-20 mb-4" />
                    <p className="text-xl font-medium">No hay pedidos pendientes</p>
                    <p className="text-sm">¡Buen trabajo! La cocina está al día.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {pendingOrders.map(order => {
                        const mins = getElapsedMinutes(order.timestamp);
                        const isUrgent = mins > 15;
                        return (
                            <div key={order.id} className={`flex flex-col bg-white rounded-2xl shadow-lg border-2 ${isUrgent ? 'border-red-500 ring-4 ring-red-50' : 'border-gray-100'} overflow-hidden transform transition-all hover:scale-[1.02]`}>
                                <div className={`${isUrgent ? 'bg-red-500 text-white' : 'bg-gray-800 text-white'} p-4 flex justify-between items-center`}>
                                    <div>
                                        <h4 className="font-black text-2xl leading-none">{order.tableId}</h4>
                                        <p className={`text-[10px] uppercase font-bold mt-1 ${isUrgent ? 'text-red-100' : 'text-gray-400'}`}>#{order.id.substring(0,6)}</p>
                                    </div>
                                    <div className="text-right">
                                        <div className="flex items-center justify-end gap-1 font-mono text-sm font-bold">
                                            <Clock className="w-4 h-4" /> {formatTime(order.timestamp)}
                                        </div>
                                        <div className={`text-xs font-black mt-1 px-2 py-0.5 rounded ${isUrgent ? 'bg-white text-red-600' : 'bg-coffee-500 text-white'}`}>
                                            {mins} MIN
                                        </div>
                                    </div>
                                </div>
    
                                <div className="flex-1 p-4">
                                    <ul className="space-y-3">
                                        {order.items.map((item, i) => (
                                            <li key={i} className="flex items-start gap-3 text-gray-800 font-bold text-lg leading-tight">
                                                <span className="bg-gray-100 text-gray-900 w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border border-gray-200">
                                                    {item.quantity}
                                                </span>
                                                <span className="pt-0.5">{item.name}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
    
                                <div className="p-4 bg-gray-50 border-t border-gray-100">
                                    <button 
                                        onClick={() => handleMarkDelivered(order.id)}
                                        className="w-full bg-green-600 hover:bg-green-700 active:bg-green-800 text-white font-black py-4 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 text-lg uppercase tracking-wider"
                                    >
                                        <CheckCircle className="w-6 h-6" /> LISTO
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
          </div>
        </div>
      </div>

      {/* --- MODAL QRs DE MESAS --- */}
      {isQrModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white rounded-2xl w-full max-w-5xl p-8 shadow-2xl relative my-8">
                <button 
                    onClick={() => setIsQrModalOpen(false)} 
                    className="absolute top-6 right-6 text-gray-400 hover:text-gray-600 hover:bg-gray-100 p-2 rounded-full transition-all"
                >
                    <X className="w-6 h-6" />
                </button>
                
                <div className="mb-8 text-center">
                    <h3 className="text-2xl font-bold text-gray-900 flex items-center justify-center gap-2">
                        <QrCode className="w-8 h-8 text-coffee-600" />
                        Códigos QR por Mesa (Sistema Seguro)
                    </h3>
                    <p className="text-gray-500 mt-2">
                        Estos códigos utilizan el sistema de seguridad actualizado. Reemplaza los códigos antiguos con estos nuevos.
                    </p>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {INITIAL_TABLES.map(table => (
                        <div key={table.id} className="bg-gray-50 border border-gray-200 rounded-xl p-4 flex flex-col items-center shadow-sm hover:shadow-md transition-shadow">
                            <div className="bg-white p-2 rounded-lg border border-gray-100 mb-4">
                                <img 
                                    src={generateQrUrl(table.id)} 
                                    alt={`QR ${table.label}`}
                                    className="w-32 h-32"
                                />
                            </div>
                            <h4 className="text-lg font-bold text-coffee-800 mb-1">{table.label}</h4>
                            <button 
                                onClick={() => openTableLink(table.id)}
                                className="text-sm text-coffee-600 hover:text-coffee-800 hover:underline flex items-center gap-1 mt-2"
                            >
                                <ExternalLink className="w-3 h-3" /> Probar enlace
                            </button>
                        </div>
                    ))}
                </div>

                <div className="mt-8 flex justify-center border-t border-gray-100 pt-6">
                    <button 
                        onClick={() => window.print()} 
                        className="bg-gray-900 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-gray-800 transition-colors shadow-lg"
                    >
                        <Printer className="w-5 h-5" /> Imprimir esta página
                    </button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default KitchenDisplay;
