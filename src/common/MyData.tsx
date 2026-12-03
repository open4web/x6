import * as React from 'react';
import Box from '@mui/material/Box';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import { usePosChrome } from "../dataProvider/MyCartProvider";

export default function MyDataAppBar() {
    const { dataDrawerOpen, setDataDrawerOpen } = usePosChrome();

    return (
        <Box
            sx={{
                display: 'inline-flex',
                alignItems: 'center',
                cursor: 'pointer',
            }}
            onClick={() => setDataDrawerOpen(!dataDrawerOpen)}
        >
            <TrendingUpIcon color="inherit" />
        </Box>
    );
}
