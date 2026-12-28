import React, {useEffect, useRef, useState} from 'react';
import {Button} from '@mui/material';
import {useTranslate} from 'react-admin';
import {createFrameDecoder} from './scannerDecoder';
import {createWorkerDecoder} from './scannerWorkerClient';
import {ScannerController} from './scannerController';
import type {ScanOutcome, ScannerError, ScannerState} from './scannerController';

export interface QRScannerProps {
    onScanSuccess: (code: string) => ScanOutcome | Promise<ScanOutcome>;
    validate?: (code: string) => boolean;
    paymentOnly?: boolean;
    onClose?: () => void;
    onResumePending?: () => void;
}

const QRScanner: React.FC<QRScannerProps> = ({onScanSuccess, validate, paymentOnly, onClose, onResumePending}) => {
    const translate = useTranslate();
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const controllerRef = useRef<ScannerController | null>(null);
    const callbacks = useRef({onScanSuccess, validate, onClose});
    callbacks.current = {onScanSuccess, validate, onClose};
    const [session, setSession] = useState(0);
    const [state, setState] = useState<ScannerState>('starting');
    const [error, setError] = useState<ScannerError | undefined>();
    const [invalid, setInvalid] = useState(false);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', {willReadFrequently: true});

        const workerDecoder = createWorkerDecoder();
        const controller = new ScannerController({
            decoder: createFrameDecoder((window as any).BarcodeDetector, workerDecoder),
            paymentOnly,
            validate: code => !callbacks.current.validate || callbacks.current.validate(code),
            onDetected: code => callbacks.current.onScanSuccess(code),
            onState: (next, nextError) => {
                setState(next);
                setError(nextError);
            },
            onInvalid: setInvalid,
            io: {
                openCamera: async () => {
                    if (!context || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                        const err = new Error('Camera is not supported');
                        err.name = 'UnsupportedError';
                        throw err;
                    }
                    return navigator.mediaDevices.getUserMedia({
                        audio: false,
                        video: {
                            facingMode: {ideal: 'environment'},
                            width: {ideal: 1280},
                            height: {ideal: 720},
                        },
                    });
                },
                attach: async stream => {
                    video.muted = true;
                    video.playsInline = true;
                    video.srcObject = stream;
                    await video.play();
                },
                detach: stream => {
                    if (video.srcObject === stream) {
                        video.pause();
                        video.srcObject = null;
                    }
                },
                capture: () => {
                    if (!context || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
                        return null;
                    }
                    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
                    const width = Math.max(1, Math.round(video.videoWidth * scale));
                    const height = Math.max(1, Math.round(video.videoHeight * scale));
                    if (canvas.width !== width) canvas.width = width;
                    if (canvas.height !== height) canvas.height = height;
                    context.drawImage(video, 0, 0, width, height);
                    const image = context.getImageData(0, 0, width, height);
                    return {width, height, data: image.data, source: canvas};
                },
            },
        });
        controllerRef.current = controller;
        setState('starting');
        setError(undefined);
        setInvalid(false);
        void controller.start();

        return () => {
            controller.dispose();
            workerDecoder.dispose();
            if (controllerRef.current === controller) controllerRef.current = null;
        };
    }, [session]);

    const close = () => {
        controllerRef.current?.close();
        callbacks.current.onClose?.();
    };

    let message = translate('pos.pay.camera_hint');
    if (state === 'starting') message = translate('pos.pay.camera_starting');
    else if (state === 'processing') message = translate('pos.pay.camera_processing');
    else if (state === 'locked') message = translate('pos.pay.camera_done');
    else if (state === 'pending') message = translate('pos.pay.paying');
    else if (state === 'closed') message = translate('pos.pay.camera_closed');
    else if (state === 'error') {
        message = error === 'denied'
            ? translate('pos.pay.camera_denied')
            : error === 'unsupported'
                ? translate('pos.pay.camera_unsupported')
                : translate('pos.pay.camera_unavailable');
    } else if (invalid) {
        message = translate('pos.pay.camera_invalid');
    }

    const active = state === 'starting' || state === 'scanning';
    return (
        <div style={{width: '100%', maxWidth: 640, margin: 'auto', textAlign: 'center'}}>
            <div style={{position: 'relative', background: '#111', borderRadius: 8, overflow: 'hidden'}}>
                <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    style={{display: active ? 'block' : 'none', width: '100%', maxHeight: 480, objectFit: 'contain'}}
                />
                {state === 'scanning' && (
                    <div
                        aria-hidden="true"
                        style={{
                            position: 'absolute', top: '15%', bottom: '15%', left: '5%', right: '5%',
                            border: '2px solid rgba(255,255,255,0.85)', borderRadius: 8, pointerEvents: 'none',
                        }}
                    />
                )}
            </div>
            <p role={state === 'error' ? 'alert' : 'status'} aria-live="polite">{message}</p>
            {active && (
                <Button variant="outlined" onClick={close}>
                    {translate('pos.pay.camera_close')}
                </Button>
            )}
            {(state === 'closed' || state === 'error' || (state === 'pending' && onResumePending)) && (
                <Button variant="outlined" onClick={() => {
                    if (state === 'pending') onResumePending?.();
                    setSession(s => s + 1);
                }}>
                    {translate('pos.pay.camera_restart')}
                </Button>
            )}
        </div>
    );
};

export default QRScanner;
