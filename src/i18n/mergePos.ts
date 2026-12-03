export type PosDict = Record<string, any>;

/** Same merge the locale files used: extra wins, then cart and handover are merged one level deeper. */
export function mergePos(pos: PosDict = {}, extra: PosDict = {}): PosDict {
    return {
        ...pos,
        ...extra,
        cart: {...(pos.cart || {}), ...(extra.cart || {})},
        handover: {...(pos.handover || {}), ...(extra.handover || {})},
    };
}
