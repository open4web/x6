import {useEffect, useState} from 'react';
import { Layout, LayoutProps, useLocaleState } from 'react-admin';
import Menu from './Menu';
import MyAppBar from "./MyAppBar";
import NoticeHost from './NoticeHost';
import SeatHoldWatch from '../common/SeatHoldWatch';
import RequestErrorHost from '../common/RequestErrorHost';
import {useApplyFontSize} from './fontScale';
import StoreGate from '../common/StoreGate';
import {ensurePosCatalog, hasPosCatalog} from '../i18n/t';

function FontSizeBridge() {
    useApplyFontSize();
    return null;
}

export default (props: LayoutProps) => {
    const [locale] = useLocaleState();
    const [epoch, setEpoch] = useState(0);
    useEffect(() => {
        if (hasPosCatalog(locale)) {
            return;
        }
        let live = true;
        void ensurePosCatalog(locale).then(() => {
            if (live) {
                setEpoch(value => value + 1);
            }
        });
        return () => {
            live = false;
        };
    }, [locale]);

    return (
        <>
            <FontSizeBridge />
            <NoticeHost channel="pos" />
            <RequestErrorHost />
            <SeatHoldWatch />
            <StoreGate>
                <Layout key={`${locale}-${epoch}`} {...props} appBar={MyAppBar} menu={Menu}/>
            </StoreGate>
        </>
    );
};
