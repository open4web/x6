import * as React from "react";
import Drawer from "@mui/material/Drawer";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import IconButton from "@mui/material/IconButton";
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import MenuItem from "@mui/material/MenuItem";
import { usePosChrome } from "../../dataProvider/MyCartProvider";
import MyDashboard from "./MyData";
export default function MyDataDrawer() {
    const { dataDrawerOpen, setDataDrawerOpen } = usePosChrome();

    // 获取中国上海时区当前时间
    const getShanghaiTime = () => {
        const now = new Date();
        const shanghaiTime = new Date(
            now.toLocaleString("en-US", { timeZone: "Asia/Shanghai" })
        );
        return shanghaiTime;
    };

    const formatDateTime = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        const hours = String(date.getHours()).padStart(2, "0");
        const minutes = String(date.getMinutes()).padStart(2, "0");
        return `${year}-${month}-${day} ${hours}:${minutes}:00`;
    };

    const now = getShanghaiTime();
    const today = formatDateTime(new Date(now.setHours(0, 0, 0, 0))); // 开始时间：当天00:00
    const formattedNow = formatDateTime(getShanghaiTime()); // 当前时间作为结束时间
    const [onlyMyOrder, setOnlyMyOrder] = React.useState<boolean>(false);
    const [status, setStatus] = React.useState<number>(1);
    // setSource
    const [source, setSource] = React.useState<number>(4);
    const [startDate, setStartDate] = React.useState<string>(today);
    const [endDate, setEndDate] = React.useState<string>(formattedNow);
    const [orderNo, setOrderNo] = React.useState<string>('');
    const toggleDrawer = (newOpen: boolean) => () => {
        setDataDrawerOpen(newOpen);
    };

    const handleSearch = (type: string) => (event: React.ChangeEvent<HTMLInputElement>) => {
        const searchTerm = event.target.value;
        const searchTermWithUpper = searchTerm.toUpperCase();
        // 在此添加搜索逻辑
        setOrderNo(searchTermWithUpper)
    };

    const handleStatusChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const selectedStatus = event.target.value;

        setStatus(Number(selectedStatus));
        // 在此添加状态过滤逻辑
    };

    // handleSourceChange
    const handleSourceChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const selectedStatus = event.target.value;

        setSource(Number(selectedStatus));
        // 在此添加状态过滤逻辑
    };

    const handleDateChange = (type: "start" | "end") => (event: React.ChangeEvent<HTMLInputElement>) => {
        const inputDate = event.target.value; // 用户输入的值 (格式: YYYY-MM-DDTHH:mm)
        const formattedDate = inputDate.replace("T", " "); // 替换 "T" 为 " " 符号

        if (type === "start") {
            setStartDate(formattedDate + ":00"); // 将秒数设置为 00
        } else {
            setEndDate(formattedDate + ":59"); // 将秒数设置为 59
        }
    };

    const handleClearOrderNo = () => {
        setOrderNo(""); // 重置订单号为空
    };

    const handleOnlyMeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const isChecked = event.target.checked;

        setOnlyMyOrder(isChecked);
    };


    return (
        <Drawer
            open={dataDrawerOpen}
            onClose={toggleDrawer(false)}
            elevation={8}
            anchor="top"
            ModalProps={{keepMounted: false}}
            PaperProps={{
                sx: {
                    height: 'auto',
                    maxHeight: '92vh',
                    overflow: 'hidden',
                    borderRadius: '0 0 16px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                },
            }}
        >
            <MyDashboard />
        </Drawer>
    );
}