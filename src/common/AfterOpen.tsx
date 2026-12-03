import React, {useEffect, useState} from 'react';

/** Mount lazy children the first time `open` becomes true, then keep them mounted. */
export function AfterOpen({open, children}: {open: boolean; children: React.ReactNode}) {
    const [shown, setShown] = useState(open);
    useEffect(() => {
        if (open) {
            setShown(true);
        }
    }, [open]);
    if (!shown) {
        return null;
    }
    return <React.Suspense fallback={null}>{children}</React.Suspense>;
}
