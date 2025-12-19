
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { generateTimeSlots, formatDateKey, formatVND, cn, getStartOfWeek, getStartOfMonth } from './utils';
import { Booking, Court as CourtType, TimeSlot, Product, BankConfig } from './types';
import { Court } from './Court';
import { BookingModal } from './BookingModal';
import { BookingDetailModal } from './BookingDetailModal';
import { ProductModal } from './ProductModal';
import { Trash2, Trophy, ChevronLeft, ChevronRight, BarChart3, ShoppingBag, Plus, Calendar as CalendarIcon, Play, X, ShieldCheck, RefreshCw, Key, Landmark, Activity, TrendingUp, PieChart, Link2 } from 'lucide-react';

const COURTS: CourtType[] = [
  { id: 1, name: 'Sân Số 1 (VIP)' },
  { id: 2, name: 'Sân Số 2 (Standard)' },
];

const DEFAULT_PRODUCTS: Product[] = [
  { id: '1', name: 'Nước suối Aquafina', price: 10000, costPrice: 5000 },
  { id: '2', name: 'Revive Chanh Muối', price: 15000, costPrice: 8000 },
  { id: '3', name: 'Sting Dâu', price: 15000, costPrice: 8000 },
  { id: '4', name: 'Trà xanh không độ', price: 15000, costPrice: 8000 },
  { id: '5', name: 'Cầu Hải Yến (Quả)', price: 20000, costPrice: 15000 },
];

const VIET_BANKS = [
  { id: 'vcb', name: 'Vietcombank' },
  { id: 'mbb', name: 'MB Bank' },
  { id: 'tcb', name: 'Techcombank' },
  { id: 'bidv', name: 'BIDV' },
  { id: 'ctg', name: 'VietinBank' },
  { id: 'acb', name: 'ACB' },
  { id: 'tpb', name: 'TPBank' },
  { id: 'vpb', name: 'VPBank' },
  { id: 'agribank', name: 'Agribank' },
];

const TIME_SLOTS = generateTimeSlots(6, 22);
const PRICE_PER_HOUR = 60000;
const SYNC_API_BASE = 'https://kvdb.io/S3VzV1p4Z2h4Z2h4Z2h4/bad_v2_';

const App: React.FC = () => {
  // --- States ---
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [bookings, setBookings] = useState<Booking[]>(() => {
    const saved = localStorage.getItem('badminton-bookings');
    return saved ? JSON.parse(saved) : [];
  });
  const [products, setProducts] = useState<Product[]>(() => {
    const saved = localStorage.getItem('badminton-products');
    return saved ? JSON.parse(saved) : DEFAULT_PRODUCTS;
  });
  const [bankConfig, setBankConfig] = useState<BankConfig>(() => {
    const saved = localStorage.getItem('badminton-bank');
    return saved ? JSON.parse(saved) : { bankId: 'vcb', accountNo: '', accountName: '', apiService: 'none', apiKey: '' };
  });
  
  const [syncId, setSyncId] = useState<string>(localStorage.getItem('badminton-sync-id') || '');
  const [tempSyncId, setTempSyncId] = useState(syncId);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [showQuickPlayMenu, setShowQuickPlayMenu] = useState(false);
  const [activeTab, setActiveTab] = useState<'calendar' | 'shop' | 'stats'>('calendar');
  const [statsPeriod, setStatsPeriod] = useState<'day' | 'week' | 'month'>('day');
  const [statsAnchorDate, setStatsAnchorDate] = useState<Date>(new Date());

  const [pendingBooking, setPendingBooking] = useState<{courtId: number, slot: TimeSlot} | null>(null);
  const [selectedBookingForDetail, setSelectedBookingForDetail] = useState<Booking | null>(null);

  // --- Refs for Infinite Loop Prevention & Sync tracking ---
  const lastSyncedTimestamp = useRef<number>(0);
  const lastSyncDataString = useRef<string>("");
  const isUpdatingFromCloud = useRef<boolean>(false);
  
  // Keep refs updated with current state for sync access without dependencies
  const bookingsRef = useRef(bookings);
  const productsRef = useRef(products);
  const bankConfigRef = useRef(bankConfig);

  useEffect(() => { bookingsRef.current = bookings; }, [bookings]);
  useEffect(() => { productsRef.current = products; }, [products]);
  useEffect(() => { bankConfigRef.current = bankConfig; }, [bankConfig]);

  // --- Persistence & Sync Logic ---
  const saveAndSync = useCallback(async (isManualPull = false) => {
    if (!syncId) return;

    // Pull Logic
    if (isManualPull || (Date.now() - lastSyncedTimestamp.current > 10000)) {
      try {
        setSyncStatus('syncing');
        const res = await fetch(`${SYNC_API_BASE}${syncId}`);
        if (res.ok) {
          const cloudData = await res.json();
          if (cloudData.timestamp > lastSyncedTimestamp.current) {
            isUpdatingFromCloud.current = true;
            setBookings(cloudData.bookings);
            setProducts(cloudData.products);
            if (cloudData.bankConfig) setBankConfig(cloudData.bankConfig);
            
            lastSyncedTimestamp.current = cloudData.timestamp;
            const dataToKeep = JSON.stringify({
              bookings: cloudData.bookings,
              products: cloudData.products,
              bankConfig: cloudData.bankConfig
            });
            lastSyncDataString.current = dataToKeep;
            
            // Allow state to settle before turning off the flag
            setTimeout(() => { isUpdatingFromCloud.current = false; }, 200);
          }
          setSyncStatus('success');
          if (isManualPull) return;
        }
      } catch (e) {
        setSyncStatus('error');
      }
    }

    // Push Logic
    if (!isUpdatingFromCloud.current) {
      const currentDataString = JSON.stringify({ 
        bookings: bookingsRef.current, 
        products: productsRef.current, 
        bankConfig: bankConfigRef.current 
      });
      
      if (currentDataString !== lastSyncDataString.current) {
        try {
          setSyncStatus('syncing');
          const timestamp = Date.now();
          const data = { 
            bookings: bookingsRef.current, 
            products: productsRef.current, 
            bankConfig: bankConfigRef.current, 
            timestamp 
          };
          await fetch(`${SYNC_API_BASE}${syncId}`, { method: 'PUT', body: JSON.stringify(data) });
          lastSyncedTimestamp.current = timestamp;
          lastSyncDataString.current = currentDataString;
          setSyncStatus('success');
        } catch (e) {
          setSyncStatus('error');
        }
      }
    }
  }, [syncId]);

  // Effect for local storage - split from cloud sync to avoid recursion
  useEffect(() => {
    localStorage.setItem('badminton-bookings', JSON.stringify(bookings));
    localStorage.setItem('badminton-products', JSON.stringify(products));
    localStorage.setItem('badminton-bank', JSON.stringify(bankConfig));
    localStorage.setItem('badminton-sync-id', syncId);
  }, [bookings, products, bankConfig, syncId]);

  // Debounced cloud sync on data changes
  useEffect(() => {
    if (!syncId) return;
    const timer = setTimeout(() => {
      saveAndSync();
    }, 2000);
    return () => clearTimeout(timer);
  }, [bookings, products, bankConfig, syncId, saveAndSync]);

  // Interval for pulling updates
  useEffect(() => {
    if (!syncId) return;
    const interval = setInterval(() => saveAndSync(true), 15000);
    return () => clearInterval(interval);
  }, [syncId, saveAndSync]);

  // --- Business Logic Handlers ---
  const dateKey = useMemo(() => formatDateKey(selectedDate), [selectedDate]);

  const isSlotBooked = useCallback((courtId: number, time: string) => {
    return bookings.some(b => b.courtId === courtId && b.date === dateKey && b.timeSlot === time && b.status === 'active');
  }, [bookings, dateKey]);

  const checkAvailability = useCallback((courtIds: number[], startSlotTime: string, durationSlots: number) => {
    const startIndex = TIME_SLOTS.findIndex(t => t.time === startSlotTime);
    if (startIndex === -1) return false;
    const neededSlots = TIME_SLOTS.slice(startIndex, startIndex + durationSlots).map(s => s.time);
    for (const courtId of courtIds) {
      for (const time of neededSlots) { if (isSlotBooked(courtId, time)) return false; }
    }
    return true;
  }, [isSlotBooked]);

  const handleSlotClick = useCallback((courtId: number, slot: TimeSlot) => {
    setPendingBooking({ courtId, slot });
    setIsBookingModalOpen(true);
  }, []);

  const handleBookingConfirm = useCallback((data: any) => {
    if (!pendingBooking) return;
    const startIndex = TIME_SLOTS.findIndex(t => t.time === pendingBooking.slot.time);
    const slotsToBook = TIME_SLOTS.slice(startIndex, startIndex + data.durationSlots);
    const newBookings: Booking[] = [];
    const groupId = Math.random().toString(36).substr(2, 9);
    data.selectedCourtIds.forEach((courtId: number) => {
      slotsToBook.forEach(slot => {
        newBookings.push({
          id: Math.random().toString(36).substr(2, 9), courtId: courtId, date: dateKey, timeSlot: slot.time,
          customerName: data.name, phoneNumber: data.phone, totalAmount: data.totalAmount, deposit: data.deposit,
          remainingAmount: data.totalAmount - data.deposit, groupId: groupId, serviceItems: [], status: 'active',
          durationSlots: data.durationSlots
        });
      });
    });
    setBookings((prev) => [...prev, ...newBookings]);
    setIsBookingModalOpen(false);
  }, [pendingBooking, dateKey]);

  const handleUpdateBooking = useCallback((updated: Booking) => {
    setSelectedBookingForDetail(updated);
    setBookings(prev => {
      if (updated.groupId) {
        return prev.map(b => b.groupId === updated.groupId ? { ...updated, id: b.id, courtId: b.courtId, timeSlot: b.timeSlot } : b);
      }
      return prev.map(b => b.id === updated.id ? updated : b);
    });
  }, []);

  const handleCheckout = useCallback((booking: Booking, finalDurationSlots: number) => {
    setBookings(prev => {
      if (booking.courtId === 0) { return prev.map(b => b.id === booking.id ? { ...booking, status: 'paid', remainingAmount: 0 } : b); }
      if (booking.isLive && booking.actualStartTime) {
        const start = new Date(booking.actualStartTime);
        const end = new Date();
        const hours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
        const slotsUsed = Math.max(1, Math.ceil(hours * 2));
        const courtTotal = slotsUsed * (PRICE_PER_HOUR / 2);
        const serviceTotal = (booking.serviceItems || []).reduce((sum, item) => sum + (item.price * item.quantity), 0);
        return prev.map(b => b.id === booking.id ? { ...booking, status: 'paid', totalAmount: courtTotal + serviceTotal, remainingAmount: 0, durationSlots: slotsUsed } : b);
      }
      const gId = booking.groupId || booking.id;
      const otherOnes = prev.filter(b => (b.groupId || b.id) !== gId);
      const groupOnes = prev.filter(b => (b.groupId || b.id) === gId);
      const results: Booking[] = [];
      const courtIds = Array.from(new Set(groupOnes.map(b => b.courtId)));
      courtIds.forEach(cId => {
        const courtSlots = groupOnes.filter(b => b.courtId === cId).sort((a,b) => a.timeSlot.localeCompare(b.timeSlot));
        const finalSlots = courtSlots.slice(0, Math.max(1, finalDurationSlots));
        finalSlots.forEach((s, idx) => {
          results.push({
            ...s, status: 'paid', totalAmount: idx === 0 ? booking.totalAmount / courtIds.length : 0, 
            remainingAmount: 0, serviceItems: idx === 0 ? booking.serviceItems : [], durationSlots: finalDurationSlots
          });
        });
      });
      return [...otherOnes, ...results];
    });
    setIsDetailModalOpen(false);
    setSelectedBookingForDetail(null);
  }, []);

  const handlePlayNow = useCallback((courtId: number) => {
    const now = new Date();
    const currentHour = now.getHours();
    const currentMin = now.getMinutes() < 30 ? "00" : "30";
    const currentSlot = `${currentHour.toString().padStart(2, '0')}:${currentMin}`;

    if (isSlotBooked(courtId, currentSlot)) {
      alert("Sân đang bận!");
      return;
    }

    const newBooking: Booking = {
      id: Math.random().toString(36).substr(2, 9), courtId, date: dateKey, timeSlot: currentSlot,
      actualStartTime: now.toISOString(), isLive: true, customerName: "Khách vãng lai", phoneNumber: "Trực tiếp",
      totalAmount: 0, deposit: 0, remainingAmount: 0, serviceItems: [], status: 'active', durationSlots: 1
    };

    setBookings(prev => [...prev, newBooking]);
    setShowQuickPlayMenu(false);
    setSelectedBookingForDetail(newBooking);
    setIsDetailModalOpen(true);
  }, [dateKey, isSlotBooked]);

  const handleOpenShopOnly = useCallback(() => {
    const now = new Date();
    const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    const virtualBooking: Booking = {
      id: 'shop-' + Date.now(), date: dateKey, customerName: "Khách lẻ", phoneNumber: "Bán lẻ", courtId: 0, timeSlot: currentTime,
      totalAmount: 0, deposit: 0, remainingAmount: 0, serviceItems: [], status: 'active', durationSlots: 0, groupId: 'shop-group-' + Date.now()
    };
    setSelectedBookingForDetail(virtualBooking);
    setIsDetailModalOpen(true);
    setShowQuickPlayMenu(false);
  }, [dateKey]);

  const stats = useMemo(() => {
    const start = new Date(statsAnchorDate);
    let end = new Date(statsAnchorDate);
    if (statsPeriod === 'day') { start.setHours(0,0,0,0); end.setHours(23,59,59,999); } 
    else if (statsPeriod === 'week') {
      const sw = getStartOfWeek(statsAnchorDate); start.setTime(sw.getTime()); start.setHours(0,0,0,0);
      end.setTime(start.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);
    } 
    else if (statsPeriod === 'month') {
      const sm = getStartOfMonth(statsAnchorDate); start.setTime(sm.getTime()); start.setHours(0,0,0,0);
      end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
    }
    const filteredPaid = bookings.filter(b => {
      const bDate = new Date(b.date);
      return b.status === 'paid' && bDate >= start && bDate <= end;
    });
    let totalRevenue = 0; let totalCost = 0;
    filteredPaid.forEach(b => {
      totalRevenue += b.totalAmount;
      totalCost += (b.serviceItems || []).reduce((sum, item) => sum + (item.costPrice * item.quantity), 0);
    });
    return { totalRevenue, totalCost, totalProfit: totalRevenue - totalCost };
  }, [bookings, statsPeriod, statsAnchorDate]);

  return (
    <div className="min-h-screen pb-40 bg-gray-50 flex flex-col font-inter safe-pb">
      <header className="bg-white/90 backdrop-blur-xl shadow-sm sticky top-0 z-40 border-b border-gray-100 px-4 pb-4 md:py-6 safe-pt">
        <div className="max-w-7xl mx-auto flex items-center justify-between mt-2">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 p-2.5 rounded-2xl text-white shadow-xl"><Trophy className="w-6 h-6 md:w-8 md:h-8" /></div>
            <div>
              <h1 className="text-xl md:text-3xl font-black text-gray-900 uppercase tracking-tighter leading-none">Badminton Pro</h1>
              {syncId && (
                <div className="flex items-center gap-2 mt-1">
                  <div className={cn("w-2 h-2 rounded-full", syncStatus === 'success' ? "bg-emerald-500" : syncStatus === 'error' ? "bg-rose-500" : "bg-amber-500 animate-pulse")}></div>
                  <span className="text-[8px] font-black uppercase text-gray-400 tracking-widest">{syncStatus === 'success' ? 'Online' : 'Syncing...'}</span>
                </div>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setShowQuickPlayMenu(true)} className="px-5 py-3 bg-emerald-600 text-white rounded-2xl flex items-center gap-2 font-black text-xs md:text-sm shadow-xl active:scale-95 transition-all"><Play className="w-3.5 h-3.5 fill-white" /> CHƠI NGAY</button>
            <button onClick={() => { if(window.confirm("Xóa sạch dữ liệu?")) { setBookings([]); localStorage.clear(); window.location.reload(); } }} className="p-3 bg-rose-50 text-rose-500 rounded-2xl"><Trash2 className="w-5 h-5" /></button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6 md:px-8 md:py-10">
        {activeTab === 'calendar' && (
          <div className="space-y-6 md:space-y-12">
            <div className="bg-white p-4 rounded-[2.5rem] shadow-xl border border-gray-100 flex items-center justify-between">
              <button onClick={() => { const d = new Date(selectedDate); d.setDate(d.getDate()-1); setSelectedDate(d); }} className="p-4 hover:bg-emerald-50 rounded-2xl text-gray-400"><ChevronLeft className="w-8 h-8" /></button>
              <div className="text-center">
                <span className="text-[10px] uppercase font-black text-emerald-500 tracking-[0.2em] block mb-1">LỊCH TRÌNH</span>
                <div className="text-xl md:text-5xl font-black text-gray-900 uppercase">{selectedDate.toLocaleDateString('vi-VN', { day: 'numeric', month: 'long' })}</div>
              </div>
              <button onClick={() => { const d = new Date(selectedDate); d.setDate(d.getDate()+1); setSelectedDate(d); }} className="p-4 hover:bg-emerald-50 rounded-2xl text-gray-400"><ChevronRight className="w-8 h-8" /></button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {COURTS.map(court => (
                <Court
                  key={court.id} court={court}
                  bookings={bookings.filter(b => b.courtId === court.id && b.date === dateKey && b.status === 'active')}
                  timeSlots={TIME_SLOTS} onSlotClick={handleSlotClick}
                  onViewDetail={(b) => { setSelectedBookingForDetail(b); setIsDetailModalOpen(true); }}
                />
              ))}
            </div>
          </div>
        )}

        {activeTab === 'shop' && (
          <div className="space-y-6">
             <div className="flex justify-between items-center bg-white p-8 rounded-[2.5rem] shadow-lg">
              <div><h2 className="text-3xl font-black text-gray-900 uppercase">Kho hàng</h2><p className="text-gray-400 font-bold text-[10px] uppercase mt-1">Sản phẩm & Dịch vụ</p></div>
              <button onClick={() => setIsProductModalOpen(true)} className="px-6 py-4 bg-emerald-600 text-white rounded-2xl font-black flex items-center gap-3 shadow-xl active:scale-95"><Plus className="w-5 h-5 stroke-[4px]" /> THÊM MỚI</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {products.map(p => (
                <div key={p.id} className="bg-white p-6 rounded-[2rem] border-2 border-gray-50 shadow-sm flex flex-col justify-between hover:border-emerald-500 transition-all">
                  <div className="mb-4">
                    <div className="flex justify-between items-start mb-4">
                      <div className="bg-gray-100 w-12 h-12 rounded-xl flex items-center justify-center text-gray-400"><ShoppingBag className="w-6 h-6" /></div>
                      <button onClick={() => setProducts(products.filter(x => x.id !== p.id))} className="p-2 text-gray-300 hover:text-rose-500"><Trash2 className="w-5 h-5" /></button>
                    </div>
                    <div className="text-xl font-black text-gray-900 uppercase mb-4">{p.name}</div>
                    <div className="flex justify-between items-center px-4 py-3 bg-emerald-50 rounded-xl"><span className="text-[10px] font-black text-emerald-600 uppercase">Giá bán</span><span className="font-black text-emerald-900 text-lg">{formatVND(p.price)}</span></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'stats' && (
          <div className="space-y-8 pb-20">
            <div className="bg-white p-8 rounded-[3rem] shadow-xl border-4 border-emerald-600/10 space-y-6">
              <div className="flex items-center gap-4"><div className="bg-emerald-100 p-3 rounded-2xl text-emerald-600"><Landmark className="w-8 h-8" /></div><div><h3 className="text-2xl font-black text-gray-900 uppercase">Tài khoản thanh toán</h3><p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">Dùng để tạo mã QR chuyển khoản</p></div></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2"><label className="text-[10px] font-black text-gray-400 uppercase ml-2">Ngân hàng</label><select value={bankConfig.bankId} onChange={(e) => setBankConfig({...bankConfig, bankId: e.target.value})} className="w-full p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl font-bold text-gray-900 outline-none focus:border-emerald-500 transition-all">{VIET_BANKS.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
                <div className="space-y-2"><label className="text-[10px] font-black text-gray-400 uppercase ml-2">Số tài khoản</label><input type="text" value={bankConfig.accountNo} onChange={(e) => setBankConfig({...bankConfig, accountNo: e.target.value})} className="w-full p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl font-bold text-gray-900 outline-none focus:border-emerald-500 transition-all" placeholder="Nhập số tài khoản..." /></div>
                <div className="space-y-2 md:col-span-2"><label className="text-[10px] font-black text-gray-400 uppercase ml-2">Tên chủ tài khoản (KHÔNG DẤU)</label><input type="text" value={bankConfig.accountName} onChange={(e) => setBankConfig({...bankConfig, accountName: e.target.value.toUpperCase()})} className="w-full p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl font-bold text-gray-900 outline-none focus:border-emerald-500 transition-all" placeholder="NGUYEN VAN A..." /></div>
              </div>
              <div className="pt-6 border-t border-gray-100 space-y-6">
                <div className="flex items-center gap-3"><Activity className="w-5 h-5 text-emerald-600" /><h4 className="font-black text-gray-900 uppercase text-sm">Xác nhận giao dịch tự động</h4></div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2"><label className="text-[10px] font-black text-gray-400 uppercase ml-2">Dịch vụ sử dụng</label><select value={bankConfig.apiService} onChange={(e) => setBankConfig({...bankConfig, apiService: e.target.value as any})} className="w-full p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl font-bold text-gray-900 outline-none focus:border-emerald-500 transition-all"><option value="none">Không sử dụng</option><option value="casso">Casso.vn</option><option value="sepay">SePay.vn</option></select></div>
                  <div className="space-y-2"><label className="text-[10px] font-black text-gray-400 uppercase ml-2">API Key / Token</label><input type="password" value={bankConfig.apiKey} onChange={(e) => setBankConfig({...bankConfig, apiKey: e.target.value})} className="w-full p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl font-bold text-gray-900 outline-none focus:border-emerald-500 transition-all" placeholder="Dán mã API..." /></div>
                </div>
              </div>
            </div>

            <div className="bg-white p-8 rounded-[3rem] shadow-xl border-4 border-blue-600/10 space-y-6">
              <div className="flex items-center gap-4"><div className="bg-blue-100 p-3 rounded-2xl text-blue-600"><Link2 className="w-8 h-8" /></div><div><h3 className="text-2xl font-black text-gray-900 uppercase">Đồng bộ đám mây</h3><p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">Dùng chung dữ liệu thời gian thực</p></div></div>
              <div className="space-y-4">
                <div className="relative"><div className="absolute left-6 top-1/2 -translate-y-1/2 text-gray-400"><Key className="w-5 h-5" /></div><input type="text" value={tempSyncId} onChange={(e) => setTempSyncId(e.target.value.toUpperCase())} className="w-full pl-14 pr-6 py-5 bg-gray-50 border-4 border-gray-100 rounded-3xl font-black text-xl text-emerald-900 outline-none focus:border-emerald-500 transition-all" placeholder="NHẬP MÃ ĐỒNG BỘ..." /></div>
                <div className="grid grid-cols-2 gap-4">
                  <button onClick={() => setTempSyncId(Math.random().toString(36).substr(2, 12).toUpperCase())} className="py-4 bg-gray-100 text-gray-500 rounded-2xl font-black text-xs uppercase flex items-center justify-center gap-2"><RefreshCw className="w-4 h-4" /> Tạo mới</button>
                  <button onClick={() => { setSyncId(tempSyncId.trim()); alert("Đã kết nối mã: " + tempSyncId); }} className="py-4 bg-emerald-600 text-white rounded-2xl font-black text-xs uppercase shadow-lg flex items-center justify-center gap-2"><ShieldCheck className="w-4 h-4" /> Kết nối</button>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-[2.5rem] shadow-xl border border-gray-100 space-y-6">
              <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex bg-gray-100 p-1.5 rounded-2xl w-full md:w-auto">{(['day', 'week', 'month'] as const).map(p => (<button key={p} onClick={() => { setStatsPeriod(p); setStatsAnchorDate(new Date()); }} className={cn("flex-1 md:px-8 py-3 rounded-xl font-black text-xs uppercase transition-all", statsPeriod === p ? "bg-white text-emerald-700 shadow-md" : "text-gray-400")}>{p === 'day' ? 'Ngày' : p === 'week' ? 'Tuần' : 'Tháng'}</button>))}</div>
                <div className="flex items-center gap-6 bg-emerald-50 px-6 py-3 rounded-2xl"><button onClick={() => { const d = new Date(statsAnchorDate); if (statsPeriod === 'day') d.setDate(d.getDate()-1); else if (statsPeriod === 'week') d.setDate(d.getDate()-7); else d.setMonth(d.getMonth()-1); setStatsAnchorDate(d); }} className="p-2 text-emerald-600"><ChevronLeft className="w-6 h-6" /></button><span className="font-black text-emerald-900 uppercase text-sm">BÁO CÁO</span><button onClick={() => { const d = new Date(statsAnchorDate); if (statsPeriod === 'day') d.setDate(d.getDate()+1); else if (statsPeriod === 'week') d.setDate(d.getDate()+7); else d.setMonth(d.getMonth()+1); setStatsAnchorDate(d); }} className="p-2 text-emerald-600"><ChevronRight className="w-6 h-6" /></button></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-emerald-600 p-8 rounded-[2.5rem] text-white shadow-2xl relative overflow-hidden"><div className="absolute right-[-10%] bottom-[-10%] opacity-10"><PieChart className="w-32 h-32" /></div><div className="text-[10px] font-black text-emerald-100 uppercase tracking-widest flex items-center gap-2"><TrendingUp className="w-4 h-4" /> LỢI NHUẬN</div><div className="text-3xl md:text-5xl font-black tracking-tighter">{formatVND(stats.totalProfit)}</div></div>
                <div className="grid grid-cols-2 gap-4 md:col-span-2"><div className="bg-emerald-950 p-6 rounded-[2rem] text-white space-y-1"><div className="text-[9px] font-black text-emerald-400 uppercase">DOANH THU</div><div className="text-xl font-black">{formatVND(stats.totalRevenue)}</div></div><div className="bg-rose-50 p-6 rounded-[2rem] border border-rose-100 space-y-1"><div className="text-[9px] font-black text-rose-400 uppercase">GIÁ VỐN</div><div className="text-xl font-black text-rose-700">{formatVND(stats.totalCost)}</div></div></div>
              </div>
            </div>
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-xl border-t border-gray-100 z-50 px-6 pt-5 flex justify-around items-center rounded-t-[2.5rem] shadow-lg safe-pb">
        {[ { id: 'calendar', icon: CalendarIcon, label: 'Lịch' }, { id: 'shop', icon: ShoppingBag, label: 'Kho' }, { id: 'stats', icon: BarChart3, label: 'Admin' } ].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id as any)} className={cn("flex flex-col items-center gap-1.5 pb-4 px-6 transition-all", activeTab === tab.id ? "text-emerald-600 scale-110" : "text-gray-300")}>
            <tab.icon className={cn("w-7 h-7", activeTab === tab.id ? "stroke-[3px]" : "stroke-2")} /><span className="text-[9px] font-black uppercase tracking-widest">{tab.label}</span>
          </button>
        ))}
      </nav>

      {showQuickPlayMenu && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-6">
          <div className="bg-white rounded-[2.5rem] w-full max-sm overflow-hidden shadow-2xl animate-in zoom-in duration-200">
            <div className="bg-emerald-900 p-7 text-white flex justify-between items-center"><h3 className="text-xl font-black uppercase tracking-tight">VÀO SÂN NHANH</h3><button onClick={() => setShowQuickPlayMenu(false)} className="p-2 bg-white/10 rounded-xl"><X className="w-5 h-5" /></button></div>
            <div className="p-6 space-y-3 bg-gray-50">
              {COURTS.map(court => (<button key={court.id} onClick={() => handlePlayNow(court.id)} className="w-full p-5 bg-white border border-gray-100 rounded-2xl flex items-center justify-between active:scale-95"><div className="font-black uppercase tracking-tight text-lg text-gray-900">{court.name}</div><div className="bg-emerald-50 p-2.5 rounded-xl text-emerald-600"><Play className="w-5 h-5 fill-current" /></div></button>))}
              <button onClick={handleOpenShopOnly} className="w-full p-5 bg-blue-50 border border-blue-100 rounded-2xl flex items-center justify-between active:scale-95"><div className="font-black uppercase tracking-tight text-lg text-blue-900">BÁN LẺ DỊCH VỤ</div><div className="bg-blue-600 p-2.5 rounded-xl text-white"><ShoppingBag className="w-5 h-5" /></div></button>
            </div>
          </div>
        </div>
      )}

      <BookingModal isOpen={isBookingModalOpen} onClose={() => setIsBookingModalOpen(false)} onConfirm={handleBookingConfirm} courts={COURTS} initialCourtId={pendingBooking?.courtId || 0} dateStr={selectedDate.toLocaleDateString('vi-VN', { weekday: 'short', day: 'numeric', month: 'numeric' })} timeSlot={pendingBooking?.slot || null} allTimeSlots={TIME_SLOTS} checkAvailability={checkAvailability} />
      <BookingDetailModal isOpen={isDetailModalOpen} onClose={() => setIsDetailModalOpen(false)} booking={selectedBookingForDetail} products={products} bankConfig={bankConfig} onUpdateBooking={handleUpdateBooking} onCheckout={handleCheckout} />
      <ProductModal isOpen={isProductModalOpen} onClose={() => setIsProductModalOpen(false)} onConfirm={(p) => { setProducts(prev => [...prev, {...p, id: Math.random().toString(36).substr(2, 9)}]); setIsProductModalOpen(false); }} />
    </div>
  );
};

export default App;
