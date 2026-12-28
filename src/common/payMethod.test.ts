import assert from 'assert';
import test from 'node:test';
import { getOrderPaymentInfo, getPlatformInfo, payMethodList } from './payMethod';

test('Lakala payment methods are not displayed as Meituan', () => {
    assert.strictEqual(getPlatformInfo(7).name, '拉卡拉被扫');
    assert.strictEqual(getPlatformInfo(8).name, '拉卡拉主扫');
    assert.strictEqual(getPlatformInfo(9).name, '拉卡拉小程序支付');
    for (const method of [7, 8, 9]) {
        const info = getOrderPaymentInfo({ channel: 2, method });
        assert.strictEqual(info.lakala, true);
        assert.ok(!info.name.includes('美团'));
    }
});

test('legacy Lakala orders fall back to the payment channel', () => {
    assert.deepStrictEqual(getOrderPaymentInfo({ channel: 2, method: 0 }), {
        name: '拉卡拉支付', color: '#1E88E5', lakala: true,
    });
});

test('other payment methods and the existing source filter remain unchanged', () => {
    assert.strictEqual(getOrderPaymentInfo({ channel: 0, method: 0 }).name, '微信小程序');
    assert.strictEqual(getOrderPaymentInfo({ channel: 4, method: 4 }).name, '现金');
    assert.strictEqual(getOrderPaymentInfo({ channel: 1, method: 6 }).name, '余额');
    assert.strictEqual(getPlatformInfo(99).name, '未知');
    assert.strictEqual(payMethodList.find((item) => item.id === 7)?.name, '美团');
});
