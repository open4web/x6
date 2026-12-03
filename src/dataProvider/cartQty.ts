import {useMemo, useRef} from 'react';
import {CartItem} from '../common/types';

export type ProductLineQty = {desc: string; quantity: number};

export const EMPTY_LINES: ProductLineQty[] = [];

function sameLines(a: ProductLineQty[], b: ProductLineQty[]): boolean {
    if (a.length !== b.length) {
        return false;
    }
    for (let i = 0; i < a.length; i += 1) {
        if (a[i].desc !== b[i].desc || a[i].quantity !== b[i].quantity) {
            return false;
        }
    }
    return true;
}

/** Reuse the previous per-product array when that product's lines did not change. */
export function stabilizeProductLines(
    cartItems: CartItem[],
    prev: Map<string, ProductLineQty[]>,
): Map<string, ProductLineQty[]> {
    const grouped = new Map<string, ProductLineQty[]>();
    cartItems.forEach(item => {
        const desc = item.desc || '';
        const quantity = item.quantity || 1;
        const bucket = grouped.get(item.id);
        if (bucket) {
            bucket.push({desc, quantity});
        } else {
            grouped.set(item.id, [{desc, quantity}]);
        }
    });
    const next = new Map<string, ProductLineQty[]>();
    grouped.forEach((list, id) => {
        const old = prev.get(id);
        next.set(id, old && sameLines(old, list) ? old : list);
    });
    return next;
}

export function useStableProductLines(cartItems: CartItem[]): Map<string, ProductLineQty[]> {
    const prev = useRef(new Map<string, ProductLineQty[]>());
    return useMemo(() => {
        const next = stabilizeProductLines(cartItems, prev.current);
        prev.current = next;
        return next;
    }, [cartItems]);
}

export function countLines(lines: ProductLineQty[] | undefined, desc: string): number {
    if (!lines || lines.length === 0) {
        return 0;
    }
    let count = 0;
    for (const line of lines) {
        if (line.desc === desc) {
            count += line.quantity;
        }
    }
    return count;
}
