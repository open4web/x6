import BarcodeFormat from '@zxing/library/esm/core/BarcodeFormat';
import BinaryBitmap from '@zxing/library/esm/core/BinaryBitmap';
import DecodeHintType from '@zxing/library/esm/core/DecodeHintType';
import MultiFormatReader from '@zxing/library/esm/core/MultiFormatReader';
import RGBLuminanceSource from '@zxing/library/esm/core/RGBLuminanceSource';
import HybridBinarizer from '@zxing/library/esm/core/common/HybridBinarizer';
import GlobalHistogramBinarizer from '@zxing/library/esm/core/common/GlobalHistogramBinarizer';

import {SUPPORTED_FORMATS, normalizeDecodedCode} from './scannerDecoder';
import type {DecodedCode, ScanFormat, ScanFrame} from './scannerDecoder';

const ZXING_FORMATS: Record<ScanFormat, BarcodeFormat> = {
    qr_code: BarcodeFormat.QR_CODE,
    code_128: BarcodeFormat.CODE_128,
    code_39: BarcodeFormat.CODE_39,
    code_93: BarcodeFormat.CODE_93,
    ean_13: BarcodeFormat.EAN_13,
    ean_8: BarcodeFormat.EAN_8,
    upc_a: BarcodeFormat.UPC_A,
    upc_e: BarcodeFormat.UPC_E,
    itf: BarcodeFormat.ITF,
    codabar: BarcodeFormat.CODABAR,
};

interface GrayImage {
    width: number;
    height: number;
    data: Uint8ClampedArray;
}

function toGray(frame: ScanFrame): GrayImage {
    const size = frame.width * frame.height;
    const data = new Uint8ClampedArray(size);
    for (let i = 0, p = 0; i < size; i++, p += 4) {
        data[i] = (frame.data[p] * 77 + frame.data[p + 1] * 150 + frame.data[p + 2] * 29) >> 8;
    }
    return {width: frame.width, height: frame.height, data};
}

function rotate(image: GrayImage): GrayImage {
    const {width, height, data} = image;
    const rotated = new Uint8ClampedArray(data.length);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            rotated[x * height + (height - 1 - y)] = data[y * width + x];
        }
    }
    return {width: height, height: width, data: rotated};
}

function invert(image: GrayImage): GrayImage {
    const data = new Uint8ClampedArray(image.data.length);
    for (let i = 0; i < data.length; i++) {
        data[i] = 255 - image.data[i];
    }
    return {width: image.width, height: image.height, data};
}

export function createZXingDecoder() {
    const hints = new Map<DecodeHintType, any>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_FORMATS.map(f => ZXING_FORMATS[f]));
    const reader = new MultiFormatReader();
    reader.setHints(hints);
    const thoroughHints = new Map(hints);
    thoroughHints.set(DecodeHintType.TRY_HARDER, true);
    const thoroughReader = new MultiFormatReader();
    thoroughReader.setHints(thoroughHints);
    let frameNumber = 0;

    const read = (image: GrayImage, global = false, thorough = false): DecodedCode | null => {
        const active = thorough ? thoroughReader : reader;
        try {
            const source = new RGBLuminanceSource(image.data, image.width, image.height);
            const bitmap = new BinaryBitmap(global ? new GlobalHistogramBinarizer(source) : new HybridBinarizer(source));
            const result = active.decodeWithState(bitmap);
            const format = String(BarcodeFormat[result.getBarcodeFormat()] || '').toLowerCase();
            return normalizeDecodedCode({text: result.getText(), format});
        } catch {
            // No readable code in this frame is normal.
            return null;
        } finally {
            active.reset();
        }
    };

    return (frame: ScanFrame, accept?: (code: DecodedCode) => boolean): DecodedCode[] => {
        if (frame.width <= 0 || frame.height <= 0 || frame.data.length < frame.width * frame.height * 4) {
            return [];
        }
        const image = toGray(frame);
        const results: DecodedCode[] = [];
        const add = (code: DecodedCode | null): boolean => {
            if (!code) return false;
            results.push(code);
            return !accept || accept(code);
        };
        if (add(read(image))) return results;
        const n = frameNumber++;
        // Spread additional passes across frames to keep the camera preview responsive.
        if (n % 2 === 0) {
            // Vertical 1D barcodes need a rotated pass.
            if (add(read(rotate(image)))) return results;
        } else if (n % 8 === 1) {
            if (add(read(image, true))) return results;
        } else if (n % 8 === 3) {
            // Light-on-dark codes.
            if (add(read(invert(image)))) return results;
        } else if (n % 8 === 5) {
            // Codes near the top or bottom of the frame.
            if (add(read(image, false, true))) return results;
        } else {
            if (add(read(rotate(image)))) return results;
        }
        return results;
    };
}

