import assert from 'assert';
import {CartItem} from '../common/types';
import {countLines, stabilizeProductLines} from './cartQty';

function item(id: string, desc: string, quantity: number): CartItem {
    return {id, desc, quantity, name: id, price: 1} as CartItem;
}

const first = stabilizeProductLines(
    [item('a', '', 1), item('b', '大', 2)],
    new Map(),
);
const second = stabilizeProductLines(
    [item('a', '', 1), item('b', '大', 3)],
    first,
);

assert.strictEqual(second.get('a'), first.get('a'), 'unchanged product keeps the same lines array');
assert.notStrictEqual(second.get('b'), first.get('b'));
assert.strictEqual(countLines(second.get('a'), ''), 1);
assert.strictEqual(countLines(second.get('b'), '大'), 3);
assert.strictEqual(countLines(second.get('b'), ''), 0);
assert.strictEqual(countLines(undefined, ''), 0);

console.log('cart qty ok');
