import React, {useEffect, useState} from 'react';
import {
    Box,
    Card,
    CardContent,
    Grid,
    Typography,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    IconButton,
    Tooltip,
    CircularProgress,
    Button,
} from '@mui/material';
import {
    PieChart,
    Pie,
    Cell,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    LineChart,
    Line,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip as ChartTooltip,
    Legend,
} from 'recharts';
import CloseIcon from '@mui/icons-material/Close';
import RefreshIcon from '@mui/icons-material/Refresh';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingFlatIcon from '@mui/icons-material/TrendingFlat';
import axios from 'axios';
import {useLocale, useTranslate} from 'react-admin';
import {usePosChrome, usePosSession} from '../../dataProvider/MyCartProvider';

type NamedAmount = { id: number; name: string; amount: number; count: number; ratio: number };
type NamedCount = { id: number; name: string; count: number; ratio: number };
type HotProduct = { id: string; name: string; count: number; amount: number };
type HourlyPoint = { hour: number; label: string; count: number; amount: number };
type WeeklyPoint = { date: string; label: string; weekday: number; count: number; amount: number; isToday?: boolean };

type DurationStat = {count: number; avgSeconds: number; maxSeconds: number};
type DurationStats = {
    payToMaking: DurationStat;
    makingToReady: DurationStat;
    payToReady: DurationStat;
};
type StaffRank = {
    accountId: string;
    name: string;
    count: number;
    amount: number;
    rank: number;
    isMe: boolean;
};
type DayPoint = {date: string; count: number; amount: number};
type DayCompare = {
    today: DayPoint;
    yesterday: DayPoint;
    countDiff: number;
    amountDiff: number;
    countPct: number;
    amountPct: number;
};

type StoreStats = {
    storeId: string;
    date: string;
    summary: {
        orderCount: number;
        paidCount: number;
        unpaidCount: number;
        cancelCount: number;
        refundCount: number;
        itemCount: number;
        salesAmount: number;
        paidAmount: number;
        refundAmount: number;
        avgTicket: number;
        newCustomerCount: number;
        memberOrderCount: number;
        guestOrderCount: number;
    };
    hotProducts: HotProduct[];
    payChannels: NamedAmount[];
    payMethods: NamedAmount[];
    sources: NamedCount[];
    pickups: NamedCount[];
    statuses: NamedCount[];
    hourly: HourlyPoint[];
    yesterdayHourly: HourlyPoint[];
    weekly: WeeklyPoint[];
    duration: DurationStats;
    staff: StaffRank[];
    myRank?: StaffRank;
    compare: DayCompare;
};

const COLORS = ['#fb8c00', '#2e7d32', '#1976d2', '#7b1fa2', '#d32f2f', '#00897b', '#5d4037', '#546e7a'];

const emptyStats = (): StoreStats => ({
    storeId: '',
    date: '',
    summary: {
        orderCount: 0,
        paidCount: 0,
        unpaidCount: 0,
        cancelCount: 0,
        refundCount: 0,
        itemCount: 0,
        salesAmount: 0,
        paidAmount: 0,
        refundAmount: 0,
        avgTicket: 0,
        newCustomerCount: 0,
        memberOrderCount: 0,
        guestOrderCount: 0,
    },
    hotProducts: [],
    payChannels: [],
    payMethods: [],
    sources: [],
    pickups: [],
    statuses: [],
    hourly: [],
    yesterdayHourly: [],
    weekly: [],
    duration: {
        payToMaking: {count: 0, avgSeconds: 0, maxSeconds: 0},
        makingToReady: {count: 0, avgSeconds: 0, maxSeconds: 0},
        payToReady: {count: 0, avgSeconds: 0, maxSeconds: 0},
    },
    staff: [],
    compare: {
        today: {date: '', count: 0, amount: 0},
        yesterday: {date: '', count: 0, amount: 0},
        countDiff: 0,
        amountDiff: 0,
        countPct: 0,
        amountPct: 0,
    },
});

const money = (value?: number) => `¥${Number(value || 0).toFixed(2)}`;

const formatDuration = (seconds?: number) => {
    const value = Math.max(0, Math.round(Number(seconds || 0)));
    if (!value) return '--';
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const rest = value % 60;
    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m ${rest}s`;
    return `${rest}s`;
};

const deltaColor = (value: number) => (value > 0 ? '#2e7d32' : value < 0 ? '#c62828' : '#616161');

async function fetchStoreStats(storeId: string): Promise<StoreStats> {
    const cookie = localStorage.getItem('cookie') || '';
    const today = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Shanghai'});
    const accountId = localStorage.getItem('user_id') || '';
    const response = await axios({
        method: 'GET',
        url: '/v1/hlj/order/pos/stats?filter=' + JSON.stringify({storeId, date: today, accountId}),
        headers: {
            'Content-Type': 'application/json',
            Cookies: cookie,
            Authorization: cookie,
        },
    });
    return response.data;
}

function KpiCard({label, value, hint}: {label: string; value: string; hint?: string}) {
    return (
        <Card elevation={0} sx={{border: '1px solid #eee', borderRadius: 2, height: '100%'}}>
            <CardContent sx={{py: 1.75, '&:last-child': {pb: 1.75}}}>
                <Typography variant="body2" color="text.secondary">{label}</Typography>
                <Typography variant="h5" sx={{fontWeight: 800, mt: 0.5, letterSpacing: 0.2}}>{value}</Typography>
                {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
            </CardContent>
        </Card>
    );
}

function DeltaChip({value, suffix}: {value: number; suffix?: string}) {
    const Icon = value > 0 ? TrendingUpIcon : value < 0 ? TrendingDownIcon : TrendingFlatIcon;
    const sign = value > 0 ? '+' : '';
    return (
        <Box sx={{display: 'inline-flex', alignItems: 'center', gap: 0.4, color: deltaColor(value), fontWeight: 700}}>
            <Icon sx={{fontSize: 18}} />
            <span>{sign}{suffix || String(value)}</span>
        </Box>
    );
}

function DurationCard({label, stat}: {label: string; stat?: DurationStat}) {
    const translate = useTranslate();
    const empty = !stat || !stat.count;
    return (
        <Card elevation={0} sx={{border: '1px solid #eee', borderRadius: 2, height: '100%'}}>
            <CardContent sx={{py: 1.75, '&:last-child': {pb: 1.75}}}>
                <Typography variant="body2" color="text.secondary">{label}</Typography>
                <Typography variant="h5" sx={{fontWeight: 800, mt: 0.5}}>
                    {empty ? '--' : formatDuration(stat.avgSeconds)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                    {empty
                        ? translate('pos.sales.duration_empty')
                        : `${translate('pos.sales.max')} ${formatDuration(stat.maxSeconds)} · ${translate('pos.sales.samples', {count: stat.count})}`}
                </Typography>
            </CardContent>
        </Card>
    );
}

export default function MyDashboard() {
    const translate = useTranslate();
    const locale = useLocale();
    const {merchantId} = usePosSession();
    const {setDataDrawerOpen} = usePosChrome();
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<StoreStats>(emptyStats());
    const [error, setError] = useState('');

    const load = async () => {
        if (!merchantId) {
            setError(translate('pos.sales.no_store'));
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const data = await fetchStoreStats(merchantId);
            setStats(data || emptyStats());
        } catch (e) {
            console.error(e);
            setError(translate('pos.sales.load_failed'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, [merchantId]);

    const summary = stats.summary;
    const compare = stats.compare || emptyStats().compare;
    const duration = stats.duration || emptyStats().duration;
    const staff = stats.staff || [];
    const myRank = stats.myRank;
    const yesterdayHourly = stats.yesterdayHourly || [];
    const hourly = (stats.hourly || []).map((item, index) => ({
        ...item,
        yesterdayAmount: yesterdayHourly[index]?.amount || 0,
        yesterdayCount: yesterdayHourly[index]?.count || 0,
    })).filter(item => item.count > 0 || item.amount > 0 || item.yesterdayCount > 0 || item.yesterdayAmount > 0);
    const weekly = (stats.weekly || []).map(item => {
        const date = new Date(`${item.date}T00:00:00+08:00`);
        const weekday = Number.isNaN(date.getTime())
            ? item.label
            : date.toLocaleDateString(locale === 'zh' ? 'zh-CN' : locale, {weekday: 'short'});
        return {
            ...item,
            axis: `${item.label} ${weekday}`.trim(),
        };
    });
    const hasWeekly = weekly.some(item => item.count > 0 || item.amount > 0);

    const closeReport = () => setDataDrawerOpen(false);

    return (
        <Box sx={{display: 'flex', flexDirection: 'column', maxHeight: '92vh', bgcolor: '#fafafa'}}>
            <Box
                sx={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 3,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    px: 3,
                    py: 1.5,
                    bgcolor: '#fff',
                    borderBottom: '1px solid #eee',
                    flexShrink: 0,
                }}
            >
                <Box>
                    <Typography variant="h5" sx={{fontWeight: 800}}>{translate('pos.sales.title')}</Typography>
                    <Typography variant="body2" color="text.secondary">
                        {stats.date || ''} · {translate('pos.sales.subtitle')}
                    </Typography>
                </Box>
                <Box sx={{display: 'flex', alignItems: 'center', gap: 1}}>
                    <Tooltip title={translate('pos.sales.refresh')}>
                        <IconButton onClick={load} disabled={loading}>
                            <RefreshIcon />
                        </IconButton>
                    </Tooltip>
                    <Button
                        variant="contained"
                        color="error"
                        startIcon={<CloseIcon />}
                        onClick={closeReport}
                        sx={{fontWeight: 700, px: 2}}
                    >
                        {translate('pos.sales.close')}
                    </Button>
                </Box>
            </Box>
            <Box sx={{p: 3, overflow: 'auto', flex: 1}}>

            {loading && (
                <Box sx={{display: 'flex', justifyContent: 'center', py: 8}}>
                    <CircularProgress />
                </Box>
            )}

            {!loading && error && (
                <Box sx={{textAlign: 'center', py: 6}}>
                    <Typography color="error" sx={{mb: 2}}>{error}</Typography>
                    <Button variant="contained" onClick={load}>{translate('pos.sales.retry')}</Button>
                </Box>
            )}

            {!loading && !error && (
                <Grid container spacing={2}>
                    <Grid item xs={6} md={2.4}>
                        <KpiCard label={translate('pos.sales.paid_amount')} value={money(summary.paidAmount)} hint={translate('pos.sales.paid_orders', {count: summary.paidCount})} />
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <KpiCard label={translate('pos.sales.avg_ticket')} value={money(summary.avgTicket)} hint={translate('pos.sales.items_sold', {count: summary.itemCount})} />
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <KpiCard label={translate('pos.sales.orders')} value={String(summary.orderCount)} hint={translate('pos.sales.unpaid_cancel', {unpaid: summary.unpaidCount, cancel: summary.cancelCount})} />
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <KpiCard label={translate('pos.sales.new_members')} value={String(summary.newCustomerCount)} hint={translate('pos.sales.member_guest', {member: summary.memberOrderCount, guest: summary.guestOrderCount})} />
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <KpiCard label={translate('pos.sales.refund')} value={money(summary.refundAmount)} hint={translate('pos.sales.refund_count', {count: summary.refundCount})} />
                    </Grid>

                    <Grid item xs={12}>
                        <Card elevation={0} sx={{border: '1px solid #eee', borderRadius: 2, bgcolor: '#fff'}}>
                            <CardContent sx={{py: 1.75, '&:last-child': {pb: 1.75}}}>
                                <Typography variant="subtitle1" sx={{fontWeight: 700, mb: 1}}>{translate('pos.sales.day_compare')}</Typography>
                                <Grid container spacing={2} alignItems="center">
                                    <Grid item xs={12} md={4}>
                                        <Typography variant="body2" color="text.secondary">{translate('pos.sales.orders')}</Typography>
                                        <Box sx={{display: 'flex', alignItems: 'baseline', gap: 1.5, mt: 0.5}}>
                                            <Typography variant="h4" sx={{fontWeight: 800}}>{compare.today.count}</Typography>
                                            <DeltaChip value={compare.countDiff} suffix={`${compare.countDiff > 0 ? '+' : ''}${compare.countDiff}（${compare.countPct > 0 ? '+' : ''}${compare.countPct || 0}%）`} />
                                        </Box>
                                        <Typography variant="caption" color="text.secondary">
                                            {translate('pos.sales.yesterday')} {compare.yesterday.count}
                                        </Typography>
                                    </Grid>
                                    <Grid item xs={12} md={4}>
                                        <Typography variant="body2" color="text.secondary">{translate('pos.sales.paid_amount')}</Typography>
                                        <Box sx={{display: 'flex', alignItems: 'baseline', gap: 1.5, mt: 0.5}}>
                                            <Typography variant="h5" sx={{fontWeight: 800}}>{money(compare.today.amount)}</Typography>
                                            <DeltaChip value={compare.amountDiff} suffix={`${compare.amountPct > 0 ? '+' : ''}${compare.amountPct || 0}%`} />
                                        </Box>
                                        <Typography variant="caption" color="text.secondary">
                                            {translate('pos.sales.yesterday')} {money(compare.yesterday.amount)}
                                        </Typography>
                                    </Grid>
                                    <Grid item xs={12} md={4}>
                                        <Typography variant="body2" color="text.secondary">{translate('pos.sales.staff_rank')}</Typography>
                                        <Typography sx={{fontWeight: 700, mt: 0.5}}>
                                            {myRank && myRank.rank > 0
                                                ? translate('pos.sales.my_rank', {count: myRank.count, rank: myRank.rank})
                                                : translate('pos.sales.my_rank_none')}
                                        </Typography>
                                    </Grid>
                                </Grid>
                            </CardContent>
                        </Card>
                    </Grid>

                    <Grid item xs={12} md={4}>
                        <DurationCard label={translate('pos.sales.pay_to_making')} stat={duration.payToMaking} />
                    </Grid>
                    <Grid item xs={12} md={4}>
                        <DurationCard label={translate('pos.sales.making_to_ready')} stat={duration.makingToReady} />
                    </Grid>
                    <Grid item xs={12} md={4}>
                        <DurationCard label={translate('pos.sales.pay_to_ready')} stat={duration.payToReady} />
                    </Grid>

                    <Grid item xs={12} md={5}>
                        <Card elevation={0} sx={{border: '1px solid #eee', borderRadius: 2, height: '100%'}}>
                            <CardContent>
                                <Typography variant="subtitle1" sx={{fontWeight: 700, mb: 1}}>{translate('pos.sales.staff_rank')}</Typography>
                                {staff.length === 0 ? (
                                    <Typography color="text.secondary">{translate('pos.sales.no_rank')}</Typography>
                                ) : (
                                    <Table size="small">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell width={48}>#</TableCell>
                                                <TableCell>{translate('pos.sales.staff_rank')}</TableCell>
                                                <TableCell align="right">{translate('pos.sales.orders')}</TableCell>
                                                <TableCell align="right">{translate('pos.sales.paid_amount')}</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {staff.map(item => (
                                                <TableRow
                                                    key={item.accountId}
                                                    sx={item.isMe ? {bgcolor: 'rgba(25, 118, 210, 0.08)'} : undefined}
                                                >
                                                    <TableCell sx={{fontWeight: item.rank <= 3 ? 800 : 500, color: item.rank === 1 ? '#e65100' : 'inherit'}}>
                                                        {item.rank}
                                                    </TableCell>
                                                    <TableCell>
                                                        {item.isMe ? `${translate('pos.sales.me')} · ${item.name}` : item.name}
                                                    </TableCell>
                                                    <TableCell align="right">{item.count}</TableCell>
                                                    <TableCell align="right">{money(item.amount)}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                )}
                            </CardContent>
                        </Card>
                    </Grid>

                    <Grid item xs={12} md={7}>
                        <Card elevation={0} sx={{border: '1px solid #eee', borderRadius: 2, height: 300}}>
                            <CardContent>
                                <Typography variant="subtitle1" sx={{fontWeight: 700, mb: 1}}>{translate('pos.sales.weekly')}</Typography>
                                {!hasWeekly ? (
                                    <Typography color="text.secondary">{translate('pos.sales.no_weekly')}</Typography>
                                ) : (
                                    <ResponsiveContainer width="100%" height={230}>
                                        <LineChart data={weekly} margin={{top: 8, right: 16, left: 0, bottom: 0}}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="axis" tick={{fontSize: 12}} />
                                            <YAxis yAxisId="amount" tickFormatter={(value) => `${value}`} width={56} />
                                            <YAxis yAxisId="count" orientation="right" width={36} allowDecimals={false} />
                                            <ChartTooltip
                                                formatter={(value: number, name: string) =>
                                                    name === translate('pos.chart.amount') ? money(value) : value
                                                }
                                            />
                                            <Legend />
                                            <Line
                                                yAxisId="amount"
                                                type="monotone"
                                                dataKey="amount"
                                                name={translate('pos.chart.amount')}
                                                stroke="#1976d2"
                                                strokeWidth={2.4}
                                                dot={{r: 3}}
                                                activeDot={{r: 5}}
                                            />
                                            <Line
                                                yAxisId="count"
                                                type="monotone"
                                                dataKey="count"
                                                name={translate('pos.sales.orders')}
                                                stroke="#fb8c00"
                                                strokeWidth={2}
                                                strokeDasharray="5 4"
                                                dot={{r: 3}}
                                            />
                                        </LineChart>
                                    </ResponsiveContainer>
                                )}
                            </CardContent>
                        </Card>
                    </Grid>

                    <Grid item xs={12} md={4}>
                        <Card elevation={0} sx={{border: '1px solid #eee', borderRadius: 2, height: 320}}>
                            <CardContent>
                                <Typography variant="subtitle1" sx={{fontWeight: 700, mb: 1}}>{translate('pos.sales.pay_channel')}</Typography>
                                {stats.payChannels.length === 0 ? (
                                    <Typography color="text.secondary">{translate('pos.sales.no_pay')}</Typography>
                                ) : (
                                    <ResponsiveContainer width="100%" height={240}>
                                        <PieChart>
                                            <Pie data={stats.payChannels} dataKey="amount" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({name, ratio}) => `${name} ${ratio}%`}>
                                                {stats.payChannels.map((entry, index) => (
                                                    <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                                                ))}
                                            </Pie>
                                            <ChartTooltip formatter={(value: number) => money(value)} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                )}
                            </CardContent>
                        </Card>
                    </Grid>

                    <Grid item xs={12} md={4}>
                        <Card elevation={0} sx={{border: '1px solid #eee', borderRadius: 2, height: 320}}>
                            <CardContent>
                                <Typography variant="subtitle1" sx={{fontWeight: 700, mb: 1}}>{translate('pos.sales.hot_products')}</Typography>
                                {stats.hotProducts.length === 0 ? (
                                    <Typography color="text.secondary">{translate('pos.sales.no_hot')}</Typography>
                                ) : (
                                    <ResponsiveContainer width="100%" height={240}>
                                        <BarChart data={stats.hotProducts} layout="vertical" margin={{left: 16}}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis type="number" />
                                            <YAxis type="category" dataKey="name" width={80} />
                                            <ChartTooltip />
                                            <Bar dataKey="count" name={translate('pos.chart.qty')} fill="#fb8c00" radius={[0, 4, 4, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                )}
                            </CardContent>
                        </Card>
                    </Grid>

                    <Grid item xs={12} md={4}>
                        <Card elevation={0} sx={{border: '1px solid #eee', borderRadius: 2, height: 320}}>
                            <CardContent>
                                <Typography variant="subtitle1" sx={{fontWeight: 700, mb: 1}}>{translate('pos.sales.hourly')}</Typography>
                                {hourly.length === 0 ? (
                                    <Typography color="text.secondary">{translate('pos.sales.no_hourly')}</Typography>
                                ) : (
                                    <ResponsiveContainer width="100%" height={240}>
                                        <LineChart data={hourly}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="label" />
                                            <YAxis />
                                            <ChartTooltip formatter={(value: number) => money(value)} />
                                            <Legend />
                                            <Line type="monotone" dataKey="amount" name={translate('pos.sales.today')} stroke="#1976d2" strokeWidth={2} dot={false} />
                                            <Line type="monotone" dataKey="yesterdayAmount" name={translate('pos.sales.yesterday')} stroke="#90caf9" strokeWidth={2} strokeDasharray="5 4" dot={false} />
                                        </LineChart>
                                    </ResponsiveContainer>
                                )}
                            </CardContent>
                        </Card>
                    </Grid>

                    <Grid item xs={12} md={6}>
                        <Card elevation={0} sx={{border: '1px solid #eee', borderRadius: 2}}>
                            <CardContent>
                                <Typography variant="subtitle1" sx={{fontWeight: 700, mb: 1}}>{translate('pos.sales.hot_detail')}</Typography>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>商品</TableCell>
                                            <TableCell align="right">销量</TableCell>
                                            <TableCell align="right">金额</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {stats.hotProducts.map(item => (
                                            <TableRow key={item.id || item.name}>
                                                <TableCell>{item.name}</TableCell>
                                                <TableCell align="right">{item.count}</TableCell>
                                                <TableCell align="right">{money(item.amount)}</TableCell>
                                            </TableRow>
                                        ))}
                                        {stats.hotProducts.length === 0 && (
                                            <TableRow>
                                                <TableCell colSpan={3}>{translate('pos.sales.no_data')}</TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </Grid>

                    <Grid item xs={12} md={6}>
                        <Card elevation={0} sx={{border: '1px solid #eee', borderRadius: 2}}>
                            <CardContent>
                                <Typography variant="subtitle1" sx={{fontWeight: 700, mb: 1}}>{translate('pos.sales.mix')}</Typography>
                                <Grid container spacing={2}>
                                    <Grid item xs={4}>
                                        {(stats.sources || []).map(item => (
                                            <Typography key={item.name} variant="body2" sx={{mb: 0.75}}>
                                                {item.name} {item.count}（{item.ratio}%）
                                            </Typography>
                                        ))}
                                    </Grid>
                                    <Grid item xs={4}>
                                        {(stats.pickups || []).map(item => (
                                            <Typography key={item.name} variant="body2" sx={{mb: 0.75}}>
                                                {item.name} {item.count}（{item.ratio}%）
                                            </Typography>
                                        ))}
                                    </Grid>
                                    <Grid item xs={4}>
                                        {(stats.statuses || []).slice(0, 6).map(item => (
                                            <Typography key={item.name} variant="body2" sx={{mb: 0.75}}>
                                                {item.name.replace(/（.*）/, '').replace(/订单/, '')} {item.count}
                                            </Typography>
                                        ))}
                                    </Grid>
                                </Grid>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}
            </Box>
        </Box>
    );
}
