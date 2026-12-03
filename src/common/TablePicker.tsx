import * as React from 'react';
import {
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Tab,
    Tabs,
    Typography,
} from '@mui/material';
import {useTranslate} from 'react-admin';
import {toast} from 'react-toastify';
import axios from 'axios';
import NumericKeyboardDialog from './NumericKeyboardDialog';
import {AfterOpen} from './AfterOpen';
import MyOrderDetail, {OpenReason} from './MyOrderDetail';
import {useFetchData} from './FetchData';
import {usePosChrome} from '../dataProvider/MyCartProvider';
import {Order} from '../pages/home/Components/types';
import {findSeatsByTypedNo, formatElapsed, liveElapsed, readStoreTables, sameTableToken, seatLabel, seatZone, StoreSeat, writeStoreTables} from '../utils/storeCache';
import {findActiveManualPlate, manualPlateSecondsLeft, rememberManualPlate, releaseUnorderedManualPlate} from '../utils/manualPlate';
import {holdKey, holdPhase, occupiedStartSec, readHoldExtras, SEATS_CHANGED} from '../utils/seatHold';
import {playPosSound} from '../utils/touchSound';

const PaymentDialog = React.lazy(() => import('./PaymentDialog'));

export type TableSaveValue = {
    tableNo: string;
    seatId?: string;
    people?: number;
    intent?: 'open' | 'add' | 'order';
};

type Props = {
    open: boolean;
    setOpen: React.Dispatch<React.SetStateAction<boolean>>;
    storeId: string;
    onSave: (value: TableSaveValue) => void;
};

const statusColor: Record<number, string> = {
    0: '#2e7d32',
    1: '#ed6c02',
    2: '#1565c0',
    3: '#9e9e9e',
};

function authHeaders() {
    const cookie = localStorage.getItem('cookie') || '';
    return {'Content-Type': 'application/json', Cookies: cookie, Authorization: cookie};
}

function unwrapOrder(payload: any): Order | null {
    if (!payload) {
        return null;
    }
    if (payload.identity || typeof payload.status === 'number') {
        return payload;
    }
    if (payload.data && (payload.data.identity || typeof payload.data.status === 'number')) {
        return payload.data;
    }
    if (Array.isArray(payload) && payload[0]) {
        return payload[0];
    }
    if (Array.isArray(payload?.data) && payload.data[0]) {
        return payload.data[0];
    }
    return null;
}

function unwrapSeats(payload: any): StoreSeat[] {
    if (Array.isArray(payload)) {
        return payload;
    }
    if (Array.isArray(payload?.data)) {
        return payload.data;
    }
    return [];
}

function todayRange() {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    return {
        start: `${day} 00:00:00`,
        end: `${day} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
    };
}

export default function TablePicker({open, setOpen, storeId, onSave}: Props) {
    const translate = useTranslate();
    const {fetchData} = useFetchData();
    const {setDrawerOpen} = usePosChrome();
    const [store, setStore] = React.useState(() => readStoreTables(storeId));
    const seats = store?.seats || [];
    const hasSeats = seats.length > 0;
    const [tab, setTab] = React.useState(hasSeats ? 0 : 1);
    const [selected, setSelected] = React.useState<StoreSeat | null>(null);
    const [tick, setTick] = React.useState(0);
    const [acting, setActing] = React.useState(false);
    const [payOrder, setPayOrder] = React.useState<Order | null>(null);
    const [detailOrder, setDetailOrder] = React.useState<Order | null>(null);
    const billedSeatRef = React.useRef<StoreSeat | null>(null);

    const applySeats = (list: StoreSeat[], keepId?: string) => {
        const cached = readStoreTables(storeId) || store;
        const next = {
            ...cached,
            id: storeId,
            name: cached?.name || store?.name || '',
            layout: cached?.layout || store?.layout,
            seats: list,
        };
        writeStoreTables(storeId, next);
        setStore(next);
        const id = keepId || selected?.id;
        setSelected(list.find(item => item.id === id) || null);
    };

    React.useEffect(() => {
        if (!open || !storeId) {
            return;
        }
        const cached = readStoreTables(storeId);
        setStore(cached);
        const load = async () => {
            try {
                const response = await axios.get(`/v1/hlj/store/seat/${storeId}`, {headers: authHeaders()});
                applySeats(unwrapSeats(response.data), localStorage.getItem('selectedSeatId') || undefined);
            } catch {
                setStore(cached);
            }
        };
        load();
        const timer = window.setInterval(() => setTick(value => value + 1), 1000);
        const onSeats = () => {
            const cached = readStoreTables(storeId);
            if (cached) {
                setStore(cached);
                setSelected(prev => cached.seats?.find(item => item.id === (prev?.id || localStorage.getItem('selectedSeatId'))) || null);
            }
        };
        window.addEventListener(SEATS_CHANGED, onSeats);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener(SEATS_CHANGED, onSeats);
        };
    }, [open, storeId]);

    React.useEffect(() => {
        if (!open) {
            return;
        }
        setTab(hasSeats ? 0 : 1);
        const savedId = localStorage.getItem('selectedSeatId');
        setSelected(seats.find(item => item.id === savedId) || selected || null);
    }, [open, hasSeats]);

    const cols = Math.max(1, store?.layout?.cols || 6);
    const rows = Math.max(1, store?.layout?.rows || Math.ceil(seats.length / cols) || 1);

    const cells = React.useMemo(() => {
        const holdExtras = readHoldExtras(storeId);
        const nowSec = Math.floor(Date.now() / 1000);
        return Array.from({length: cols * rows}, (_, index) => {
            const x = (index % cols) + 1;
            const y = Math.floor(index / cols) + 1;
            const seat = seats.find((item, seatIndex) => {
                const sx = Number(item.x) || ((seatIndex % cols) + 1);
                const sy = Number(item.y) || (Math.floor(seatIndex / cols) + 1);
                return sx === x && sy === y;
            });
            const start = seat ? occupiedStartSec(seat) : 0;
            const phase = seat && start ? holdPhase(start, holdExtras[holdKey(seat.id, start)] || 0, nowSec) : 'ok';
            return {x, y, seat, overtime: phase !== 'ok'};
        });
    }, [seats, cols, rows, tick, storeId]);

    const takeManualPlate = (tableNo: string) => {
        const prev = localStorage.getItem('ticketNumber') || '';
        if (prev && !sameTableToken(prev, tableNo)) {
            releaseUnorderedManualPlate(storeId, prev);
        }
        rememberManualPlate(storeId, tableNo);
    };

    const bindSeat = (seat: StoreSeat, intent: TableSaveValue['intent']) => {
        const tableNo = seatLabel(seat, store?.layout?.qr_display);
        const prev = localStorage.getItem('ticketNumber') || '';
        if (prev) {
            releaseUnorderedManualPlate(storeId, prev);
        }
        localStorage.setItem('selectedSeatId', seat.id);
        localStorage.setItem('ticketNumber', tableNo);
        if (seat.capacity && !localStorage.getItem('peopleNumber')) {
            localStorage.setItem('peopleNumber', String(seat.capacity));
        }
        onSave({tableNo, seatId: seat.id, people: seat.capacity, intent});
        setOpen(false);
        setDrawerOpen(true);
    };

    const patchSeat = async (seat: StoreSeat, status: number) => {
        setActing(true);
        try {
            const response = await axios.put(`/v1/hlj/store/seat/${storeId}`, {
                id: seat.id,
                status,
            }, {headers: authHeaders()});
            const list = unwrapSeats(response.data);
            if (list.length) {
                applySeats(list, seat.id);
            } else {
                applySeats(seats.map(item => item.id === seat.id ? {
                    ...item,
                    status,
                    order_no: status === 0 ? '' : item.order_no,
                    occupied_at: status === 1 ? Math.floor(Date.now() / 1000) : 0,
                    reserved_at: status === 2 ? Math.floor(Date.now() / 1000) : 0,
                } : item), seat.id);
            }
            return true;
        } catch {
            toast.error(translate('pos.common.failed', {text: seatLabel(seat, store?.layout?.qr_display)}), {position: 'top-center', autoClose: 1800});
            return false;
        } finally {
            setActing(false);
        }
    };

    const fetchOrderForSeat = async (seat: StoreSeat) => {
        const tableNo = seatLabel(seat, store?.layout?.qr_display);
        if (seat.order_no) {
            try {
                const response = await axios.get(`/v1/hlj/order/pos/${seat.order_no}`, {headers: authHeaders()});
                const order = unwrapOrder(response.data);
                if (order) {
                    return order;
                }
            } catch {
                // fall through to list lookup
            }
            try {
                const response = await axios.get('/v1/hlj/order/pos?filter=' + JSON.stringify({order_no: seat.order_no}), {
                    headers: authHeaders(),
                });
                const order = unwrapOrder(response.data);
                if (order) {
                    return order;
                }
            } catch {
                // fall through
            }
        }
        const range = todayRange();
        const response = await axios.get('/v1/hlj/order/pos?filter=' + JSON.stringify({
            start_gte: range.start,
            end_lte: range.end,
            onlyMyOrder: 0,
        }), {headers: authHeaders()});
        const list = Array.isArray(response.data) ? response.data : (response.data?.data || []);
        const matched = (list as Order[]).filter(item => {
            const no = String(item?.identity?.table_no || (item as any)?.seat || '');
            return no === tableNo || no === seat.id || no === seat.name || no === (seat.table_no || '');
        });
        return matched.find(item => item.status === 0) || matched[0] || null;
    };

    const checkoutSeat = async (seat: StoreSeat) => {
        setActing(true);
        try {
            const order = await fetchOrderForSeat(seat);
            if (!order?.identity?.order_no) {
                toast.warning(translate('pos.seat.no_order'), {position: 'top-center', autoClose: 1800});
                return;
            }
            billedSeatRef.current = seat;
            setSelected(seat);
            setOpen(false);
            if (order.status === 0) {
                setPayOrder(order);
            } else {
                setDetailOrder(order);
            }
        } catch {
            toast.error(translate('pos.seat.checkout_fail'), {position: 'top-center', autoClose: 1800});
        } finally {
            setActing(false);
        }
    };

    const hintKey = (status: number) => {
        if (status === 1) {
            return 'pos.seat.checkout';
        }
        if (status === 2) {
            return 'pos.seat.seat_in';
        }
        if (status === 0) {
            return 'pos.seat.open';
        }
        return '';
    };

    const status = Number(selected?.status) || 0;

    return (
        <>
            <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="lg">
                <DialogTitle>{translate('pos.cart.pick_table')}</DialogTitle>
                <DialogContent>
                    <Tabs value={tab} onChange={(_, value) => setTab(value)} sx={{mb: 1.5}}>
                        <Tab label={translate('pos.cart.pick_seat')} disabled={!hasSeats} />
                        <Tab label={translate('pos.cart.table_no')} />
                    </Tabs>

                    {tab === 0 && (
                        <>
                            <Box sx={{display: 'flex', gap: 1, mb: 1.5, flexWrap: 'wrap'}}>
                                {[
                                    {id: 0, key: 'empty'},
                                    {id: 1, key: 'busy'},
                                    {id: 2, key: 'reserved'},
                                    {id: 3, key: 'disabled'},
                                ].map(item => (
                                    <Chip
                                        key={item.id}
                                        size="small"
                                        label={translate(`pos.seat.${item.key}`)}
                                        sx={{bgcolor: statusColor[item.id], color: '#fff', fontWeight: 700}}
                                    />
                                ))}
                            </Box>
                            {!hasSeats ? (
                                <Typography color="text.secondary">{translate('pos.seat.none')}</Typography>
                            ) : (
                                <Box
                                    sx={{
                                        display: 'grid',
                                        gridTemplateColumns: `repeat(${cols}, minmax(96px, 1fr))`,
                                        gap: 1,
                                    }}
                                >
                                    {cells.map(cell => {
                                        const seat = cell.seat;
                                        if (!seat) {
                                            return <Box key={`${cell.x}-${cell.y}`} sx={{minHeight: 92, borderRadius: 1, bgcolor: '#f5f5f5'}} />;
                                        }
                                        const off = seat.status === 3;
                                        const active = selected?.id === seat.id;
                                        const elapsed = seat.status === 1 || seat.status === 2 ? liveElapsed(seat) : 0;
                                        const hint = cell.overtime ? 'pos.seat.overtime_mark' : hintKey(Number(seat.status) || 0);
                                        return (
                                            <Box
                                                key={seat.id}
                                                onClick={() => {
                                                    if (off) {
                                                        playPosSound('deny');
                                                        return;
                                                    }
                                                    playPosSound('tap');
                                                    setSelected(seat);
                                                }}
                                                sx={{
                                                    minHeight: 108,
                                                    p: 1.25,
                                                    borderRadius: 2,
                                                    cursor: off ? 'not-allowed' : 'pointer',
                                                    bgcolor: cell.overtime ? '#c62828' : statusColor[Number(seat.status) || 0],
                                                    color: '#fff',
                                                    outline: active ? '3px solid #111' : 'none',
                                                    outlineOffset: 2,
                                                    opacity: off ? 0.45 : 1,
                                                    transition: 'transform 90ms ease',
                                                    WebkitTapHighlightColor: 'transparent',
                                                    '&:active': off ? undefined : {transform: 'scale(0.96)'},
                                                }}
                                            >
                                                <Typography sx={{fontWeight: 800, fontSize: '1rem'}} noWrap>
                                                    {seatLabel(seat, store?.layout?.qr_display)}
                                                </Typography>
                                                <Typography variant="caption" sx={{display: 'block', opacity: 0.92}}>
                                                    {translate('pos.seat.capacity', {count: seat.capacity || 2})}
                                                    {seatZone(seat.area) ? ` · ${seatZone(seat.area)}` : ''}
                                                </Typography>
                                                {(seat.status === 1 || seat.status === 2) && (
                                                    <Typography variant="caption" sx={{display: 'block', fontWeight: 700}}>
                                                        {formatElapsed(elapsed)}
                                                        {seat.order_no ? ` · ${String(seat.order_no).slice(-6)}` : ''}
                                                    </Typography>
                                                )}
                                                {hint && (
                                                    <Typography variant="caption" sx={{display: 'block', fontWeight: 800, mt: 0.25}}>
                                                        {translate(hint)}
                                                    </Typography>
                                                )}
                                            </Box>
                                        );
                                    })}
                                </Box>
                            )}
                        </>
                    )}

                    {tab === 1 && (
                        <NumericKeyboardDialog
                            open={open}
                            setOpen={setOpen}
                            onSave={(value) => {
                                takeManualPlate(value);
                                localStorage.removeItem('selectedSeatId');
                                localStorage.setItem('ticketNumber', value);
                                onSave({tableNo: value, intent: 'order'});
                                setDrawerOpen(true);
                            }}
                            title={translate('pos.cart.table_no')}
                            min={1}
                            max={999}
                            wide
                            inline
                            hintForValue={value => {
                                const matches = findSeatsByTypedNo(seats, value, store?.layout?.qr_display);
                                if (!matches.length) {
                                    const plate = findActiveManualPlate(storeId, value);
                                    if (!plate) {
                                        return null;
                                    }
                                    const min = Math.max(1, Math.ceil(manualPlateSecondsLeft(plate, Math.floor(Date.now() / 1000)) / 60));
                                    return {
                                        tone: 'warning' as const,
                                        text: translate('pos.table_dup.plate', {no: value, min}),
                                    };
                                }
                                if (matches.length > 1) {
                                    return {
                                        tone: 'warning',
                                        text: translate('pos.table_dup.many', {count: matches.length}),
                                        actionLabel: translate('pos.table_dup.pick'),
                                        onAction: () => setTab(0),
                                    };
                                }
                                const seat = matches[0];
                                const no = seatLabel(seat, store?.layout?.qr_display) || value;
                                const seatStatus = Number(seat.status) || 0;
                                if (seatStatus === 1) {
                                    return {
                                        tone: 'warning',
                                        text: translate('pos.table_dup.busy', {no}),
                                        actionLabel: translate('pos.seat.add'),
                                        onAction: () => bindSeat(seat, 'add'),
                                    };
                                }
                                if (seatStatus === 2) {
                                    return {
                                        tone: 'info',
                                        text: translate('pos.table_dup.reserved', {no}),
                                        actionLabel: translate('pos.seat.seat_in'),
                                        onAction: () => bindSeat(seat, 'open'),
                                    };
                                }
                                if (seatStatus === 3) {
                                    return {
                                        tone: 'warning',
                                        text: translate('pos.table_dup.disabled', {no}),
                                    };
                                }
                                return {
                                    tone: 'info',
                                    text: translate('pos.table_dup.empty', {no}),
                                    actionLabel: translate('pos.table_dup.use_seat'),
                                    onAction: () => bindSeat(seat, 'order'),
                                };
                            }}
                        />
                    )}
                </DialogContent>
                {tab === 0 && (
                    <DialogActions sx={{flexWrap: 'wrap', gap: 1, px: 2, pb: 2}}>
                        <Button onClick={() => setOpen(false)} disabled={acting}>
                            {translate('pos.keypad.cancel')}
                        </Button>
                        {selected && status === 0 && (
                            <>
                                <Button
                                    variant="outlined"
                                    disabled={acting}
                                    onClick={async () => {
                                        const ok = await patchSeat(selected, 2);
                                        if (ok) {
                                            toast.success(translate('pos.seat.reserved_ok'), {position: 'top-center', autoClose: 1200});
                                        }
                                    }}
                                >
                                    {translate('pos.seat.reserve')}
                                </Button>
                                <Button variant="contained" disabled={acting} onClick={() => bindSeat(selected, 'open')}>
                                    {translate('pos.seat.open')}
                                </Button>
                            </>
                        )}
                        {selected && status === 1 && (
                            <>
                                <Button
                                    variant="outlined"
                                    color="inherit"
                                    disabled={acting}
                                    onClick={async () => {
                                        const ok = await patchSeat(selected, 0);
                                        if (ok) {
                                            localStorage.removeItem('selectedSeatId');
                                            localStorage.removeItem('ticketNumber');
                                            toast.success(translate('pos.seat.cleared'), {position: 'top-center', autoClose: 1200});
                                        }
                                    }}
                                >
                                    {translate('pos.seat.clear')}
                                </Button>
                                <Button variant="outlined" disabled={acting} onClick={() => bindSeat(selected, 'add')}>
                                    {translate('pos.seat.add')}
                                </Button>
                                <Button
                                    variant="contained"
                                    color="error"
                                    disabled={acting}
                                    onClick={() => checkoutSeat(selected)}
                                    startIcon={acting ? <CircularProgress size={16} color="inherit" /> : undefined}
                                >
                                    {translate('pos.seat.checkout')}
                                </Button>
                            </>
                        )}
                        {selected && status === 2 && (
                            <>
                                <Button
                                    variant="outlined"
                                    disabled={acting}
                                    onClick={async () => {
                                        const ok = await patchSeat(selected, 0);
                                        if (ok) {
                                            toast.success(translate('pos.seat.cleared'), {position: 'top-center', autoClose: 1200});
                                        }
                                    }}
                                >
                                    {translate('pos.seat.cancel_reserve')}
                                </Button>
                                <Button variant="contained" disabled={acting} onClick={() => bindSeat(selected, 'open')}>
                                    {translate('pos.seat.seat_in')}
                                </Button>
                            </>
                        )}
                    </DialogActions>
                )}
            </Dialog>
            {payOrder && (
                <AfterOpen open={!!payOrder}>
                    <PaymentDialog
                        open={!!payOrder}
                        onClose={() => setPayOrder(null)}
                        price={payOrder?.price?.pay_price || 0}
                        orderID={payOrder.identity?.order_no}
                        seat={seatLabel(billedSeatRef.current, store?.layout?.qr_display) || payOrder.identity?.table_no || ''}
                        fetchData={fetchData}
                        storeId={payOrder?.merchant?.id || storeId}
                        remindOnBackdrop
                        onSuccess={() => {
                            if (billedSeatRef.current) {
                                patchSeat(billedSeatRef.current, 0);
                            }
                            setPayOrder(null);
                        }}
                    />
                </AfterOpen>
            )}
            {detailOrder && (
                <MyOrderDetail
                    open={!!detailOrder}
                    orderData={detailOrder}
                    onClose={() => setDetailOrder(null)}
                    openOrderDetailWithReason={OpenReason.Default}
                />
            )}
        </>
    );
}
