/**
 * Customer payment codes (WeChat, Alipay, UnionPay and other wallets) are
 * numeric, whether presented as a QR code or as a 1D barcode.
 */
export function isPaymentCode(code: string): boolean {
    return /^[0-9]{16,32}$/.test(code);
}
