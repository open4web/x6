import * as React from 'react';
import {Badge, Box, Button, CircularProgress, Fab, Grid, Paper, Typography} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import MyProducts from "../home/Components/MyProducts";
import { toast } from "react-toastify";
import {useTranslate} from 'react-admin';
import MyCartDrawer from "../home/Components/MyCartDrawer";
import { useCartLines, usePosChrome, usePosSession } from "../../dataProvider/MyCartProvider";
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import TableRestaurantIcon from '@mui/icons-material/TableRestaurant';
import GradingIcon from '@mui/icons-material/Grading';
import {AfterOpen} from "../../common/AfterOpen";
import MyOrderDrawer from "../home/Components/MyOrderDrawer";
import {CartItem} from "../../common/types";
import {invalidateCatalog, lookupProductUnitPrice} from "../../utils/catalogCache";
import {resolveUnitPrice} from "../../utils/comboMatch";
import {cartPanelWidth, useCartStyle} from "../../layout/cartStyle";
import {readDeviceId} from "../../utils/deviceId";
import {DEVICE_BLOCKED_EVENT, isDeviceBlocked} from "../../utils/deviceGuard";
import {probeDeviceAllowed} from "../../utils/deviceProbe";
import {useCallback, useEffect, useRef, useState} from "react";
import AssuredWorkloadIcon from '@mui/icons-material/AssuredWorkload';
import OrderFlyOverlay from "../home/Components/OrderFlyOverlay";
import UnpaidLeaveHint from "../../common/checkout/UnpaidLeaveHint";

const MyDataDrawer = React.lazy(() => import('./MyDataDrawer'));
const HandoverPageDrawer = React.lazy(() => import('../Shift/Handover'));
const RechargeCardSelector = React.lazy(() => import('../../common/RechargeCardSelector'));
const TablePicker = React.lazy(() => import('../../common/TablePicker'));

function DeferredPanelFallback() {
    return (
        <Box sx={{position: 'fixed', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 1500}}>
            <CircularProgress />
        </Box>
    );
}

export const MyHome = () => {
    const {cartItems, setCartItems} = useCartLines();
    const {ready, merchantId} = usePosSession();
    const {
        drawerOpen, setDrawerOpen, setOrderDrawerOpen, dataDrawerOpen, shiftOpen,
        orderFlyEvent, orderDrawerOpen, startOrderListSync, orderSyncStatus, orderSyncProgress,
        resetOrderSync, clearOrderFlyEvent, unpaidLeave, setHighlightOrderNo,
        clearUnpaidLeave,
    } = usePosChrome();
    const cartRef = useRef(cartItems);
    cartRef.current = cartItems;
    const translate = useTranslate();
    const [cartStyle] = useCartStyle();
    const cartWidth = cartPanelWidth(cartStyle);
    const fabRight = drawerOpen ? cartWidth + 16 : 16;
    const [clearCartSignal, setClearCartSignal] = useState(false);
    const [rechargeOpen, setRechargeOpen] = useState(false);
    const [seatBoardOpen, setSeatBoardOpen] = useState(false);
    const [inboundOrders, setInboundOrders] = useState(0);
    const [fabPulse, setFabPulse] = useState(false);
    const [mountSales, setMountSales] = useState(false);
    const [mountHandover, setMountHandover] = useState(false);
    const [mountRecharge, setMountRecharge] = useState(false);
    const [deviceBlocked, setDeviceBlocked] = useState(() => isDeviceBlocked());
    const orderFabRef = useRef<HTMLButtonElement>(null);
    // Stay unmounted until first open, then keep mounted so a later close does not drop the panel.
    if (dataDrawerOpen && !mountSales) {
        setMountSales(true);
    }
    if (shiftOpen && !mountHandover) {
        setMountHandover(true);
    }
    if (rechargeOpen && !mountRecharge) {
        setMountRecharge(true);
    }

    useEffect(() => {
        const sync = () => setDeviceBlocked(isDeviceBlocked());
        window.addEventListener(DEVICE_BLOCKED_EVENT, sync);
        return () => window.removeEventListener(DEVICE_BLOCKED_EVENT, sync);
    }, []);

    const recheckDevice = useCallback(async () => {
        const ok = await probeDeviceAllowed(merchantId);
        if (ok && merchantId) {
            invalidateCatalog(merchantId);
        }
        return ok;
    }, [merchantId]);

    useEffect(() => {
        if (!deviceBlocked) {
            return;
        }
        let stopped = false;
        const run = () => {
            if (stopped || document.visibilityState === 'hidden') {
                return;
            }
            void recheckDevice();
        };
        run();
        const timer = window.setInterval(run, 8000);
        window.addEventListener('focus', run);
        document.addEventListener('visibilitychange', run);
        return () => {
            stopped = true;
            window.clearInterval(timer);
            window.removeEventListener('focus', run);
            document.removeEventListener('visibilitychange', run);
        };
    }, [deviceBlocked, recheckDevice]);

    const guardOrdering = () => {
        if (deviceBlocked) {
            toast.warning(translate('pos.device.blocked'), {position: 'top-center', autoClose: 2200});
            return false;
        }
        if (ready) {
            return true;
        }
        toast.warning(translate('pos.lock.toast'), {position: 'top-center', autoClose: 2200});
        return false;
    };

    const handleClick = useCallback((item: CartItem) => {
        if (deviceBlocked) {
            toast.warning(translate('pos.device.blocked'), {position: 'top-center', autoClose: 2200});
            return;
        }
        if (!ready) {
            toast.warning(translate('pos.lock.toast'), {position: 'top-center', autoClose: 2200});
            return;
        }

        const unit = resolveUnitPrice(item) || lookupProductUnitPrice(merchantId, item.id);
        const priced: CartItem = {
            ...item,
            origin_price: item.origin_price || unit,
            price: Number(item.price) > 0 ? item.price : unit,
        };
        const existingItem = cartRef.current.find((cartItem: CartItem) => cartItem.id === priced.id && cartItem.desc === priced.desc);

        if (existingItem) {
            setCartItems((prevCart) =>
                prevCart.map((cartItem: CartItem) =>
                    cartItem.id === priced.id && cartItem.desc === priced.desc
                        ? { ...cartItem, quantity: (cartItem.quantity || 1) + 1, price: cartItem.price || priced.price, origin_price: cartItem.origin_price || priced.origin_price }
                        : cartItem
                )
            );
            toast.success(translate('pos.cart.qty_up', {name: priced.name}), { position: "top-center", autoClose: 900, toastId: 'cart-qty' });
        } else {
            setCartItems((prevCart) => [...prevCart, { ...priced, quantity: 1 }]);
            toast.success(translate('pos.cart.added'), { position: "top-center", autoClose: 900, toastId: 'cart-add' });
        }
    }, [deviceBlocked, merchantId, ready, setCartItems, translate]);

    // clearCartSignal
    // 当 cartItems 为空时，触发 clearCartSignal
    useEffect(() => {
        if (cartItems.length === 0) {
            setClearCartSignal(true); // 触发信号
        } else {
            setClearCartSignal(false); // 重置信号
        }
    }, [cartItems]);

    useEffect(() => {
        if (orderDrawerOpen) {
            setInboundOrders(0);
            if (orderSyncStatus === 'ready') {
                const timer = window.setTimeout(() => resetOrderSync(), 400);
                return () => window.clearTimeout(timer);
            }
        }
    }, [orderDrawerOpen, orderSyncStatus, resetOrderSync]);

    const handleOrderArrived = useCallback((orderNo: string, kind?: string) => {
        if (kind === 'paid' || !kind) {
            setInboundOrders(count => count + 1);
            setFabPulse(true);
            window.setTimeout(() => setFabPulse(false), 700);
            startOrderListSync(orderNo);
        }
        clearOrderFlyEvent();
    }, [startOrderListSync, clearOrderFlyEvent]);

    return (
        <Grid container spacing={2} mt={1}>
            <Grid item xs={12} md={12}>
                <React.Fragment>
                    <MyCartDrawer />
                    <MyOrderDrawer/>
                    {mountSales && (
                        <React.Suspense fallback={<DeferredPanelFallback />}>
                            <MyDataDrawer />
                        </React.Suspense>
                    )}
                    <OrderFlyOverlay
                        event={dataDrawerOpen && (!orderFlyEvent?.kind || orderFlyEvent.kind === 'paid') ? null : orderFlyEvent}
                        targetEl={orderFabRef.current}
                        onArrived={handleOrderArrived}
                    />
                    {mountHandover && (
                        <React.Suspense fallback={<DeferredPanelFallback />}>
                            <HandoverPageDrawer />
                        </React.Suspense>
                    )}
                    {mountRecharge && (
                        <React.Suspense fallback={<DeferredPanelFallback />}>
                            <RechargeCardSelector
                                modal={true}
                                open={rechargeOpen}
                                onClose={() => setRechargeOpen(false)}
                                onSuccess={() => undefined}
                            />
                        </React.Suspense>
                    )}
                    {/* 仅在 dataDrawerOpen 为 false 时渲染以下部分 */}
                    {!dataDrawerOpen && (
                        <>
                            {deviceBlocked && (
                                <Paper
                                    elevation={0}
                                    sx={{
                                        mb: 2,
                                        mx: 1,
                                        px: 2.5,
                                        py: 1.75,
                                        borderRadius: 2,
                                        border: '1px solid #ef9a9a',
                                        bgcolor: '#ffebee',
                                    }}
                                >
                                    <Typography sx={{fontWeight: 700, color: '#b71c1c'}}>
                                        {translate('pos.device.title')}
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary">
                                        {translate('pos.device.body')}
                                    </Typography>
                                    <Typography sx={{mt: 1, fontFamily: 'monospace', fontWeight: 800}}>
                                        {translate('pos.device.id')}: {readDeviceId()}
                                    </Typography>
                                    <Button
                                        size="small"
                                        variant="outlined"
                                        color="error"
                                        sx={{mt: 1.25}}
                                        onClick={() => { void recheckDevice(); }}
                                    >
                                        {translate('pos.device.retry', {_: '重新检查'})}
                                    </Button>
                                </Paper>
                            )}
                            {!ready && (
                                <Paper
                                    elevation={0}
                                    sx={{
                                        mb: 2,
                                        mx: 1,
                                        px: 2.5,
                                        py: 1.75,
                                        borderRadius: 2,
                                        border: '1px solid #ffe0b2',
                                        bgcolor: '#fff8e1',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 2,
                                    }}
                                >
                                    <Box>
                                        <Typography sx={{fontWeight: 700, color: '#e65100'}}>
                                            {translate('pos.lock.title')}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            {translate('pos.lock.body')}
                                        </Typography>
                                    </Box>
                                </Paper>
                            )}
                            <Box
                                sx={{
                                    pointerEvents: ready && !deviceBlocked ? 'auto' : 'none',
                                    filter: ready && !deviceBlocked ? 'none' : 'grayscale(0.25)',
                                    opacity: ready && !deviceBlocked ? 1 : 0.55,
                                    pr: drawerOpen ? `${cartWidth}px` : 0,
                                    transition: 'padding-right 200ms ease',
                                }}
                            >
                                <MyProducts handleClick={handleClick} clearCartSignal={clearCartSignal} />
                            </Box>

                            {/* Floating Action Button */}
                            <Fab
                                aria-label="Expand"
                                color="inherit"
                                sx={{
                                    position: 'fixed',
                                    bottom: 16,
                                    right: fabRight,
                                    zIndex: 1300,
                                    transition: 'right 200ms ease',
                                }}
                                onClick={() => setRechargeOpen(true)}
                            >
                                <AssuredWorkloadIcon fontSize="large" color={'info'} />
                            </Fab>
                            <Box
                                sx={{
                                    position: 'fixed',
                                    bottom: 80,
                                    right: fabRight,
                                    zIndex: 1300,
                                    width: 56,
                                    height: 56,
                                    transition: 'right 200ms ease',
                                }}
                            >
                                {orderSyncStatus !== 'idle' && (
                                    <>
                                        <CircularProgress
                                            variant="determinate"
                                            value={100}
                                            size={56}
                                            thickness={2}
                                            sx={{
                                                position: 'absolute',
                                                top: 0,
                                                left: 0,
                                                color: 'rgba(0,0,0,0.12)',
                                                pointerEvents: 'none',
                                            }}
                                        />
                                        <CircularProgress
                                            variant="determinate"
                                            value={orderSyncStatus === 'ready' ? 100 : orderSyncProgress}
                                            size={56}
                                            thickness={2}
                                            sx={{
                                                position: 'absolute',
                                                top: 0,
                                                left: 0,
                                                color: orderSyncStatus === 'ready' ? '#2e7d32' : '#fb8c00',
                                                pointerEvents: 'none',
                                                '& .MuiCircularProgress-circle': {
                                                    transition: 'stroke-dashoffset 0.4s linear',
                                                },
                                            }}
                                        />
                                    </>
                                )}
                                <Fab
                                    ref={orderFabRef}
                                    aria-label="查看订单"
                                    color="inherit"
                                    sx={{
                                        width: 56,
                                        height: 56,
                                        boxShadow: unpaidLeave || fabPulse ? '0 0 0 8px rgba(255,152,0,0.28)' : undefined,
                                        animation: unpaidLeave ? 'orderListNudge 1.1s ease-out infinite' : undefined,
                                        '@keyframes orderListNudge': {
                                            '0%': {boxShadow: '0 0 0 0 rgba(255,152,0,0.55)'},
                                            '100%': {boxShadow: '0 0 0 16px rgba(255,152,0,0)'},
                                        },
                                    }}
                                    onClick={() => {
                                        if (unpaidLeave) {
                                            setHighlightOrderNo(unpaidLeave.orderNo);
                                            clearUnpaidLeave();
                                        }
                                        setOrderDrawerOpen(true);
                                    }}
                                >
                                    {orderSyncStatus === 'ready' ? (
                                        <CheckIcon sx={{fontSize: 32, color: '#2e7d32'}} />
                                    ) : (
                                        <Badge badgeContent={orderSyncStatus === 'idle' ? inboundOrders : 0} color="error">
                                            <GradingIcon fontSize="large" color={'warning'} />
                                        </Badge>
                                    )}
                                </Fab>
                            </Box>
                            <Fab
                                aria-label="Expand"
                                color="inherit"
                                data-fly-target="cart"
                                sx={{
                                    position: 'fixed',
                                    bottom: 208,
                                    right: fabRight,
                                    zIndex: 1300,
                                    transition: 'right 200ms ease',
                                }}
                                disabled={!ready}
                                onClick={() => {
                                    if (!guardOrdering()) {
                                        return;
                                    }
                                    setDrawerOpen(!drawerOpen);
                                }}
                            >
                                <Badge
                                    badgeContent={cartItems.reduce((sum, item) => sum + (item.quantity || 0), 0)}
                                    color="error"
                                    max={99}
                                >
                                    <ShoppingCartIcon fontSize="large" color={ready ? 'error' : 'disabled'} />
                                </Badge>
                            </Fab>
                            <Fab
                                aria-label={translate('pos.cart.view_seats')}
                                color="inherit"
                                sx={{
                                    position: 'fixed',
                                    bottom: 144,
                                    right: fabRight,
                                    zIndex: 1300,
                                    transition: 'right 200ms ease',
                                }}
                                onClick={() => setSeatBoardOpen(true)}
                            >
                                <TableRestaurantIcon fontSize="large" color="primary" />
                            </Fab>
                            <UnpaidLeaveHint fabRight={fabRight} />
                            <AfterOpen open={seatBoardOpen}>
                                <TablePicker
                                    open={seatBoardOpen}
                                    setOpen={setSeatBoardOpen}
                                    storeId={merchantId || localStorage.getItem('current_store_id') || ''}
                                    onSave={(value) => {
                                        if (value.tableNo) {
                                            localStorage.setItem('ticketNumber', value.tableNo);
                                        }
                                        if (value.seatId) {
                                            localStorage.setItem('selectedSeatId', value.seatId);
                                        }
                                    }}
                                />
                            </AfterOpen>
                        </>
                    )}
                </React.Fragment>
            </Grid>
        </Grid>
    );
};