import {test} from 'node:test';
import assert from 'node:assert/strict';
import fixtures from './scannerFixtures.json';
import {createFrameDecoder} from './scannerDecoder';
import {createZXingDecoder} from './scannerZxing';
import type {DecodedCode, FrameDecoder, ScanFrame} from './scannerDecoder';
import {ScannerController} from './scannerController';
import type {ScanOutcome, ScannerIO} from './scannerController';
import {isPaymentCode} from './paymentCode';

const PAYMENT = '134567890123456789';

function blank(width = 640, height = 480, color = 255): ScanFrame {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < data.length; i += 4) {
        data[i] = data[i + 1] = data[i + 2] = color;
        data[i + 3] = 255;
    }
    return {width, height, data};
}

function render(format: keyof typeof fixtures): ScanFrame {
    const fixture: any = fixtures[format];
    const scale = 3;
    const margin = 40;
    const rows: string[] = fixture.rows || [fixture.bits];
    const width = rows[0].length * scale + margin * 2;
    const codeHeight = fixture.rows ? rows.length * scale : 140;
    const height = Math.max(300, codeHeight + margin * 2);
    const frame = blank(width, height);
    const top = Math.floor((height - codeHeight) / 2);
    for (let y = 0; y < codeHeight; y++) {
        const row = fixture.rows ? rows[Math.floor(y / scale)] : rows[0];
        for (let x = 0; x < row.length * scale; x++) {
            if (row[Math.floor(x / scale)] === '1') {
                const p = ((top + y) * width + margin + x) * 4;
                frame.data[p] = frame.data[p + 1] = frame.data[p + 2] = 0;
            }
        }
    }
    return frame;
}

function rotated(frame: ScanFrame): ScanFrame {
    const out = blank(frame.height, frame.width);
    for (let y = 0; y < frame.height; y++) {
        for (let x = 0; x < frame.width; x++) {
            const from = (y * frame.width + x) * 4;
            const to = (x * frame.height + y) * 4;
            out.data[to] = out.data[to + 1] = out.data[to + 2] = frame.data[from];
        }
    }
    return out;
}

const flush = async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
};

class Clock {
    private nextId = 1;
    timers = new Map<number, () => void>();
    private originalSet = globalThis.setTimeout;
    private originalClear = globalThis.clearTimeout;

    install() {
        (globalThis as any).setTimeout = (fn: () => void) => {
            const id = this.nextId++;
            this.timers.set(id, fn);
            return id;
        };
        (globalThis as any).clearTimeout = (id: number) => {
            this.timers.delete(id);
        };
    }

    async step() {
        await flush();
        const first = Array.from(this.timers.entries())[0];
        if (first) {
            this.timers.delete(first[0]);
            first[1]();
        }
        await flush();
    }

    restore() {
        globalThis.setTimeout = this.originalSet;
        globalThis.clearTimeout = this.originalClear;
    }
}

function harness(options: {
    decoder?: FrameDecoder;
    onDetected?: (code: string) => ScanOutcome | Promise<ScanOutcome>;
    openCamera?: () => Promise<MediaStream>;
} = {}) {
    const clock = new Clock();
    clock.install();
    const streams: {stopped: boolean; stream: MediaStream}[] = [];
    const hits: string[] = [];
    const states: string[] = [];
    let frame: ScanFrame = blank();
    let detached = 0;

    const makeStream = () => {
        const item = {stopped: false, stream: null as any as MediaStream};
        const track = {
            stop: () => { item.stopped = true; },
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
        };
        item.stream = {getTracks: () => [track]} as any as MediaStream;
        streams.push(item);
        return item.stream;
    };
    const io: ScannerIO = {
        openCamera: options.openCamera || (async () => makeStream()),
        attach: async () => undefined,
        detach: () => { detached++; },
        capture: () => frame,
    };
    const zxing = createZXingDecoder();
    const controller = new ScannerController({
        io,
        decoder: options.decoder || {decode: async (f, accept) => zxing(f, accept)},
        validate: isPaymentCode,
        onDetected: code => {
            hits.push(code);
            return options.onDetected ? options.onDetected(code) : true;
        },
        onState: state => states.push(state),
    });
    return {
        clock, controller, streams, hits, states, makeStream,
        setFrame: (next: ScanFrame) => { frame = next; },
        detached: () => detached,
        cleanup: () => {
            controller.dispose();
            clock.restore();
        },
    };
}

test('ZXing decodes QR codes and all supported common 1D barcodes', () => {
    for (const format of Object.keys(fixtures) as (keyof typeof fixtures)[]) {
        const decode = createZXingDecoder();
        const result = decode(render(format));
        assert.equal(result.length, 1, format);
        const expected = fixtures[format].text;
        if (format === 'codabar') {
            assert.ok(result[0].text === '123456' || result[0].text === expected, result[0].text);
        } else {
            assert.equal(result[0].text, expected, format);
        }
        if (format === 'upc_a') {
            assert.ok(result[0].format === 'upc_a' || result[0].format === 'ean_13', result[0].format);
        } else {
            assert.equal(result[0].format, format);
        }
    }
});

test('ZXing decodes a vertically oriented 1D barcode', () => {
    const decode = createZXingDecoder();
    const result = decode(rotated(render('code_128')));
    assert.deepEqual(result, [{text: PAYMENT, format: 'code_128'}]);
});

test('payment validation accepts payment codes and rejects unrelated content', () => {
    assert.equal(isPaymentCode(PAYMENT), true);
    assert.equal(isPaymentCode('281234567890123456'), true);
    assert.equal(isPaymentCode('6212345678901234567'), true);
    for (const value of ['', '123', '5901234123457', 'https://example.com', 'ABC1234567890123456', '1'.repeat(33)]) {
        assert.equal(isPaymentCode(value), false, value);
    }
});

test('non-code frames neither hit nor lock and scanning continues beyond 100 frames', async () => {
    let calls = 0;
    const zxing = createZXingDecoder();
    const h = harness({
        decoder: {
            decode: async (frame, accept) => {
                calls++;
                // Run the real decoder on a sample; keep the long loop fast.
                return calls <= 3 || calls > 150 ? zxing(frame, accept) : [];
            },
        },
    });
    try {
        await h.controller.start();
        const noise = blank(160, 120);
        for (let i = 0; i < noise.data.length; i += 4) {
            const v = (i * 37 + (i >> 3) * 11) % 256;
            noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = v;
        }
        for (let i = 0; i < 150; i++) {
            h.setFrame(i % 2 ? noise : blank(160, 120, i % 3 ? 255 : 0));
            await h.clock.step();
        }
        assert.equal(calls, 150);
        assert.deepEqual(h.hits, []);
        assert.equal(h.controller.isLocked(), false);
        assert.equal(h.controller.getState(), 'scanning');
        assert.equal(h.streams[0].stopped, false);

        h.setFrame(render('qr_code'));
        await h.clock.step();
        assert.deepEqual(h.hits, [PAYMENT]);
    } finally {
        h.cleanup();
    }
});

for (const format of ['qr_code', 'code_128'] as const) {
    test(format + ' triggers one hit, locks, and stops the camera', async () => {
        let resolvePayment: (value: ScanOutcome) => void = () => undefined;
        const h = harness({
            onDetected: () => new Promise<ScanOutcome>(resolve => { resolvePayment = resolve; }),
        });
        try {
            h.setFrame(render(format));
            await h.controller.start();
            await h.clock.step();
            assert.deepEqual(h.hits, [PAYMENT]);
            assert.equal(h.controller.isLocked(), true);
            assert.equal(h.controller.getState(), 'processing');
            assert.equal(h.streams[0].stopped, true);
            assert.equal(h.clock.timers.size, 0);

            for (let i = 0; i < 5; i++) await h.clock.step();
            resolvePayment(true);
            await flush();
            for (let i = 0; i < 5; i++) await h.clock.step();
            assert.deepEqual(h.hits, [PAYMENT]);
            assert.equal(h.controller.getState(), 'locked');
            assert.equal(h.streams.length, 1);
        } finally {
            h.cleanup();
        }
    });
}

test('invalid decoded codes do not lock and a later valid code is accepted', async () => {
    const queue: DecodedCode[][] = [
        [{text: '', format: 'qr_code'}],
        [{text: PAYMENT, format: 'data_matrix'}],
        [{text: 'https://example.com/menu', format: 'qr_code'}],
        [{text: '5901234123457', format: 'ean_13'}],
        [
            {text: '5901234123457', format: 'ean_13'},
            {text: PAYMENT, format: 'code_128'},
        ],
    ];
    const h = harness({decoder: {decode: async () => queue.shift() || []}});
    try {
        await h.controller.start();
        for (let i = 0; i < 4; i++) {
            await h.clock.step();
            assert.equal(h.controller.isLocked(), false);
            assert.equal(h.controller.getState(), 'scanning');
            assert.deepEqual(h.hits, []);
        }
        await h.clock.step();
        assert.deepEqual(h.hits, [PAYMENT]);
        assert.equal(h.controller.isLocked(), true);
    } finally {
        h.cleanup();
    }
});

test('a rejected payment resumes scanning without immediately resubmitting the same code', async () => {
    let current: DecodedCode[] = [{text: PAYMENT, format: 'qr_code'}];
    let attempts = 0;
    const h = harness({
        decoder: {decode: async () => current},
        onDetected: () => {
            attempts++;
            return attempts > 1;
        },
    });
    try {
        await h.controller.start();
        await h.clock.step();
        assert.equal(attempts, 1);
        assert.equal(h.controller.isLocked(), false);
        assert.equal(h.controller.getState(), 'scanning');
        assert.equal(h.streams.length, 2);

        await h.clock.step();
        await h.clock.step();
        assert.equal(attempts, 1);

        current = [];
        const now = Date.now();
        const originalNow = Date.now;
        try {
            Date.now = () => now + 1500;
            for (let i = 0; i < 5; i++) await h.clock.step();
        } finally {
            Date.now = originalNow;
        }
        current = [{text: PAYMENT, format: 'code_128'}];
        await h.clock.step();
        assert.equal(attempts, 2);
        assert.equal(h.controller.getState(), 'locked');
    } finally {
        h.cleanup();
    }
});

test('a different valid code is accepted after a rejected payment', async () => {
    let current = PAYMENT;
    const h = harness({
        decoder: {decode: async () => [{text: current, format: 'qr_code'}]},
        onDetected: code => code !== PAYMENT,
    });
    try {
        await h.controller.start();
        await h.clock.step();
        current = '281234567890123456';
        await h.clock.step();
        assert.deepEqual(h.hits, [PAYMENT, '281234567890123456']);
        assert.equal(h.controller.isLocked(), true);
    } finally {
        h.cleanup();
    }
});

test('transient decoder errors do not stop scanning', async () => {
    let calls = 0;
    const h = harness({
        decoder: {
            decode: async () => {
                calls++;
                if (calls === 1) throw new Error('temporary');
                return [{text: PAYMENT, format: 'qr_code'}];
            },
        },
    });
    try {
        await h.controller.start();
        await h.clock.step();
        assert.equal(h.controller.getState(), 'scanning');
        await h.clock.step();
        assert.deepEqual(h.hits, [PAYMENT]);
    } finally {
        h.cleanup();
    }
});

test('closing stops the camera and timers and ignores an in-flight decode', async () => {
    let finish: (codes: DecodedCode[]) => void = () => undefined;
    const h = harness({
        decoder: {decode: () => new Promise(resolve => { finish = resolve; })},
    });
    try {
        await h.controller.start();
        await h.clock.step();
        h.controller.close();
        assert.equal(h.streams[0].stopped, true);
        assert.equal(h.detached(), 1);
        finish([{text: PAYMENT, format: 'qr_code'}]);
        await flush();
        assert.deepEqual(h.hits, []);
        assert.equal(h.clock.timers.size, 0);
        assert.equal(h.controller.getState(), 'closed');
    } finally {
        h.cleanup();
    }
});

test('unmounting while camera permission is pending releases the late stream', async () => {
    let grant: (stream: MediaStream) => void = () => undefined;
    const h = harness({
        openCamera: () => new Promise(resolve => { grant = resolve; }),
    });
    try {
        const starting = h.controller.start();
        await flush();
        h.controller.dispose();
        grant(h.makeStream());
        await starting;
        assert.equal(h.streams[0].stopped, true);
        assert.equal(h.clock.timers.size, 0);
        assert.deepEqual(h.hits, []);
    } finally {
        h.cleanup();
    }
});

test('camera permission errors are reported', async () => {
    const h = harness({
        openCamera: async () => {
            const error = new Error('denied');
            error.name = 'NotAllowedError';
            throw error;
        },
    });
    try {
        await h.controller.start();
        assert.equal(h.controller.getState(), 'error');
        assert.equal(h.clock.timers.size, 0);
    } finally {
        h.cleanup();
    }
});

test('native BarcodeDetector is used and ZXing covers missing or failing native support', async () => {
    const qr = render('qr_code');
    qr.source = {} as HTMLCanvasElement;
    const barcode = render('code_128');
    barcode.source = {} as HTMLCanvasElement;

    let requested: string[] = [];
    class NativeQROnly {
        static async getSupportedFormats() { return ['qr_code']; }
        constructor(options: {formats: string[]}) { requested = options.formats; }
        async detect() { return []; }
    }
    const partial = await createFrameDecoder(NativeQROnly);
    assert.deepEqual(requested, ['qr_code']);
    assert.deepEqual(await partial.decode(barcode), [{text: PAYMENT, format: 'code_128'}]);

    class NativeAll {
        async detect() { return [{rawValue: PAYMENT, format: 'qr_code'}]; }
    }
    const native = await createFrameDecoder(NativeAll);
    assert.deepEqual(await native.decode(qr), [{text: PAYMENT, format: 'qr_code'}]);

    class BrokenNative {
        async detect(): Promise<any[]> { throw new Error('native failure'); }
    }
    const broken = await createFrameDecoder(BrokenNative);
    assert.deepEqual(await broken.decode(qr), [{text: PAYMENT, format: 'qr_code'}]);

    const fallback = await createFrameDecoder(undefined);
    assert.deepEqual(await fallback.decode(barcode), [{text: PAYMENT, format: 'code_128'}]);
});
