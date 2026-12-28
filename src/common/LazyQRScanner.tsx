import React from 'react';
import {Box, CircularProgress} from '@mui/material';
import type {QRScannerProps} from './ScanCode';

const QRScanner = React.lazy(() => import('./ScanCode'));

/** Camera scanner stays out of the order screen until a scan tab renders. */
export default function LazyQRScanner(props: QRScannerProps) {
    return (
        <React.Suspense
            fallback={(
                <Box sx={{display: 'flex', justifyContent: 'center', py: 6}}>
                    <CircularProgress />
                </Box>
            )}
        >
            <QRScanner {...props} />
        </React.Suspense>
    );
}
