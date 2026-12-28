
// 订单列表的来源筛选沿用此列表，保留原有选项。
enum platformTypes {
    WxMiniApp, // 微信小程序
    WxScanPay, // 微信扫码
    DouYinMiniApp, // 抖音小程序
    AlipayMiniApp, // 支付宝小程序
    PosTerminalApp = 4, // 现金支付
    HomeWebApp = 5, // 来自官网
    BalancePay = 6, // 余额
    MeiTuanMiniApp = 7, // 美团
}

export const payMethodList = [
    { id: -1, name: '忽略', color: 'red' },
    { id: platformTypes.WxMiniApp, name: '微信小程序', color: '#1AAD19' },
    { id: platformTypes.WxScanPay, name: '微信扫码', color: '#1AAD99' },
    { id: platformTypes.DouYinMiniApp, name: '抖音', color: '#010101' },
    { id: platformTypes.AlipayMiniApp, name: '支付宝', color: '#1677FF' },
    { id: platformTypes.MeiTuanMiniApp, name: '美团', color: '#FFC300' },
    { id: platformTypes.PosTerminalApp, name: '现金', color: '#FF5733' },
    { id: platformTypes.HomeWebApp, name: '官网', color: '#009688' },
    { id: platformTypes.BalancePay, name: '余额', color: '#ff46a8' },
];

// 支付方式与 open4go/req5rsp/cst/pay.go 的 PayMethod 一致。
// 美团只是订单来源；7、8、9 均为拉卡拉支付。
const lakalaPayments: { [id: number]: { name: string; color: string } } = {
    7: { name: '拉卡拉被扫', color: '#1E88E5' },
    8: { name: '拉卡拉主扫', color: '#1E88E5' },
    9: { name: '拉卡拉小程序支付', color: '#1E88E5' },
};

export function getPlatformInfo(method: number) {
    if (lakalaPayments[method]) return lakalaPayments[method];
    const platform = payMethodList.find((item) => item.id === method);
    return platform || { name: '未知', color: '#666666' }; // 默认值
}

export function getOrderPaymentInfo(pay: { channel?: number; method?: number }) {
    const method = Number(pay.method);
    if (Number(pay.channel) === 2 && !lakalaPayments[method]) {
        return { name: '拉卡拉支付', color: '#1E88E5', lakala: true };
    }
    const info = getPlatformInfo(method);
    return { name: info.name, color: info.color, lakala: !!lakalaPayments[method] };
}
