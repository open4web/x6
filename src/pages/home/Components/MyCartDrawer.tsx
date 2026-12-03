import * as React from 'react';
import Drawer from '@mui/material/Drawer';
import MyCart from "./MyCart";
import {useCartLines, usePosChrome, usePosSession} from "../../../dataProvider/MyCartProvider";
import {useEffect, useState} from "react";
import {useFetchData} from "../../../common/FetchData";
import {ComboGroup} from "../types";
import {readCombs, useCatalogRefresh, writeCombs} from "../../../utils/catalogCache";


export default function MyCartDrawer() {
    const {fetchData, alertComponent} = useFetchData();

    const { cartItems, setCartItems } = useCartLines();
    const { drawerOpen, setDrawerOpen } = usePosChrome();
    const { merchantId, ready } = usePosSession();
    const refreshTick = useCatalogRefresh();
    const [comboGroups, setCombs] = useState<ComboGroup[]>(() => readCombs(merchantId)?.data ?? []);

    useEffect(() => {
        if (!ready && drawerOpen) {
            setDrawerOpen(false);
        }
    }, [ready, drawerOpen, setDrawerOpen]);

    useEffect(() => {
        if (!merchantId) {
            return;
        }

        const cached = readCombs(merchantId);
        if (cached) {
            setCombs(cached.data);
        } else {
            setCombs([]);
        }
        if (cached?.fresh) {
            return;
        }

        let cancelled = false;
        fetchData('/v1/hlj/product/pos/combs', (response) => {
            const combs = Array.isArray(response) ? response : (response?.data || []);
            writeCombs(merchantId, combs);
            if (!cancelled) {
                setCombs(combs);
            }
        }, "POST", {merchantId}, true);

        return () => {
            cancelled = true;
        };
    }, [merchantId, fetchData, refreshTick]);


    const toggleDrawer = (newOpen: boolean) => () => {
        setDrawerOpen(newOpen);
    };

    return (
        <div>
            <Drawer
                variant="persistent"
                open={drawerOpen}
                onClose={toggleDrawer(false)}
                elevation={2}
                anchor="right"
                keepMounted
                hideBackdrop
                ModalProps={{disableScrollLock: true, disableEnforceFocus: true}}
            >
                <MyCart cartItems={cartItems} setCartItems={setCartItems} comboGroup={comboGroups} />
            </Drawer>
        </div>
    );
}