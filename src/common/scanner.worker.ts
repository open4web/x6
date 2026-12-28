import {normalizeDecodedCode} from './scannerDecoder';
import {createZXingDecoder} from './scannerZxing';
import type {DecodeFilter} from './scannerDecoder';
import {isPaymentCode} from './paymentCode';

const decode = createZXingDecoder();
const scope = self as any;

scope.onmessage = (event: MessageEvent) => {
    const {id, width, height, data, filter} = event.data as {
        id: number;
        width: number;
        height: number;
        data: Uint8ClampedArray;
        filter?: DecodeFilter;
    };
    try {
        const results = decode({width, height, data}, code => {
            const normalized = normalizeDecodedCode(code);
            if (!normalized) return false;
            if (filter?.paymentOnly && !isPaymentCode(normalized.text)) return false;
            if (filter?.suppressed && normalized.text === filter.suppressed) return false;
            return true;
        });
        scope.postMessage({id, results});
    } catch {
        scope.postMessage({id, error: true});
    }
};
