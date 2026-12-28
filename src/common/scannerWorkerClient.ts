import type {DecodeFilter, DecodedCode, ScanFrame} from './scannerDecoder';

export function createWorkerDecoder() {
    let worker: Worker | null = null;
    let local: ((frame: ScanFrame, accept?: (code: DecodedCode) => boolean) => DecodedCode[]) | null = null;
    let disposed = false;
    let sequence = 0;
    let pending: {id: number; resolve: (codes: DecodedCode[]) => void; reject: (error: Error) => void} | null = null;
    let unavailable = typeof Worker === 'undefined';

    const stopWorker = () => {
        if (worker) {
            worker.onmessage = null;
            worker.onerror = null;
            worker.terminate();
            worker = null;
        }
        if (pending) {
            const p = pending;
            pending = null;
            p.reject(new Error('Scanner worker stopped'));
        }
    };

    const decodeLocal = async (frame: ScanFrame, accept?: (code: DecodedCode) => boolean) => {
        if (!local) local = (await import('./scannerZxing')).createZXingDecoder();
        return disposed ? [] : local(frame, accept);
    };

    return {
        async decode(frame: ScanFrame, accept?: (code: DecodedCode) => boolean, filter?: DecodeFilter): Promise<DecodedCode[]> {
            if (disposed) return [];
            if (!unavailable && !worker) {
                try {
                    worker = new Worker(new URL('./scanner.worker.ts', import.meta.url), {type: 'module'});
                    worker.onmessage = event => {
                        if (!pending || event.data.id !== pending.id) return;
                        const p = pending;
                        pending = null;
                        if (event.data.error) p.reject(new Error('Scanner worker failed'));
                        else p.resolve(event.data.results || []);
                    };
                    worker.onerror = event => {
                        event.preventDefault();
                        unavailable = true;
                        stopWorker();
                    };
                } catch {
                    unavailable = true;
                    stopWorker();
                }
            }
            if (!worker) return decodeLocal(frame, accept);
            const current = worker;
            try {
                return await new Promise<DecodedCode[]>((resolve, reject) => {
                    const id = ++sequence;
                    pending = {id, resolve, reject};
                    const data = frame.data;
                    current.postMessage({id, width: frame.width, height: frame.height, data, filter});
                });
            } catch {
                if (disposed) return [];
                unavailable = true;
                stopWorker();
                return decodeLocal(frame, accept);
            }
        },
        dispose() {
            disposed = true;
            stopWorker();
        },
    };
}
