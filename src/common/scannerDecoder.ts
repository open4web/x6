export const SUPPORTED_FORMATS = [
    'qr_code', 'code_128', 'code_39', 'code_93', 'ean_13',
    'ean_8', 'upc_a', 'upc_e', 'itf', 'codabar',
] as const;

export type ScanFormat = typeof SUPPORTED_FORMATS[number];

export interface DecodedCode {
    text: string;
    format: string;
}

export interface ScanFrame {
    width: number;
    height: number;
    /** RGBA pixels. */
    data: Uint8ClampedArray;
    source?: HTMLCanvasElement;
}

export interface DecodeFilter {
    paymentOnly?: boolean;
    suppressed?: string | null;
}

export interface FrameDecoder {
    decode(frame: ScanFrame, accept?: (code: DecodedCode) => boolean, filter?: DecodeFilter): Promise<DecodedCode[]>;
}

export interface FallbackDecoder {
    decode(frame: ScanFrame, accept?: (code: DecodedCode) => boolean, filter?: DecodeFilter): Promise<DecodedCode[]>;
}

interface NativeDetector {
    detect(source: HTMLCanvasElement): Promise<{rawValue: string; format: string}[]>;
}

interface NativeDetectorConstructor {
    new (options: {formats: string[]}): NativeDetector;
    getSupportedFormats?: () => Promise<string[]>;
}

export function isSupportedFormat(format: string): format is ScanFormat {
    return (SUPPORTED_FORMATS as readonly string[]).indexOf(format) !== -1;
}

export function normalizeDecodedCode(code: DecodedCode | null | undefined): DecodedCode | null {
    if (!code || typeof code.text !== 'string' || !isSupportedFormat(code.format)) {
        return null;
    }
    const text = code.text.trim();
    if (!text || /[\u0000-\u001f\u007f]/.test(text)) {
        return null;
    }
    return {text, format: code.format};
}

export async function createFrameDecoder(
    native: NativeDetectorConstructor | undefined =
        (globalThis as any).BarcodeDetector as NativeDetectorConstructor | undefined,
    fallbackOverride?: FallbackDecoder,
): Promise<FrameDecoder> {
    let detector: NativeDetector | null = null;
    let nativeComplete = false;
    if (native) {
        try {
            let formats: string[] = SUPPORTED_FORMATS.slice();
            if (typeof native.getSupportedFormats === 'function') {
                const supported = await native.getSupportedFormats();
                formats = formats.filter(f => supported.indexOf(f) !== -1);
            }
            if (formats.length > 0) {
                detector = new native({formats});
                nativeComplete = formats.length === SUPPORTED_FORMATS.length;
            }
        } catch {
            detector = null;
        }
    }

    let localFallback: ((frame: ScanFrame, accept?: (code: DecodedCode) => boolean) => DecodedCode[]) | null = null;
    let nativeMisses = 0;
    return {
        async decode(frame, accept, filter) {
            const results: DecodedCode[] = [];
            if (detector && frame.source) {
                try {
                    const detected = await detector.detect(frame.source);
                    for (const item of detected || []) {
                        const code = normalizeDecodedCode({text: item.rawValue, format: item.format});
                        if (code) results.push(code);
                    }
                    if (results.some(code => !accept || accept(code))) {
                        return results;
                    }
                } catch {
                    // A broken native implementation must not stop scanning.
                    detector = null;
                }
            }
            // Native detectors can miss codes even when they report support.
            // Supplement them periodically; always supplement partial support.
            if (detector && frame.source && nativeComplete && results.length === 0) {
                nativeMisses++;
                if (nativeMisses % 2 === 1) {
                    return results;
                }
            }
            if (fallbackOverride) {
                return results.concat(await fallbackOverride.decode(frame, accept, filter));
            }
            if (!localFallback) localFallback = (await import('./scannerZxing')).createZXingDecoder();
            return results.concat(localFallback(frame, accept));
        },
    };
}
