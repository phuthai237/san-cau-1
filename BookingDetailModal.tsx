
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { X, ShoppingBag, Plus, Minus, Trash2, CheckCircle, Info, Timer, Loader2, AlertTriangle, QrCode, Landmark, Search, Copy, RefreshCw } from 'lucide-react';
import { Booking, Product, SaleItem, BankConfig } from './types';
import { formatVND, cn } from './utils';

interface BookingDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking | null;
  products: Product[];
  bankConfig: BankConfig;
  onUpdateBooking: (updatedBooking: Booking) => void;
  onCheckout: (booking: Booking, finalDuration: number) => void;
}

const PRICE_PER_HOUR = 60000;

const VIETQR_BANK_ID: Record<string, string> = {
  'vcb': 'vcb', 'mbb': 'mbb', 'tcb': 'tcb', 'bidv': 'bidv', 'ctg': 'icb', 'acb': 'acb', 'tpb': 'tpb', 'vpb': 'vpb', 'agribank': 'vba'
};

export const BookingDetailModal: React.FC<BookingDetailModalProps> = ({
  isOpen, onClose, booking, products, bankConfig, onUpdateBooking, onCheckout
}) => {
  const [tempDurationSlots, setTempDurationSlots] = useState<number>(0);
  const [now, setNow] = useState<Date>(new Date());
  const [confirming, setConfirming] = useState<boolean>(false);
  const [processing, setProcessing] = useState<boolean>(false);
  const [showQR, setShowQR] = useState<boolean>(false);
  const [isCheckingPayment, setIsCheckingPayment] = useState<boolean>(false);
  const [paymentFound, setPaymentFound] = useState<boolean>(false);
  const [qrImageStatus, setQrImageStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [qrTimestamp, setQrTimestamp] = useState<number>(Date.now());
  
  const pollTimerRef = useRef<any>(null);

  useEffect(() => {
    if (booking && isOpen) {
      setTempDurationSlots(Number(booking.durationSlots) || 0);
      setConfirming(false);
      setProcessing(false);
      setShowQR(false);
      setPaymentFound(false);
      setQrImageStatus('loading');
    }
  }, [booking?.id, isOpen]);

  useEffect(() => {
    let interval: any;
    if (isOpen && booking?.isLive) {
      interval = setInterval(() => setNow(new Date()), 2000); // Giảm tần suất cập nhật để tiết kiệm render
    }
    return () => clearInterval(interval);
  }, [isOpen, booking?.isLive]);

  const paymentMemo = useMemo(() => {
    if (!booking) return "";
    return `BDP${String(booking.id).slice(-6).toUpperCase()}`;
  }, [booking?.id]);

  const serviceTotal = useMemo(() => {
    return (booking?.serviceItems || []).reduce((sum, item) => sum + (Number(item.price) * Number(item.quantity)), 0);
  }, [booking?.serviceItems]);
  
  const currentCourtTotal = useMemo(() => {
    if (!booking) return 0;
    if (booking.isLive && booking.actualStartTime) {
        const start = new Date(booking.actualStartTime);
        const diffMs = now.getTime() - start.getTime();
        const liveHrs = diffMs / (1000 * 60 * 60);
        const slotsUsed = Math.max(1, Math.ceil(liveHrs * 2));
        return slotsUsed * (PRICE_PER_HOUR / 2);
    }
    return booking.courtId === 0 ? 0 : tempDurationSlots * (PRICE_PER_HOUR / 2);
  }, [booking, tempDurationSlots, now]);

  const finalPayable = Math.max(0, (currentCourtTotal + serviceTotal) - (Number(booking?.deposit) || 0));

  const checkTransactions = useCallback(async () => {
    if (!bankConfig.apiKey || bankConfig.apiService === 'none' || paymentFound || !showQR) return;
    setIsCheckingPayment(true);
    try {
      const amountToMatch = Math.round(finalPayable);
      const memoToMatch = paymentMemo.toUpperCase();
      let found = false;
      if (bankConfig.apiService === 'casso') {
        const res = await fetch('https://api.casso.vn/v2/transactions?pageSize=10', { headers: { 'Authorization': `Apikey ${bankConfig.apiKey}` } });
        if (res.ok) {
          const data = await res.json();
          found = data.data?.records?.some((t: any) => String(t.description).toUpperCase().includes(memoToMatch) && Number(t.amount) >= amountToMatch);
        }
      } else if (bankConfig.apiService === 'sepay') {
        const res = await fetch(`https://my.sepay.vn/api/transactions/list?account_number=${bankConfig.accountNo}&limit=10`, { headers: { 'Authorization': `Bearer ${bankConfig.apiKey}` } });
        if (res.ok) {
          const data = await res.json();
          found = data.items?.some((t: any) => String(t.content).toUpperCase().includes(memoToMatch) && Number(t.amount) >= amountToMatch);
        }
      }
      if (found) {
        setPaymentFound(true);
        setTimeout(() => { onCheckout(booking!, tempDurationSlots); setShowQR(false); }, 1500);
      }
    } catch (e) { console.error(e); } finally { setIsCheckingPayment(false); }
  }, [bankConfig, paymentMemo, finalPayable, paymentFound, showQR, booking, tempDurationSlots, onCheckout]);

  useEffect(() => {
    if (showQR && bankConfig.apiKey && bankConfig.apiService !== 'none' && !paymentFound) {
      pollTimerRef.current = setInterval(checkTransactions, 8000);
    } else { if (pollTimerRef.current) clearInterval(pollTimerRef.current); }
    return () => { if (pollTimerRef.current) clearInterval(pollTimerRef.current); };
  }, [showQR, bankConfig.apiKey, bankConfig.apiService, checkTransactions, paymentFound]);

  if (!isOpen || !booking) return null;

  const isShopOnly = booking.courtId === 0;
  const isLive = booking.isLive;

  const updateTotals = (items: SaleItem[], duration: number) => {
    const sTotal = items.reduce((sum, item) => sum + (Number(item.price) * Number(item.quantity)), 0);
    const cTotal = isLive ? currentCourtTotal : (isShopOnly ? 0 : duration * (PRICE_PER_HOUR / 2));
    onUpdateBooking({ ...booking, serviceItems: items, durationSlots: duration, totalAmount: cTotal + sTotal, remainingAmount: (cTotal + sTotal) - Number(booking.deposit) });
  };

  // Define handleFinalPay for manual cash payment confirmation
  const handleFinalPay = () => {
    if (!confirming) {
      setConfirming(true);
      setTimeout(() => setConfirming(false), 5000);
      return;
    }

    setProcessing(true);
    // Simulating checkout process
    setTimeout(() => {
      onCheckout(booking!, tempDurationSlots);
    }, 100);
  };

  // Define handleQRClick to show the QR payment dialog
  const handleQRClick = () => {
    if (!bankConfig.accountNo) {
      alert("Vui lòng cấu hình tài khoản ngân hàng trong phần Admin!");
      return;
    }
    setShowQR(true);
    setQrTimestamp(Date.now());
    setQrImageStatus('loading');
  };

  const qrUrl = useMemo(() => {
    if (!showQR || !bankConfig.accountNo) return "";
    const bankId = VIETQR_BANK_ID[bankConfig.bankId] || bankConfig.bankId;
    return `https://img.vietqr.io/image/${bankId}-${bankConfig.accountNo}-compact.png?amount=${Math.round(finalPayable)}&addInfo=${encodeURIComponent(paymentMemo)}&accountName=${encodeURIComponent(bankConfig.accountName)}&t=${qrTimestamp}`;
  }, [showQR, bankConfig, finalPayable, paymentMemo, qrTimestamp]);

  return (
    <div className="fixed inset-0 z-[99999] flex items-end md:items-center justify-center bg-black/80 backdrop-blur-sm pointer-events-auto">
      <div className="bg-white rounded-t-[2.5rem] md:rounded-[3rem] shadow-2xl w-full max-w-5xl h-[95dvh] md:h-auto md:max-h-[92dvh] flex flex-col overflow-hidden border-t-8 border-emerald-900 animate-in slide-in-from-bottom duration-300">
        
        <div className="bg-emerald-900 px-6 py-5 md:px-10 md:py-6 flex items-center justify-between shrink-0 shadow-lg relative z-10" style={{ paddingTop: 'calc(1.25rem + env(safe-area-inset-top))' }}>
          <div className="flex items-center gap-4">
            {isLive ? <Timer className="w-8 h-8 md:w-10 md:h-10 text-emerald-400 animate-pulse" /> : <Info className="w-8 h-8 md:w-10 md:h-10 text-white" />} 
            <div className="leading-tight">
              <h3 className="text-white text-xl md:text-2xl font-black uppercase tracking-tight">{isLive ? 'ĐANG TÍNH GIỜ' : (isShopOnly ? 'HÓA ĐƠN LẺ' : 'CHI TIẾT ĐƠN')}</h3>
              <p className="text-emerald-100/50 text-[10px] font-bold uppercase tracking-widest mt-0.5">{isShopOnly ? 'Khách dịch vụ' : `Sân ${booking.courtId} | ${booking.timeSlot}`}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-white/40 p-3 bg-white/10 rounded-2xl hover:bg-white/20 transition-all active:scale-90"><X className="w-7 h-7" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 md:p-10 bg-gray-50 flex flex-col gap-6 custom-scrollbar pb-48 md:pb-10">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-6">
              <section className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100 grid grid-cols-2 gap-4">
                <div className="space-y-1"><p className="text-[9px] font-black text-gray-400 uppercase">KHÁCH HÀNG</p><div className="text-lg font-black text-gray-900 truncate uppercase">{booking.customerName}</div></div>
                <div className="space-y-1"><p className="text-[9px] font-black text-gray-400 uppercase">SỐ ĐIỆN THOẠI</p><div className="text-lg font-black text-gray-900">{booking.phoneNumber}</div></div>
              </section>

              {isLive ? (
                <section className="bg-blue-600 p-8 rounded-[2.5rem] text-white shadow-xl text-center">
                  <p className="text-[10px] font-black uppercase text-blue-100 mb-4">THỜI GIAN THỰC TẾ</p>
                  <div className="text-5xl md:text-6xl font-black tabular-nums tracking-tighter">
                    {Math.floor(currentCourtTotal / (PRICE_PER_HOUR / 2) / 2).toString().padStart(2, '0')}:
                    {Math.floor(((currentCourtTotal / (PRICE_PER_HOUR / 2) / 2) % 1) * 60).toString().padStart(2, '0')}
                  </div>
                  <div className="mt-6 pt-6 border-t border-white/20 flex justify-between items-center px-4">
                    <span className="text-[10px] font-black text-blue-200 uppercase">Tiền sân tạm tính</span>
                    <span className="text-2xl font-black">{formatVND(currentCourtTotal)}</span>
                  </div>
                </section>
              ) : !isShopOnly && (
                <section className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 flex items-center justify-between">
                  <button onClick={() => { const d = Math.max(1, tempDurationSlots - 1); setTempDurationSlots(d); updateTotals(booking.serviceItems || [], d); }} className="w-14 h-14 bg-gray-100 text-gray-400 rounded-2xl flex items-center justify-center active:scale-90 transition-all"><Minus className="w-7 h-7 stroke-[3px]" /></button>
                  <div className="text-center"><div className="text-4xl font-black text-emerald-950 leading-none">{tempDurationSlots / 2} <span className="text-base uppercase">Giờ</span></div><p className="text-[10px] text-emerald-600 font-black mt-2 uppercase tracking-widest">{tempDurationSlots} Slot</p></div>
                  <button onClick={() => { const d = tempDurationSlots + 1; setTempDurationSlots(d); updateTotals(booking.serviceItems || [], d); }} className="w-14 h-14 bg-emerald-600 text-white rounded-2xl flex items-center justify-center active:scale-90 transition-all shadow-lg"><Plus className="w-7 h-7 stroke-[3px]" /></button>
                </section>
              )}
            </div>

            <div className="space-y-6">
              <section className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100">
                <h4 className="text-[10px] font-black text-gray-400 uppercase mb-4 tracking-widest">THÊM DỊCH VỤ</h4>
                <div className="grid grid-cols-2 gap-2 max-h-[160px] overflow-y-auto pr-1 custom-scrollbar">
                  {products.map(p => (
                    <button key={p.id} onClick={() => {
                        const items = [...(booking.serviceItems || [])];
                        const idx = items.findIndex(i => i.productId === p.id);
                        if (idx > -1) items[idx].quantity += 1; else items.push({ productId: p.id, productName: p.name, quantity: 1, price: p.price, costPrice: p.costPrice || 0 });
                        updateTotals(items, tempDurationSlots);
                    }} className="p-3 bg-gray-50 border border-transparent rounded-xl text-left hover:border-emerald-500 hover:bg-white active:scale-95 transition-all group">
                      <div className="font-black text-gray-900 text-xs truncate uppercase group-hover:text-emerald-700">{p.name}</div>
                      <div className="text-[10px] font-black text-emerald-600">{formatVND(p.price)}</div>
                    </button>
                  ))}
                </div>
              </section>

              <section className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100 flex-1 flex flex-col min-h-[180px]">
                <h4 className="text-[10px] font-black text-gray-900 uppercase mb-4 tracking-widest">ĐÃ CHỌN ({booking.serviceItems?.length || 0})</h4>
                <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                  {booking.serviceItems?.map((item, idx) => (
                    <div key={`${item.productId}-${idx}`} className="flex items-center justify-between bg-emerald-50/50 p-3 rounded-xl border border-emerald-100/50">
                      <div className="flex-1 min-w-0">
                        <div className="font-black text-emerald-950 text-[11px] truncate uppercase">{item.productName}</div>
                        <div className="text-[10px] text-emerald-600 font-bold uppercase">{item.quantity} x {formatVND(item.price)}</div>
                      </div>
                      <button onClick={() => {
                        const items = (booking.serviceItems || []).filter(i => i.productId !== item.productId);
                        updateTotals(items, tempDurationSlots);
                      }} className="p-2 text-rose-500 hover:bg-rose-100 rounded-lg active:scale-90"><Trash2 className="w-5 h-5" /></button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>

        <div className="shrink-0 bg-white border-t border-gray-200 p-6 md:p-8 flex flex-col gap-6 shadow-[0_-15px_30px_rgba(0,0,0,0.08)] relative z-20" style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}>
          <div className="bg-emerald-950 rounded-[2rem] p-6 text-white flex items-center justify-between shadow-2xl">
             <div className="space-y-1">
                <div className="text-[9px] font-black text-emerald-400 uppercase tracking-widest">CẦN THANH TOÁN</div>
                <div className="text-3xl md:text-5xl font-black text-white tracking-tighter tabular-nums leading-none">{formatVND(finalPayable)}</div>
             </div>
             <div className="text-right hidden sm:block">
                <div className="text-[9px] font-black text-gray-500 uppercase">TIỀN SÂN: {formatVND(currentCourtTotal)}</div>
                <div className="text-[9px] font-black text-gray-500 uppercase">DỊCH VỤ: {formatVND(serviceTotal)}</div>
                {Number(booking.deposit) > 0 && <div className="text-[9px] font-black text-rose-500 uppercase">ĐÃ CỌC: -{formatVND(booking.deposit)}</div>}
             </div>
          </div>

          <div className="flex gap-4">
            <button onClick={onClose} className="px-4 py-5 bg-gray-100 text-gray-500 text-[10px] font-black rounded-2xl uppercase tracking-widest active:scale-95 transition-all">Hủy</button>
            <button onClick={handleQRClick} className={cn("flex-1 py-5 rounded-2xl font-black uppercase tracking-tight flex items-center justify-center gap-2 active:scale-95 transition-all shadow-xl", bankConfig.accountNo ? "bg-emerald-100 text-emerald-700 border-2 border-emerald-200" : "bg-gray-100 text-gray-400 border-2 border-dashed border-gray-300")}><QrCode className="w-6 h-6" /><span className="hidden sm:inline">THANH TOÁN QR</span><span className="sm:hidden">QR</span></button>
            <button disabled={processing} onClick={handleFinalPay} className={cn("flex-[1.5] py-5 text-white text-base md:text-xl font-black rounded-2xl shadow-2xl uppercase tracking-tight flex items-center justify-center gap-3 active:scale-95 transition-all relative overflow-hidden", processing ? "bg-emerald-900" : confirming ? "bg-amber-500 scale-105" : "bg-emerald-600 shadow-emerald-200")}>{processing ? <Loader2 className="w-8 h-8 animate-spin" /> : confirming ? "BẤM LẠI ĐỂ CHỐT!" : <><CheckCircle className="w-6 h-6 stroke-[3px]" /> <span className="hidden sm:inline">TIỀN MẶT</span><span className="sm:hidden">XONG</span></>}</button>
          </div>
        </div>

        {showQR && (
          <div className="fixed inset-0 z-[100000] bg-black/95 backdrop-blur-xl flex items-center justify-center p-6 animate-in fade-in duration-300">
            <div className="bg-white w-full max-w-sm rounded-[3rem] overflow-hidden shadow-2xl">
                <div className={cn("p-6 text-center text-white relative transition-colors duration-500", paymentFound ? "bg-emerald-500" : "bg-emerald-600")}>
                   <button onClick={() => setShowQR(false)} className="absolute top-4 right-4 p-2 bg-white/10 rounded-full hover:bg-white/20"><X className="w-6 h-6" /></button>
                   <Landmark className="w-10 h-10 mx-auto mb-2 opacity-60" />
                   <p className="text-[10px] font-black uppercase tracking-[0.2em] mb-1">{paymentFound ? 'THANH TOÁN THÀNH CÔNG!' : 'MÃ CHUYỂN KHOẢN'}</p>
                   <p className="text-3xl font-black">{formatVND(finalPayable)}</p>
                </div>
                <div className="p-8 space-y-6 text-center">
                    <div className="bg-gray-50 p-4 rounded-3xl border-2 border-dashed border-gray-200 relative min-h-[280px] flex items-center justify-center">
                        {paymentFound ? (
                          <div className="w-full aspect-square flex flex-col items-center justify-center"><div className="w-32 h-32 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-4"><CheckCircle className="w-20 h-20 stroke-[3px]" /></div><p className="font-black text-emerald-600 uppercase">Đã nhận được tiền</p></div>
                        ) : (
                          <>
                            {qrImageStatus === 'loading' && <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-50 z-10"><Loader2 className="w-10 h-10 text-emerald-600 animate-spin mb-2" /><span className="text-[10px] font-black text-gray-400 uppercase">Đang tạo mã QR...</span></div>}
                            {qrImageStatus === 'error' && <div className="absolute inset-0 flex flex-col items-center justify-center bg-rose-50 z-10 p-4"><AlertTriangle className="w-10 h-10 text-rose-500 mb-2" /><span className="text-xs font-black text-rose-700 uppercase mb-2">Lỗi tải QR</span><button onClick={() => { setQrTimestamp(Date.now()); setQrImageStatus('loading'); }} className="px-4 py-2 bg-rose-600 text-white rounded-xl text-[10px] font-black uppercase flex items-center gap-2"><RefreshCw className="w-3 h-3" /> Thử lại</button></div>}
                            <img src={qrUrl} alt="QR" className={cn("w-full h-auto rounded-xl transition-all duration-500", qrImageStatus === 'loaded' ? 'opacity-100' : 'opacity-0')} onLoad={() => setQrImageStatus('loaded')} onError={() => setQrImageStatus('error')} />
                            {isCheckingPayment && qrImageStatus === 'loaded' && <div className="absolute bottom-2 inset-x-2 bg-white/90 p-2 rounded-xl shadow-md flex items-center justify-center gap-2"><Loader2 className="w-3 h-3 text-emerald-600 animate-spin" /><span className="text-[8px] font-black text-emerald-900 uppercase">Chờ xác nhận...</span></div>}
                          </>
                        )}
                    </div>
                    {!paymentFound && (
                      <div className="space-y-4">
                        <div className="animate-in slide-in-from-bottom duration-300">
                            <p className="text-lg font-black text-gray-900 uppercase leading-tight">{String(bankConfig.accountName)}</p>
                            <p className="text-sm font-bold text-emerald-600 uppercase">{String(bankConfig.accountNo)} • {String(VIETQR_BANK_ID[bankConfig.bankId] || bankConfig.bankId).toUpperCase()}</p>
                        </div>
                        <div className="bg-emerald-50 p-4 rounded-2xl flex items-center justify-between">
                            <div className="text-left"><p className="text-[10px] font-black text-emerald-400 uppercase">NỘI DUNG</p><p className="text-lg font-black text-emerald-900">{paymentMemo}</p></div>
                            <button onClick={() => { navigator.clipboard.writeText(paymentMemo); alert("Đã copy!"); }} className="p-2 bg-emerald-600 text-white rounded-lg"><Copy className="w-4 h-4" /></button>
                        </div>
                        <div className="flex flex-col gap-3">
                          {bankConfig.apiKey && <button onClick={checkTransactions} disabled={isCheckingPayment} className="w-full py-3 bg-emerald-100 text-emerald-700 rounded-2xl font-black text-xs uppercase flex items-center justify-center gap-2 active:scale-95"><Search className={cn("w-4 h-4", isCheckingPayment && "animate-spin")} /> Kiểm tra ngay</button>}
                          <button onClick={() => setShowQR(false)} className="w-full py-4 bg-gray-900 text-white rounded-2xl font-black uppercase active:scale-95">ĐÓNG</button>
                        </div>
                      </div>
                    )}
                </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
