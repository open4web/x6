import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode} from 'react';
import {toast} from 'react-toastify';
import {tPos} from '../i18n/t';
import {CartItem, CartItemHolder} from "../common/types";
import {OrderListWatcher, PaymentWatcher} from "../common/OrderPulling";
import {dutyUserId, readLocalDuty} from "../common/shiftDuty";
import {playPosSound} from '../utils/touchSound';
import {clearPersistedCart, readPersistedCart, writePersistedCart} from '../utils/cartPersist';

export type OrderSyncStatus = 'idle' | 'syncing' | 'ready';

export type OrderFlyKind = 'paid' | 'hold' | 'resume';

export type OrderFlyEvent = {
    id: number;
    orderNo: string;
    startX: number;
    startY: number;
    kind?: OrderFlyKind;
    endX?: number;
    endY?: number;
};

export type CartLinesValue = {
    cartItems: CartItem[];
    setCartItems: React.Dispatch<React.SetStateAction<CartItem[]>>;
    holdOrders: CartItemHolder[];
    setHoldOrders: React.Dispatch<React.SetStateAction<CartItemHolder[]>>;
};

export type PosSessionValue = {
    showProductImage: boolean;
    setShowProductImage: React.Dispatch<React.SetStateAction<boolean>>;
    merchantId: string;
    setMerchantId: React.Dispatch<React.SetStateAction<string>>;
    loginStep: string;
    setLoginStep: React.Dispatch<React.SetStateAction<string>>;
    ready: boolean;
    setReady: React.Dispatch<React.SetStateAction<boolean>>;
    startReady: number;
    setStartReady: React.Dispatch<React.SetStateAction<number>>;
};

export type PosChromeValue = {
    drawerOpen: boolean;
    setDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
    orderDrawerOpen: boolean;
    setOrderDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
    dataDrawerOpen: boolean;
    setDataDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
    shiftOpen: boolean;
    setShiftOpen: React.Dispatch<React.SetStateAction<boolean>>;
    watchingOrderNo: string;
    highlightOrderNo: string;
    setHighlightOrderNo: React.Dispatch<React.SetStateAction<string>>;
    startPaymentWatch: (orderNo: string) => void;
    notifyOrderPaid: (orderNo: string) => void;
    orderFlyEvent: OrderFlyEvent | null;
    triggerOrderFly: (orderNo: string, opts?: {
        start?: {x: number; y: number};
        end?: {x: number; y: number};
        kind?: OrderFlyKind;
    }) => void;
    clearOrderFlyEvent: () => void;
    orderSyncStatus: OrderSyncStatus;
    orderSyncProgress: number;
    setOrderSyncProgress: React.Dispatch<React.SetStateAction<number>>;
    syncingOrderNo: string;
    startOrderListSync: (orderNo: string) => void;
    markOrderListReady: (orderNo: string) => void;
    resetOrderSync: () => void;
    unpaidLeave: {orderNo: string; token: number} | null;
    remindUnpaidLeave: (orderNo: string) => void;
    clearUnpaidLeave: () => void;
};

// Vite can reload this module without remounting the provider. A new createContext()
// then makes every consumer throw, including the store selector in the app bar.
function pinContext<T>(key: string): React.Context<T | undefined> {
    const host = globalThis as typeof globalThis & Record<string, React.Context<T | undefined> | undefined>;
    if (!host[key]) {
        host[key] = createContext<T | undefined>(undefined);
    }
    return host[key] as React.Context<T | undefined>;
}

const CartLinesContext = pinContext<CartLinesValue>('__x6PosCartLines');
const PosSessionContext = pinContext<PosSessionValue>('__x6PosSession');
const PosChromeContext = pinContext<PosChromeValue>('__x6PosChrome');

function useSlice<T>(context: React.Context<T | undefined>, name: string): T {
    const value = useContext(context);
    if (!value) {
        throw new Error(`${name} must be used within a CartProvider`);
    }
    return value;
}

export const useCartLines = () => useSlice(CartLinesContext, 'useCartLines');
export const usePosSession = () => useSlice(PosSessionContext, 'usePosSession');
export const usePosChrome = () => useSlice(PosChromeContext, 'usePosChrome');

const CartWatchers = () => {
    const {watchingOrderNo, notifyOrderPaid, syncingOrderNo, markOrderListReady, setOrderSyncProgress} = usePosChrome();
    return (
        <>
            <PaymentWatcher watchingOrderNo={watchingOrderNo} notifyOrderPaid={notifyOrderPaid} />
            <OrderListWatcher
                syncingOrderNo={syncingOrderNo}
                markOrderListReady={markOrderListReady}
                setOrderSyncProgress={setOrderSyncProgress}
            />
        </>
    );
};

export const MyCartProvider = ({ children }: { children: ReactNode }) => {
    const [cartItems, setCartItems] = useState<CartItem[]>(() => {
        const storeId = localStorage.getItem("current_store_id") || '';
        return readPersistedCart(storeId)?.items || [];
    });
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [orderDrawerOpen, setOrderDrawerOpen] = useState(false);
    const [showProductImage, setShowProductImage] = useState(false);
    // 门店由 StoreGate 校验权限后再写入；校验前保持为空，依赖门店的检查和接口都不会先跑。
    const [merchantId, setMerchantId] = useState('')
    const [dataDrawerOpen, setDataDrawerOpen] = useState(false);
    const [loginStep, setLoginStep] = useState<string>('password')
    const [shiftOpen, setShiftOpen] = useState(false);
    // 只读当前账号在当前门店的缓存。真正是否开班以服务端核对为准。
    const [ready, setReady] = useState<boolean>(() => readLocalDuty(dutyUserId(), merchantId).ready);
    const [startReady, setStartReady] = useState<number>(() => readLocalDuty(dutyUserId(), merchantId).start);

    const [holdOrders, setHoldOrders] = useState<CartItemHolder[]>(
        JSON.parse(localStorage.getItem("holdOrders") || "[]")
    );
    const [watchingOrderNo, setWatchingOrderNo] = useState('');
    const [highlightOrderNo, setHighlightOrderNo] = useState('');
    const lastPaidRef = useRef('');

    const startPaymentWatch = useCallback((orderNo: string) => {
        if (!orderNo || lastPaidRef.current === orderNo) {
            return;
        }
        setWatchingOrderNo(orderNo);
    }, []);

    const [orderFlyEvent, setOrderFlyEvent] = useState<OrderFlyEvent | null>(null);

    const triggerOrderFly = useCallback((orderNo: string, opts?: {
        start?: {x: number; y: number};
        end?: {x: number; y: number};
        kind?: OrderFlyKind;
    }) => {
        setOrderFlyEvent({
            id: Date.now(),
            orderNo,
            startX: opts?.start?.x ?? window.innerWidth - 220,
            startY: opts?.start?.y ?? window.innerHeight / 2,
            endX: opts?.end?.x,
            endY: opts?.end?.y,
            kind: opts?.kind || 'paid',
        });
    }, []);

    const clearOrderFlyEvent = useCallback(() => {
        setOrderFlyEvent(null);
    }, []);

    const [orderSyncStatus, setOrderSyncStatus] = useState<OrderSyncStatus>('idle');
    const [orderSyncProgress, setOrderSyncProgress] = useState(0);
    const [syncingOrderNo, setSyncingOrderNo] = useState('');

    const notifyOrderPaid = useCallback((orderNo: string) => {
        if (!orderNo || lastPaidRef.current === orderNo) {
            return;
        }
        lastPaidRef.current = orderNo;
        playPosSound('success');
        toast.success(tPos('pay.success'), {position: "top-center", autoClose: 2000});
        setWatchingOrderNo('');
        setDrawerOpen(false);
        triggerOrderFly(orderNo, {
            start: {
                x: window.innerWidth / 2,
                y: window.innerHeight / 2,
            },
            kind: 'paid',
        });
    }, [triggerOrderFly]);

    const startOrderListSync = useCallback((orderNo: string) => {
        if (!orderNo) {
            return;
        }
        setSyncingOrderNo(orderNo);
        setOrderSyncStatus('syncing');
        setOrderSyncProgress(0);
    }, []);

    const markOrderListReady = useCallback((orderNo: string) => {
        setHighlightOrderNo(orderNo);
        setSyncingOrderNo('');
        setOrderSyncStatus('ready');
        setOrderSyncProgress(100);
    }, []);

    const resetOrderSync = useCallback(() => {
        setOrderSyncStatus('idle');
        setOrderSyncProgress(0);
        setSyncingOrderNo('');
    }, []);

    const [unpaidLeave, setUnpaidLeave] = useState<{orderNo: string; token: number} | null>(null);
    const remindUnpaidLeave = useCallback((orderNo: string) => {
        const id = orderNo.trim();
        if (!id) {
            return;
        }
        setUnpaidLeave({orderNo: id, token: Date.now()});
    }, []);
    const clearUnpaidLeave = useCallback(() => setUnpaidLeave(null), []);

    useEffect(() => {
        if (!merchantId) {
            return;
        }
        if (!cartItems.length) {
            clearPersistedCart(merchantId);
            return;
        }
        writePersistedCart(merchantId, cartItems);
    }, [merchantId, cartItems]);

    useEffect(() => {
        if (!merchantId) {
            return;
        }
        const saved = readPersistedCart(merchantId);
        if (saved?.items?.length) {
            setCartItems(saved.items);
        }
    }, [merchantId]);

    const linesValue = useMemo<CartLinesValue>(() => ({
        cartItems,
        setCartItems,
        holdOrders,
        setHoldOrders,
    }), [cartItems, holdOrders]);

    const sessionValue = useMemo<PosSessionValue>(() => ({
        showProductImage,
        setShowProductImage,
        merchantId,
        setMerchantId,
        loginStep,
        setLoginStep,
        ready,
        setReady,
        startReady,
        setStartReady,
    }), [showProductImage, merchantId, loginStep, ready, startReady]);

    const chromeValue = useMemo<PosChromeValue>(() => ({
        drawerOpen,
        setDrawerOpen,
        orderDrawerOpen,
        setOrderDrawerOpen,
        dataDrawerOpen,
        setDataDrawerOpen,
        shiftOpen,
        setShiftOpen,
        watchingOrderNo,
        highlightOrderNo,
        setHighlightOrderNo,
        startPaymentWatch,
        notifyOrderPaid,
        orderFlyEvent,
        triggerOrderFly,
        clearOrderFlyEvent,
        orderSyncStatus,
        orderSyncProgress,
        setOrderSyncProgress,
        syncingOrderNo,
        startOrderListSync,
        markOrderListReady,
        resetOrderSync,
        unpaidLeave,
        remindUnpaidLeave,
        clearUnpaidLeave,
    }), [
        drawerOpen,
        orderDrawerOpen,
        dataDrawerOpen,
        shiftOpen,
        watchingOrderNo,
        highlightOrderNo,
        startPaymentWatch,
        notifyOrderPaid,
        orderFlyEvent,
        triggerOrderFly,
        clearOrderFlyEvent,
        orderSyncStatus,
        orderSyncProgress,
        syncingOrderNo,
        startOrderListSync,
        markOrderListReady,
        resetOrderSync,
        unpaidLeave,
        remindUnpaidLeave,
        clearUnpaidLeave,
    ]);

    return (
        <PosSessionContext.Provider value={sessionValue}>
            <CartLinesContext.Provider value={linesValue}>
                <PosChromeContext.Provider value={chromeValue}>
                    <CartWatchers />
                    {children}
                </PosChromeContext.Provider>
            </CartLinesContext.Provider>
        </PosSessionContext.Provider>
    );
};
