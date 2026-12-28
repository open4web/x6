import {normalizeDecodedCode} from './scannerDecoder';
import type {DecodedCode, FrameDecoder, ScanFrame} from './scannerDecoder';

export type ScanOutcome = void | boolean | 'pending';
export type ScannerState = 'starting' | 'scanning' | 'processing' | 'locked' | 'pending' | 'closed' | 'error';
export type ScannerError = 'unsupported' | 'denied' | 'unavailable';

export const SCAN_INTERVAL_MS = 150;

export interface ScannerIO {
    openCamera(): Promise<MediaStream>;
    attach(stream: MediaStream): Promise<void>;
    detach(stream: MediaStream): void;
    capture(): ScanFrame | null;
}

export interface ScannerOptions {
    io: ScannerIO;
    decoder: FrameDecoder | Promise<FrameDecoder>;
    validate?: (code: string) => boolean;
    paymentOnly?: boolean;
    onDetected: (code: string) => ScanOutcome | Promise<ScanOutcome>;
    onState?: (state: ScannerState, error?: ScannerError) => void;
    onInvalid?: (invalid: boolean) => void;
}

function stopTracks(stream: MediaStream) {
    stream.getTracks().forEach(track => {
        try {
            track.stop();
        } catch {
            // Continue releasing the remaining tracks.
        }
    });
}

export class ScannerController {
    private state: ScannerState = 'starting';
    private started = false;
    private disposed = false;
    private locked = false;
    private stream: MediaStream | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private decoder: FrameDecoder | null = null;
    private invalid = false;
    private suppressedCode: string | null = null;
    private suppressedMisses = 0;
    private suppressedLastSeen = 0;
    private onEnded = () => {
        if (!this.disposed && !this.locked && this.stream) {
            this.fail('unavailable');
        }
    };

    constructor(private options: ScannerOptions) {}

    getState(): ScannerState {
        return this.state;
    }

    isLocked(): boolean {
        return this.locked;
    }

    private setState(state: ScannerState, error?: ScannerError) {
        this.state = state;
        if (!this.disposed && this.options.onState) {
            this.options.onState(state, error);
        }
    }

    private setInvalid(invalid: boolean) {
        if (this.invalid !== invalid) {
            this.invalid = invalid;
            if (!this.disposed && this.options.onInvalid) {
                this.options.onInvalid(invalid);
            }
        }
    }

    async start(): Promise<void> {
        if (this.started || this.disposed) return;
        this.started = true;
        await this.open();
    }

    private async open(): Promise<void> {
        this.setState('starting');
        try {
            const decoder = await this.options.decoder;
            if (this.disposed) return;
            this.decoder = decoder;
            const stream = await this.options.io.openCamera();
            if (this.disposed) {
                stopTracks(stream);
                return;
            }
            this.stream = stream;
            stream.getTracks().forEach(track => {
                if (track.addEventListener) track.addEventListener('ended', this.onEnded);
            });
            await this.options.io.attach(stream);
            if (this.disposed || this.stream !== stream) return;
            this.setState('scanning');
            this.schedule(0);
        } catch (error: any) {
            if (this.disposed) return;
            const name = error && error.name;
            if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
                this.fail('denied');
            } else if (name === 'UnsupportedError') {
                this.fail('unsupported');
            } else {
                this.fail('unavailable');
            }
        }
    }

    private schedule(delay = SCAN_INTERVAL_MS) {
        if (this.disposed || this.locked || this.state !== 'scanning') return;
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.tick();
        }, delay);
    }

    private accepts(code: DecodedCode): boolean {
        try {
            return !this.options.validate || this.options.validate(code.text);
        } catch {
            return false;
        }
    }

    private async tick(): Promise<void> {
        if (this.disposed || this.locked || this.state !== 'scanning') return;
        let hit: DecodedCode | null = null;
        try {
            const frame = this.options.io.capture();
            if (frame && this.decoder) {
                const decoded = await this.decoder.decode(frame, code => {
                    const normalized = normalizeDecodedCode(code);
                    return !!normalized && this.accepts(normalized) && normalized.text !== this.suppressedCode;
                }, {paymentOnly: this.options.paymentOnly, suppressed: this.suppressedCode});
                if (this.disposed || this.locked || this.state !== 'scanning') return;

                let sawInvalid = false;
                let sawSuppressed = false;
                for (const item of decoded || []) {
                    const code = normalizeDecodedCode(item);
                    if (!code) continue;
                    if (!this.accepts(code)) {
                        sawInvalid = true;
                        continue;
                    }
                    if (code.text === this.suppressedCode) {
                        sawSuppressed = true;
                        continue;
                    }
                    hit = code;
                    break;
                }
                this.setInvalid(sawInvalid && !hit);
                if (this.suppressedCode !== null) {
                    if (sawSuppressed) {
                        this.suppressedMisses = 0;
                        this.suppressedLastSeen = Date.now();
                    } else {
                        this.suppressedMisses++;
                        if (this.suppressedMisses >= 3 && Date.now() - this.suppressedLastSeen >= 1000) {
                            this.suppressedCode = null;
                            this.suppressedMisses = 0;
                        }
                    }
                }
            }
        } catch {
            // Transient frame/decoder errors are ignored; keep scanning.
        }

        if (this.disposed || this.locked || this.state !== 'scanning') return;
        if (hit) {
            await this.accept(hit.text);
            return;
        }
        this.schedule();
    }

    private async accept(code: string): Promise<void> {
        // Lock synchronously before releasing the camera or calling the parent.
        this.locked = true;
        this.releaseCamera();
        this.setInvalid(false);
        this.setState('processing');
        let outcome: ScanOutcome;
        try {
            outcome = await this.options.onDetected(code);
        } catch {
            outcome = false;
        }
        if (this.disposed) return;
        if (outcome === false) {
            this.locked = false;
            // Do not immediately resubmit the same rejected code while it remains in view.
            this.suppressedCode = code;
            this.suppressedMisses = 0;
            this.suppressedLastSeen = Date.now();
            await this.open();
            return;
        }
        this.setState(outcome === 'pending' ? 'pending' : 'locked');
    }

    private releaseCamera() {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        const stream = this.stream;
        this.stream = null;
        if (stream) {
            stream.getTracks().forEach(track => {
                if (track.removeEventListener) track.removeEventListener('ended', this.onEnded);
            });
            stopTracks(stream);
            try {
                this.options.io.detach(stream);
            } catch {
                // Tracks are already stopped.
            }
        }
    }

    private fail(error: ScannerError) {
        this.releaseCamera();
        this.setState('error', error);
    }

    close() {
        if (this.disposed) return;
        this.releaseCamera();
        this.setState('closed');
        this.disposed = true;
    }

    dispose() {
        if (this.disposed) return;
        this.releaseCamera();
        this.disposed = true;
        this.state = 'closed';
    }
}
