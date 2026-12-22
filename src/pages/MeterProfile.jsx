import React, { useState, useEffect, useMemo, useRef } from "react";
import { useParams, Link as RouterLink } from "react-router-dom";
import SplitMeterPanel from "../components/SplitMeterPanel";
import {
  Box,
  Typography,
  Chip,
  Button,
  Tabs,
  Tab,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  useTheme,
  CircularProgress,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Alert,
  Snackbar,
  TablePagination,
  ToggleButton,
  ToggleButtonGroup,
  LinearProgress,
  Card,
  CardContent,
  Tooltip,
  Divider,
  Grid,
  Switch,
  FormControlLabel,
} from "@mui/material";
import {
  BoltOutlined,
  ElectricalServicesOutlined,
  PowerOutlined,
  GraphicEqOutlined,
  SpeedOutlined,
  ThermostatOutlined,
  SignalCellularAltOutlined,
  SimCardOutlined,
  AccountBalanceWalletOutlined,
  ConfirmationNumberOutlined,
  ShoppingCartOutlined,
  HistoryOutlined,
  TuneOutlined,
  BarChartOutlined,
  PowerSettingsNewOutlined,
  ContentCopyOutlined,
  SendOutlined,
  RestartAltOutlined,
  GppBadOutlined,
  LockResetOutlined,
  WaterDropOutlined,
  ArrowBackOutlined,
  CheckCircleOutlined,
  CancelOutlined,
  AssignmentOutlined,
  HomeOutlined,
  MapOutlined as MapOutlinedIcon,
  FavoriteBorderOutlined,
  SwapVertOutlined,
  ToggleOn,
  ToggleOff,
  HotTub,
  BluetoothDisabled,
  PersonRemoveOutlined,
  PhoneAndroidOutlined,
  SmsOutlined,
  LinkOutlined,
  BedtimeOutlined,
  WbSunnyOutlined,
  TokenOutlined,
  PersonAddOutlined,
  BuildOutlined,
  VerifiedOutlined,
  SolarPowerOutlined,
} from "@mui/icons-material";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
  ReferenceArea,
} from "recharts";
import { GoogleMap, useJsApiLoader, Marker } from "@react-google-maps/api";
import Header from "../components/Header";
import DataBadge from "../components/DataBadge";
import { tokens } from "../theme";
import { useAuth } from "../context/AuthContext";
import { meterAPI, loadControlAPI, commissionReportAPI, homeClassificationAPI, meterHealthAPI, relayEventsAPI, energyAPI, meterConfigAPI, mqttActivityAPI, billingAPI, postpaidAPI, netMeteringAPI, actualEnergyAPI, vendingAPI } from "../services/api";
import {
  meters as mockMeters,
  transactions,
  tariffGroups,
  tariffConfig,
  customers,
} from "../services/mockData";

/* ---- helpers ---- */
const fmt = (n) => Number(n).toLocaleString();
const fmtCurrency = (n) =>
  `N$ ${Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function formatDateTime(isoStr) {
  if (!isoStr) return "---";
  const d = new Date(isoStr);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function signalLabel(dbm) {
  if (dbm >= -50) return { label: "Excellent", color: "#4cceac" };
  if (dbm >= -70) return { label: "Good", color: "#00b4d8" };
  if (dbm >= -85) return { label: "Fair", color: "#f2b705" };
  return { label: "Weak", color: "#db4f4a" };
}

function generateHourlyData() {
  const base = [
    0.3, 0.2, 0.15, 0.12, 0.1, 0.15, 0.4, 0.8, 1.2, 1.5, 1.8, 2.0, 2.2,
    2.1, 1.9, 1.7, 1.5, 1.8, 2.5, 3.0, 2.8, 2.2, 1.5, 0.8,
  ];
  return base.map((v, i) => ({
    hour: `${String(i).padStart(2, "0")}:00`,
    kWh: +(v + Math.random() * 0.5).toFixed(2),
  }));
}

/* ---- Net Metering Tab Component (Dashboard-style) ---- */
const NM_IMPORT_RATE = 2.45;
const NM_EXPORT_RATE = 1.60;
const NM_POLL = 10000;

const nmFlowKeyframes = `
@keyframes nmFlowRight { 0% { transform: translateX(-10px); opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { transform: translateX(calc(100% + 10px)); opacity: 0; } }
@keyframes nmFlowLeft { 0% { transform: translateX(calc(100% + 10px)); opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { transform: translateX(-10px); opacity: 0; } }
@keyframes nmPulse { 0%, 100% { opacity: 0.7; transform: scale(1); } 50% { opacity: 1; transform: scale(1.08); } }
@keyframes nmRing { 0% { transform: scale(1); opacity: 0.4; } 100% { transform: scale(1.8); opacity: 0; } }
`;

function NmFlowArrow({ direction, color, speed, isDark }) {
  const isRight = direction === "right";
  const anim = isRight ? "nmFlowRight" : "nmFlowLeft";
  return (
    <Box sx={{ position: "relative", flex: 1, height: 40, display: "flex", alignItems: "center", mx: 1 }}>
      <Box sx={{ position: "absolute", top: "50%", left: 0, right: 0, height: 2, transform: "translateY(-50%)", bgcolor: `${color}30` }} />
      <Box sx={{ position: "absolute", top: "50%", transform: "translateY(-50%)", [isRight ? "right" : "left"]: -2, width: 0, height: 0, borderTop: "7px solid transparent", borderBottom: "7px solid transparent", [isRight ? "borderLeft" : "borderRight"]: `10px solid ${color}`, filter: `drop-shadow(0 0 4px ${color})`, zIndex: 2 }} />
      {[0, 1, 2].map(i => (
        <Box key={i} sx={{ position: "absolute", top: "50%", left: 0, transform: "translateY(-50%)", display: "flex", alignItems: "center", animation: `${anim} ${speed}s linear infinite`, animationDelay: `${i * speed / 3}s` }}>
          <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color, boxShadow: `0 0 10px ${color}` }} />
          <Box sx={{ width: 16, height: 2, bgcolor: color, ml: "-1px", opacity: 0.7 }} />
        </Box>
      ))}
    </Box>
  );
}

function NmFlowNode({ icon, label, sublabel, color, isDark, active, pulse }) {
  return (
    <Box sx={{ textAlign: "center", minWidth: 80, position: "relative" }}>
      {pulse && active && <Box sx={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: 68, height: 68, borderRadius: "50%", border: `2px solid ${color}`, animation: "nmRing 2s ease-out infinite" }} />}
      <Box sx={{ width: 64, height: 64, borderRadius: "50%", mx: "auto", mb: 0.8, bgcolor: `${color}18`, border: `2px solid ${color}50`, display: "flex", alignItems: "center", justifyContent: "center", animation: active ? "nmPulse 2.5s ease-in-out infinite" : "none" }}>
        {icon}
      </Box>
      <Typography sx={{ fontSize: 11, fontWeight: 700, color: isDark ? "#e2e8f0" : "#1e293b", letterSpacing: 0.5 }}>{label}</Typography>
      {sublabel && <Typography sx={{ fontSize: 10, color: isDark ? "#94a3b8" : "#64748b", mt: 0.2 }}>{sublabel}</Typography>}
    </Box>
  );
}

function NmDonutCard({ title, subtitle, totals, isDark, colors: themeColors }) {
  const hasData = totals.importKwh > 0 || totals.exportKwh > 0;
  const totalKwh = totals.importKwh + totals.exportKwh;
  const importPct = totalKwh > 0 ? (totals.importKwh / totalKwh) * 100 : 50;
  const exportPct = totalKwh > 0 ? (totals.exportKwh / totalKwh) * 100 : 50;
  const isCredit = totals.netCost < 0;
  const headerColor = isDark ? "#e2e8f0" : "#1e293b";
  const subColor = isDark ? "#94a3b8" : "#64748b";

  const donutData = hasData
    ? [{ name: "Imported", value: totals.importKwh }, { name: "Exported", value: totals.exportKwh }]
    : [{ name: "Imported", value: 0.001 }, { name: "Exported", value: 0.001 }];

  return (
    <Box sx={{ borderRadius: 3, overflow: "hidden", bgcolor: isDark ? themeColors.primary[400] : "#fff", border: `1px solid ${isDark ? themeColors.primary[300] : "#e0e0e0"}`, height: "100%" }}>
      <Box sx={{ px: 2.5, py: 1.5, bgcolor: isDark ? "rgba(59,130,246,0.08)" : "rgba(59,130,246,0.04)", borderBottom: `1px solid ${isDark ? themeColors.primary[300] : "#e0e0e0"}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Typography sx={{ fontSize: 14, fontWeight: 700, color: headerColor }}>{title} — Energy Summary</Typography>
        <Box sx={{ px: 1.2, py: 0.3, borderRadius: 1.5, bgcolor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)" }}>
          <Typography sx={{ fontSize: 10, fontWeight: 600, color: subColor }}>{subtitle}</Typography>
        </Box>
      </Box>
      <Box sx={{ p: 2.5 }}>
        <Box sx={{ display: "flex", justifyContent: "center", gap: 2, mb: 1 }}>
          <Typography sx={{ fontSize: 10, color: "#f97316" }}>Import: N$ {NM_IMPORT_RATE.toFixed(2)}/kWh</Typography>
          <Typography sx={{ fontSize: 10, color: "#22c55e" }}>Export: N$ {NM_EXPORT_RATE.toFixed(2)}/kWh</Typography>
        </Box>
        <Box sx={{ display: "flex", justifyContent: "center", mb: 1, position: "relative" }}>
          <ResponsiveContainer width={200} height={200}>
            <PieChart><Pie data={donutData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} dataKey="value" stroke={isDark ? "#1e293b" : "#fff"} strokeWidth={2}>
              <Cell fill="#f97316" /><Cell fill="#22c55e" />
            </Pie></PieChart>
          </ResponsiveContainer>
          <Box sx={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", textAlign: "center", pointerEvents: "none" }}>
            <Typography sx={{ fontSize: 10, color: isCredit ? "#22c55e" : "#f97316", lineHeight: 1.2 }}>{isCredit ? "Credit" : "Net Cost"}</Typography>
            <Typography sx={{ fontSize: 18, fontWeight: 700, color: headerColor, lineHeight: 1.2 }}>N$ {Math.abs(totals.netCost).toFixed(2)}</Typography>
          </Box>
        </Box>
        <Box sx={{ display: "flex", justifyContent: "center", gap: 2, mb: 2 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}><Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#f97316" }} /><Typography sx={{ fontSize: 10, color: subColor }}>Import {importPct.toFixed(0)}%</Typography></Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}><Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#22c55e" }} /><Typography sx={{ fontSize: 10, color: subColor }}>Export {exportPct.toFixed(0)}%</Typography></Box>
        </Box>
        {[
          { label: "Import", val: `${totals.importKwh.toFixed(3)} kWh`, color: "#f97316" },
          { label: "Import Cost", val: `N$ ${totals.importCost.toFixed(2)}`, color: "#f97316" },
          { label: "Export", val: `${totals.exportKwh.toFixed(3)} kWh`, color: "#22c55e" },
          { label: "Export Credit", val: `N$ ${totals.exportCost.toFixed(2)}`, color: "#22c55e" },
          { label: "Net Cost", val: `${isCredit ? "-" : ""}N$ ${Math.abs(totals.netCost).toFixed(2)}`, color: isCredit ? "#22c55e" : "#f97316", bold: true },
        ].map((item, i) => (
          <Box key={i} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", py: 0.8, borderBottom: i < 4 ? `1px solid ${isDark ? "rgba(255,255,255,0.04)" : "#f1f5f9"}` : "none" }}>
            <Typography sx={{ fontSize: 12, color: subColor }}>{item.label}</Typography>
            <Typography sx={{ fontSize: 12, fontWeight: item.bold ? 700 : 600, color: item.color }}>{item.val}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function NetMeteringTab({ drn }) {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const isDark = theme.palette.mode === "dark";
  const [nmLatest, setNmLatest] = useState(null);
  const [nmHourly, setNmHourly] = useState(null);
  const [nmDaily, setNmDaily] = useState(null);
  const [nmPower, setNmPower] = useState(null);
  const [nmLoading, setNmLoading] = useState(true);
  const pollRef = useRef(null);

  useEffect(() => {
    const fetchAll = async () => {
      setNmLoading(true);
      try {
        const [latestR, hourlyR, dailyR, powerR] = await Promise.allSettled([
          netMeteringAPI.getLatest(drn),
          netMeteringAPI.getHourly(drn),
          netMeteringAPI.getDaily(drn, 400),
          meterAPI.getPower(drn),
        ]);
        if (latestR.status === "fulfilled") setNmLatest(latestR.value?.data || latestR.value);
        if (hourlyR.status === "fulfilled") setNmHourly(hourlyR.value?.data || hourlyR.value);
        if (dailyR.status === "fulfilled") setNmDaily(dailyR.value?.data || dailyR.value);
        if (powerR.status === "fulfilled") setNmPower(powerR.value);
      } catch (e) { console.error("NM fetch error:", e); }
      finally { setNmLoading(false); }
    };
    fetchAll();
    pollRef.current = setInterval(() => {
      meterAPI.getPower(drn).then(d => setNmPower(d)).catch(() => {});
    }, NM_POLL);
    return () => clearInterval(pollRef.current);
  }, [drn]);

  if (nmLoading) return <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}><CircularProgress sx={{ color: "#4caf50" }} /></Box>;

  const lp = parseFloat(nmPower?.active_power || 0);
  const isExp = lp < 0;
  const isNeutral = lp === 0;
  const pw = Math.abs(lp);
  const voltage = nmPower?.voltage;
  const importWh = parseFloat(nmLatest?.import_energy_wh || 0);
  const exportWh = parseFloat(nmLatest?.export_energy_wh || 0);
  const speed = pw > 500 ? 1.5 : pw > 100 ? 2.0 : 2.6;
  const flowColor = isNeutral ? (isDark ? "#475569" : "#94a3b8") : isExp ? "#22c55e" : "#f97316";
  const statusText = isNeutral ? "No Active Power Flow" : isExp ? "Exporting to Grid" : "Importing from Grid";

  const cardSx = { p: 2.5, borderRadius: "16px", bgcolor: isDark ? colors.primary[400] : "#fff", border: `1px solid ${isDark ? colors.primary[300] : "#e0e0e0"}` };
  const headerColor = isDark ? "#e2e8f0" : "#1e293b";
  const subColor = isDark ? "#94a3b8" : "#64748b";

  const hourlyChartData = (() => {
    if (!nmHourly?.hourly) return [];
    return nmHourly.hourly.filter(h => h.import > 0 || h.export > 0).map(h => ({
      x: `${String(h.hour).padStart(2, "0")}:00`,
      import: parseFloat((h.import / 1000).toFixed(3)),
      export: parseFloat((h.export / 1000).toFixed(3)),
      net: parseFloat(((h.import - h.export) / 1000).toFixed(3)),
    }));
  })();

  const dayTotals = (() => {
    if (!nmHourly?.hourly) return { importKwh: 0, importCost: 0, exportKwh: 0, exportCost: 0, netCost: 0 };
    const imp = nmHourly.hourly.reduce((s, h) => s + (h.import || 0), 0) / 1000;
    const exp = nmHourly.hourly.reduce((s, h) => s + (h.export || 0), 0) / 1000;
    return { importKwh: imp, importCost: imp * NM_IMPORT_RATE, exportKwh: exp, exportCost: exp * NM_EXPORT_RATE, netCost: imp * NM_IMPORT_RATE - exp * NM_EXPORT_RATE };
  })();

  const monthTotals = (() => {
    const now = new Date();
    const rows = nmDaily?.history || [];
    let imp = 0, exp = 0;
    rows.forEach(r => { const d = new Date(r.date); if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) { imp += (r.import || 0) / 1000; exp += (r.export || 0) / 1000; } });
    imp += dayTotals.importKwh; exp += dayTotals.exportKwh;
    return { importKwh: imp, importCost: imp * NM_IMPORT_RATE, exportKwh: exp, exportCost: exp * NM_EXPORT_RATE, netCost: imp * NM_IMPORT_RATE - exp * NM_EXPORT_RATE };
  })();

  const dailyChartData = (() => {
    const rows = nmDaily?.history || [];
    return rows.slice(-30).map(r => ({
      label: r.label || new Date(r.date).toLocaleDateString("en-ZA", { day: "2-digit", month: "short" }),
      import: parseFloat(((r.import || 0) / 1000).toFixed(3)),
      export: parseFloat(((r.export || 0) / 1000).toFixed(3)),
    }));
  })();

  const tooltipStyle = { backgroundColor: isDark ? colors.primary[500] : "#fff", border: `1px solid ${isDark ? colors.grey[600] : "#e0e0e0"}`, borderRadius: "8px", fontSize: "12px" };

  return (
    <Box>
      <style>{nmFlowKeyframes}</style>

      {/* LIVE POWER FLOW */}
      <Box sx={{ ...cardSx, mb: 3, p: 0, overflow: "hidden" }}>
        <Box sx={{ px: 2.5, py: 1.5, bgcolor: isDark ? "rgba(59,130,246,0.08)" : "rgba(59,130,246,0.04)", borderBottom: `1px solid ${isDark ? colors.primary[300] : "#e0e0e0"}`, display: "flex", alignItems: "center", gap: 1 }}>
          <SolarPowerOutlined sx={{ fontSize: 18, color: "#60a5fa" }} />
          <Typography sx={{ fontSize: 15, fontWeight: 700, color: headerColor }}>Live Power Flow</Typography>
          <Typography sx={{ ml: "auto", fontSize: 11, color: subColor }}>DRN: {drn}</Typography>
        </Box>
        <Box sx={{ p: 2.5 }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", mb: 2, py: 1 }}>
            <Box sx={{ px: 2, py: 0.5, borderRadius: 3, bgcolor: `${flowColor}15`, border: `1px solid ${flowColor}30`, display: "flex", alignItems: "center", gap: 1 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: flowColor, animation: isNeutral ? "none" : "nmPulse 1.5s ease-in-out infinite" }} />
              <Typography sx={{ fontSize: 12, fontWeight: 600, color: flowColor }}>{statusText}</Typography>
              {!isNeutral && <Typography sx={{ fontSize: 12, fontWeight: 700, color: flowColor }}>{pw.toFixed(0)} W</Typography>}
            </Box>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", px: 2, py: 2 }}>
            <NmFlowNode icon={<BoltOutlined sx={{ fontSize: 28, color: "#3b82f6" }} />} label="GRID" sublabel={voltage ? `${parseFloat(voltage).toFixed(0)}V` : null} color="#3b82f6" isDark={isDark} active={!isNeutral && !isExp} pulse={!isNeutral && !isExp} />
            {!isNeutral ? <NmFlowArrow direction={isExp ? "left" : "right"} color={flowColor} speed={speed} isDark={isDark} /> : <Box sx={{ flex: 1, height: 40, mx: 1, position: "relative", display: "flex", alignItems: "center" }}><Box sx={{ position: "absolute", top: "50%", left: 0, right: 0, height: 2, transform: "translateY(-50%)", bgcolor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)" }} /></Box>}
            <NmFlowNode icon={<SpeedOutlined sx={{ fontSize: 28, color: "#8b5cf6" }} />} label="METER" sublabel={`${pw.toFixed(0)} W`} color="#8b5cf6" isDark={isDark} active={!isNeutral} pulse={false} />
            {!isNeutral ? <NmFlowArrow direction={isExp ? "left" : "right"} color={flowColor} speed={speed} isDark={isDark} /> : <Box sx={{ flex: 1, height: 40, mx: 1, position: "relative", display: "flex", alignItems: "center" }}><Box sx={{ position: "absolute", top: "50%", left: 0, right: 0, height: 2, transform: "translateY(-50%)", bgcolor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)" }} /></Box>}
            <NmFlowNode icon={<HomeOutlined sx={{ fontSize: 28, color: isExp ? "#22c55e" : "#f97316" }} />} label="HOME" sublabel={isExp ? "Solar" : "Load"} color={isExp ? "#22c55e" : "#f97316"} isDark={isDark} active={!isNeutral && isExp} pulse={!isNeutral && isExp} />
          </Box>
          <Box sx={{ display: "flex", justifyContent: "center", gap: 3, mt: 1 }}>
            <Box sx={{ textAlign: "center" }}><Typography sx={{ fontSize: 10, color: subColor, mb: 0.2 }}>Lifetime Import</Typography><Typography sx={{ fontSize: 14, fontWeight: 700, color: "#f97316" }}>{(importWh / 1000).toFixed(2)} <span style={{ fontSize: 10, fontWeight: 400 }}>kWh</span></Typography></Box>
            <Box sx={{ width: 1, bgcolor: isDark ? "rgba(255,255,255,0.06)" : "#e2e8f0" }} />
            <Box sx={{ textAlign: "center" }}><Typography sx={{ fontSize: 10, color: subColor, mb: 0.2 }}>Lifetime Export</Typography><Typography sx={{ fontSize: 14, fontWeight: 700, color: "#22c55e" }}>{(exportWh / 1000).toFixed(2)} <span style={{ fontSize: 10, fontWeight: 400 }}>kWh</span></Typography></Box>
          </Box>
        </Box>
      </Box>

      {/* TODAY & THIS MONTH DONUT CARDS */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <NmDonutCard title="Today" subtitle={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} totals={dayTotals} isDark={isDark} colors={colors} />
        </Grid>
        <Grid item xs={12} md={6}>
          <NmDonutCard title={`${new Date().toLocaleString("default", { month: "long" })} ${new Date().getFullYear()}`} subtitle={`1 — ${new Date().getDate()} ${new Date().toLocaleString("default", { month: "short" })} ${new Date().getFullYear()}`} totals={monthTotals} isDark={isDark} colors={colors} />
        </Grid>
      </Grid>

      {/* ENERGY CONSUMPTION (TODAY) LINE CHART */}
      <Box sx={{ ...cardSx, mb: 3 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 700, color: headerColor, mb: 0.5 }}>Energy Consumption (Today)</Typography>
        <Typography sx={{ fontSize: 11, color: subColor, mb: 2 }}>Net energy per hour (Import - Export). Positive = importing, Negative = exporting.</Typography>
        {hourlyChartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={hourlyChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#334155" : "#D1D5DB"} />
              <XAxis dataKey="x" tick={{ fontSize: 9, fill: isDark ? "#64748b" : "#94a3b8" }} />
              <YAxis tick={{ fontSize: 10, fill: isDark ? "#64748b" : "#94a3b8" }} />
              <RechartsTooltip contentStyle={tooltipStyle} formatter={(v, name) => [`${Math.abs(v).toFixed(3)} kWh`, v >= 0 ? "Import" : "Export"]} />
              <Area type="monotone" dataKey="net" stroke="#3b82f6" fill="#3b82f640" name="Net (kWh)" dot={{ r: 3, fill: "#3b82f6" }} />
            </AreaChart>
          </ResponsiveContainer>
        ) : <Box sx={{ height: 200, display: "flex", alignItems: "center", justifyContent: "center" }}><Typography sx={{ color: subColor }}>No hourly data available</Typography></Box>}
      </Box>

      {/* HOURLY IMPORT / EXPORT BAR CHART */}
      <Box sx={{ ...cardSx, mb: 3 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 700, color: headerColor, mb: 2 }}>Hourly Import / Export</Typography>
        {hourlyChartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={hourlyChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#334155" : "#D1D5DB"} />
              <XAxis dataKey="x" tick={{ fontSize: 9, fill: isDark ? "#64748b" : "#94a3b8" }} />
              <YAxis tick={{ fontSize: 10, fill: isDark ? "#64748b" : "#94a3b8" }} />
              <RechartsTooltip contentStyle={tooltipStyle} />
              <Bar dataKey="import" name="Imported (kWh)" fill="#f97316" radius={[4, 4, 0, 0]} />
              <Bar dataKey="export" name="Exported (kWh)" fill="#22c55e" radius={[4, 4, 0, 0]} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
            </BarChart>
          </ResponsiveContainer>
        ) : <Box sx={{ height: 200, display: "flex", alignItems: "center", justifyContent: "center" }}><Typography sx={{ color: subColor }}>No hourly data available</Typography></Box>}
      </Box>

      {/* DAILY IMPORT / EXPORT (LAST 30 DAYS) */}
      <Box sx={{ ...cardSx, mb: 3 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 700, color: headerColor, mb: 2 }}>Daily Import / Export (Last 30 Days)</Typography>
        {dailyChartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={dailyChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#334155" : "#D1D5DB"} />
              <XAxis dataKey="label" tick={{ fontSize: 9, fill: isDark ? "#64748b" : "#94a3b8" }} angle={-45} textAnchor="end" height={60} />
              <YAxis tick={{ fontSize: 10, fill: isDark ? "#64748b" : "#94a3b8" }} />
              <RechartsTooltip contentStyle={tooltipStyle} />
              <Bar dataKey="import" name="Imported (kWh)" fill="#f97316" radius={[4, 4, 0, 0]} />
              <Bar dataKey="export" name="Exported (kWh)" fill="#22c55e" radius={[4, 4, 0, 0]} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
            </BarChart>
          </ResponsiveContainer>
        ) : <Box sx={{ height: 200, display: "flex", alignItems: "center", justifyContent: "center" }}><Typography sx={{ color: subColor }}>No daily data available</Typography></Box>}
      </Box>

      {/* SELF-SUFFICIENCY & BILLING SUMMARY */}
      <Grid container spacing={2}>
        <Grid item xs={12} md={6}>
          <Box sx={cardSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: headerColor, mb: 2 }}>Self-Sufficiency</Typography>
            {[
              { label: "Self-Consumption", pct: importWh + exportWh > 0 ? (importWh / (importWh + exportWh)) * 100 : 0, color: "#4caf50" },
              { label: "Grid Independence", pct: importWh + exportWh > 0 ? (exportWh / (importWh + exportWh)) * 100 : 0, color: "#3b82f6" },
            ].map((m) => (
              <Box key={m.label} sx={{ mb: 2 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between", mb: "4px" }}>
                  <Typography sx={{ fontSize: 12, color: subColor }}>{m.label}</Typography>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, color: m.color }}>{m.pct.toFixed(0)}%</Typography>
                </Box>
                <Box sx={{ height: 6, borderRadius: 3, bgcolor: `${m.color}20` }}>
                  <Box sx={{ height: "100%", borderRadius: 3, bgcolor: m.color, width: `${Math.min(m.pct, 100)}%`, transition: "width 1s ease" }} />
                </Box>
              </Box>
            ))}
          </Box>
        </Grid>
        <Grid item xs={12} md={6}>
          <Box sx={cardSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: headerColor, mb: 2 }}>Billing Summary</Typography>
            {[
              { label: "Export Credits", value: `N$ ${((exportWh / 1000) * NM_EXPORT_RATE).toFixed(2)}`, color: "#22c55e" },
              { label: "Import Cost", value: `N$ ${((importWh / 1000) * NM_IMPORT_RATE).toFixed(2)}`, color: "#f97316" },
              { label: "Net Credit/Debit", value: `N$ ${(((exportWh - importWh) / 1000) * NM_IMPORT_RATE).toFixed(2)}`, color: exportWh >= importWh ? "#22c55e" : "#f97316" },
            ].map((r) => (
              <Box key={r.label} sx={{ display: "flex", justifyContent: "space-between", py: 1, borderBottom: `1px solid ${isDark ? "rgba(255,255,255,0.06)" : "#f1f5f9"}` }}>
                <Typography sx={{ fontSize: 12, color: subColor }}>{r.label}</Typography>
                <Typography sx={{ fontSize: 13, fontWeight: 700, color: r.color }}>{r.value}</Typography>
              </Box>
            ))}
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}

/* ---- small components ---- */
function InfoRow({ label, value, color, mono }) {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "space-between",
        py: 0.6,
        borderBottom: "1px solid rgba(255,255,255,0.05)",
      }}
    >
      <Typography
        variant="body2"
        sx={{ color: colors.grey[400], fontSize: "0.8rem" }}
      >
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{
          color: color || "#fff",
          fontWeight: 600,
          fontSize: "0.8rem",
          ...(mono ? { fontFamily: "monospace" } : {}),
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

/* ---- Progress Circle component ---- */
function ProgressCircle({ units, colors, size = 250 }) {
  const numUnits = parseFloat(units) || 0;
  const angle = Math.min(numUnits * 0.072, 360);
  const progressColor =
    numUnits < 200
      ? "#db4f4a"
      : numUnits < 1500
      ? "#f2b705"
      : colors.greenAccent[500];

  return (
    <Box
      sx={{
        position: "relative",
        width: size,
        height: size,
        borderRadius: "50%",
        background: `conic-gradient(${progressColor} ${angle}deg, rgba(255,255,255,0.08) ${angle}deg 360deg)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        mx: "auto",
      }}
    >
      <Box
        sx={{
          width: size - 30,
          height: size - 30,
          borderRadius: "50%",
          backgroundColor: colors.primary[400],
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Typography
          variant="caption"
          sx={{ color: colors.grey[400], fontSize: "0.7rem", mb: 0.5 }}
        >
          Meter Units
        </Typography>
        <Typography
          variant="h3"
          sx={{ color: progressColor, fontWeight: 700, fontFamily: "monospace" }}
        >
          {numUnits.toFixed(1)}
        </Typography>
        <Typography
          variant="caption"
          sx={{ color: colors.grey[400], fontSize: "0.75rem" }}
        >
          kWh
        </Typography>
      </Box>
    </Box>
  );
}

/* ---- Metric Box (small stat below circle) ---- */
function MetricBox({ label, value, unit, color }) {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  return (
    <Box sx={{ textAlign: "center", minWidth: 80 }}>
      <Typography
        variant="h5"
        sx={{ color: color || "#fff", fontWeight: 700, fontFamily: "monospace" }}
      >
        {value}
      </Typography>
      <Typography
        variant="caption"
        sx={{ color: colors.grey[400], fontSize: "0.68rem" }}
      >
        {unit}
      </Typography>
      <Typography
        variant="caption"
        sx={{
          display: "block",
          color: colors.grey[400],
          fontSize: "0.65rem",
          mt: 0.2,
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}

/* ---- Load Control reasons ---- */
const LOAD_REASONS = [
  "Irregular performance",
  "System update",
  "Test",
  "Others",
];

const DEVICE_ACTION_REASONS = [
  "Routine maintenance",
  "Troubleshooting",
  "Firmware update",
  "Tamper investigation",
  "Customer request",
  "Field service",
  "System reset",
  "Test",
  "Other",
];

/* ================================================================ */
/* MeterProfile Page                                                */
/* ================================================================ */
export default function MeterProfile() {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const { drn } = useParams();
  const { user } = useAuth();
  const [tab, setTab] = useState(0);
  const [vendAmount, setVendAmount] = useState("");
  const [generatedToken, setGeneratedToken] = useState("");

  /* ---------- Google Maps loader (must match libraries used in Map.jsx) ---------- */
  const { isLoaded: mapsLoaded } = useJsApiLoader({
    googleMapsApiKey: "AIzaSyCdPt-Y9HoyNJF5I-sbyuS4n6U1KhKaIzk",
    libraries: ["geometry"],
  });

  /* ---------- API data state ---------- */
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [powerData, setPowerData] = useState(null);
  const [energyData, setEnergyData] = useState(null);
  const [loadControlData, setLoadControlData] = useState(null);
  const [cellNetwork, setCellNetwork] = useState(null);
  const [mainsControl, setMainsControl] = useState(null);
  const [heaterControl, setHeaterControl] = useState(null);
  const [mainsState, setMainsState] = useState(null);
  const [heaterState, setHeaterState] = useState(null);
  const [dailyPower, setDailyPower] = useState([]);
  const [meterLocation, setMeterLocation] = useState(null);
  const [commissionReports, setCommissionReports] = useState([]);
  const [homeClassifications, setHomeClassifications] = useState([]);

  /* ---------- Health & Relay Events state ---------- */
  const [healthData, setHealthData] = useState(null);
  const [healthHistory, setHealthHistory] = useState([]);
  const [healthLoading, setHealthLoading] = useState(false);
  const [relayEvents, setRelayEvents] = useState([]);
  const [relayTotal, setRelayTotal] = useState(0);
  const [relaySummary, setRelaySummary] = useState(null);
  const [relayLoading, setRelayLoading] = useState(false);
  const [relayPage, setRelayPage] = useState(0);
  const [relayRowsPerPage, setRelayRowsPerPage] = useState(25);
  const [relayFilter, setRelayFilter] = useState("");
  const [relayTypeFilter, setRelayTypeFilter] = useState("");
  const [tokenHistory, setTokenHistory] = useState([]);
  const [mqttLog, setMqttLog] = useState({ power: [], energy: [], relays: [] });

  /* ---------- Load Control UI state ---------- */
  const [mainsReason, setMainsReason] = useState("Irregular performance");
  const [heaterReason, setHeaterReason] = useState("Irregular performance");
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    type: "",
    action: "",
  });
  const [commandLoading, setCommandLoading] = useState(false);
  const [deviceActionReason, setDeviceActionReason] = useState("Routine maintenance");
  /* ---------- Config tab input state ---------- */
  const [authorizedNumbers, setAuthorizedNumbers] = useState([]);
  const [configSmsNumber, setConfigSmsNumber] = useState("");
  const [configSmsEnabled, setConfigSmsEnabled] = useState(true);
  const [configBaseUrl, setConfigBaseUrl] = useState("");
  const [configTokenId, setConfigTokenId] = useState("");
  const [configStatus, setConfigStatus] = useState(null);
  const [calibrationLog, setCalibrationLog] = useState([]);
  const [calibrationLoading, setCalibrationLoading] = useState(false);

  /* ---------- Commissioning relay control state ---------- */
  const [commRelayLoading, setCommRelayLoading] = useState(false);
  const [geyserDetRunning, setGeyserDetRunning] = useState(false);
  const [geyserDetThreshold, setGeyserDetThreshold] = useState(0.5);
  const [geyserDetLog, setGeyserDetLog] = useState([]);
  const [geyserDetResult, setGeyserDetResult] = useState(null);
  const [geyserDetHistory, setGeyserDetHistory] = useState([]);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  });

  /* ---------- Billing config state ---------- */
  const [billingConfig, setBillingConfig] = useState(null);
  const [billingSubTab, setBillingSubTab] = useState(0);
  const [meterTariffRates, setMeterTariffRates] = useState(null);
  const [modeHistory, setModeHistory] = useState([]);
  const [postpaidBillsForMeter, setPostpaidBillsForMeter] = useState([]);
  const [tariffInfo, setTariffInfo] = useState(null);
  const [tariffHistoryData, setTariffHistoryData] = useState([]);
  const [allTariffGroups, setAllTariffGroups] = useState([]);
  const [changeTariffOpen, setChangeTariffOpen] = useState(false);
  const [changeTariffTarget, setChangeTariffTarget] = useState("");
  const [changeTariffLoading, setChangeTariffLoading] = useState(false);

  /* ---------- Fetch all data on mount ---------- */
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      const results = await Promise.allSettled([
        meterAPI.getProfileByDRN(drn),
        meterAPI.getPower(drn),
        meterAPI.getEnergy(drn),
        meterAPI.getLoadControl(drn),
        meterAPI.getCellNetwork(drn),
        loadControlAPI.getMainsControl(drn),
        loadControlAPI.getHeaterControl(drn),
        loadControlAPI.getMainsState(drn),
        loadControlAPI.getHeaterState(drn),
        meterAPI.getDailyPower(drn),
        commissionReportAPI.getByDRN(drn),
        homeClassificationAPI.getByDRN(drn),
        meterAPI.getLocation(drn),
      ]);

      if (results[0].status === "fulfilled") setProfile(results[0].value);
      if (results[1].status === "fulfilled") setPowerData(results[1].value);
      if (results[2].status === "fulfilled") setEnergyData(results[2].value);
      if (results[3].status === "fulfilled")
        setLoadControlData(results[3].value);
      if (results[4].status === "fulfilled") setCellNetwork(results[4].value);
      if (results[5].status === "fulfilled") setMainsControl(results[5].value);
      if (results[6].status === "fulfilled")
        setHeaterControl(results[6].value);
      if (results[7].status === "fulfilled") setMainsState(results[7].value);
      if (results[8].status === "fulfilled") setHeaterState(results[8].value);
      if (results[9].status === "fulfilled" && Array.isArray(results[9].value))
        setDailyPower(results[9].value);
      if (results[10].status === "fulfilled" && Array.isArray(results[10].value))
        setCommissionReports(results[10].value);
      if (results[11].status === "fulfilled" && Array.isArray(results[11].value))
        setHomeClassifications(results[11].value);
      if (results[12].status === "fulfilled") setMeterLocation(results[12].value);

      // Fetch token history
      try {
        const tokenRes = await meterAPI.getStsTokens(drn);
        if (Array.isArray(tokenRes)) setTokenHistory(tokenRes.filter(t => t.token_id));
      } catch (e) { /* ignore */ }

      // Fetch calibration log
      try {
        const calRes = await meterConfigAPI.getCalibrationLog(drn);
        if (calRes?.data) setCalibrationLog(calRes.data);
      } catch (e) { /* ignore */ }

      // Fetch billing configuration
      try {
        const [bcRes, trRes, mhRes, pbRes] = await Promise.allSettled([
          billingAPI.getConfig(drn),
          meterConfigAPI.getStatus(drn).then(() => fetch(`/cb/api/meter-billing/config/tariff-rates/${drn}`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }).then(r => r.json())),
          postpaidAPI.getModeHistory(drn),
          postpaidAPI.getPostpaidBills({ DRN: drn }),
        ]);
        if (bcRes.status === "fulfilled" && bcRes.value) setBillingConfig(bcRes.value);
        if (trRes.status === "fulfilled" && trRes.value?.rates) setMeterTariffRates(trRes.value.rates);
        if (mhRes.status === "fulfilled" && mhRes.value?.history) setModeHistory(mhRes.value.history);
        if (pbRes.status === "fulfilled" && pbRes.value?.bills) setPostpaidBillsForMeter(pbRes.value.bills);
      } catch (e) { /* ignore */ }

      try {
        const [tiRes, thRes, tgRes] = await Promise.allSettled([
          vendingAPI.getTariffInfo(drn),
          vendingAPI.getTariffHistory(drn),
          vendingAPI.getTariffGroups(),
        ]);
        if (tiRes.status === "fulfilled" && tiRes.value?.success) setTariffInfo(tiRes.value.data);
        if (thRes.status === "fulfilled" && thRes.value?.data) setTariffHistoryData(thRes.value.data);
        if (tgRes.status === "fulfilled" && tgRes.value?.data) setAllTariffGroups(tgRes.value.data);
      } catch (e) { /* ignore */ }

      setLoading(false);
    };
    fetchData();
  }, [drn]);

  /* ---------- Fetch MQTT activity log for Overview tab ---------- */
  useEffect(() => {
    if (!drn) return;
    mqttActivityAPI.getLog(drn, 15).then(res => {
      if (res?.success) setMqttLog({ power: res.power || [], energy: res.energy || [], relays: res.relays || [] });
    }).catch(() => {});
  }, [drn]);

  /* ---------- Fetch health data when Health tab is selected ---------- */
  useEffect(() => {
    if (tab !== 5) return;
    const fetchHealth = async () => {
      setHealthLoading(true);
      try {
        const [latest, history] = await Promise.allSettled([
          meterHealthAPI.getLatest(drn),
          meterHealthAPI.getHistory(drn, 72),
        ]);
        if (latest.status === "fulfilled") setHealthData(latest.value?.data || latest.value);
        if (history.status === "fulfilled") setHealthHistory(history.value?.data || []);
      } catch (e) { /* ignore */ }
      setHealthLoading(false);
    };
    fetchHealth();
  }, [drn, tab]);

  /* ---------- Fetch relay events when Relay tab is selected ---------- */
  useEffect(() => {
    if (tab !== 2) return;
    const fetchRelays = async () => {
      setRelayLoading(true);
      try {
        const [eventsRes, summaryRes] = await Promise.allSettled([
          relayEventsAPI.getEvents(drn, { limit: relayRowsPerPage, offset: relayPage * relayRowsPerPage, relay: relayFilter, type: relayTypeFilter }),
          relayEventsAPI.getSummary(drn, 168),
        ]);
        if (eventsRes.status === "fulfilled") {
          setRelayEvents(eventsRes.value?.data || []);
          setRelayTotal(eventsRes.value?.total || eventsRes.value?.pagination?.total || 0);
        }
        if (summaryRes.status === "fulfilled") setRelaySummary(summaryRes.value || summaryRes.value?.data || null);
      } catch (e) { /* ignore */ }
      setRelayLoading(false);
    };
    fetchRelays();
  }, [drn, tab, relayPage, relayRowsPerPage, relayFilter, relayTypeFilter]);

  /* ---------- Fetch hourly energy data when Energy Charts tab is selected ---------- */
  useEffect(() => {
    if (tab !== 1) return;
    const fetchHourly = async () => {
      try {
        const res = await energyAPI.getHourlyByDrn(drn);
        if (res?.data && Array.isArray(res.data)) {
          setHourlyData(res.data);
        } else {
          // Fallback: generate placeholder with zeros
          setHourlyData(Array.from({ length: 24 }, (_, i) => ({
            hour: `${String(i).padStart(2, "0")}:00`,
            kWh: 0,
          })));
        }
      } catch (e) {
        console.warn("Failed to fetch hourly data:", e);
        setHourlyData(Array.from({ length: 24 }, (_, i) => ({
          hour: `${String(i).padStart(2, "0")}:00`,
          kWh: 0,
        })));
      }
    };
    fetchHourly();
  }, [drn, tab]);

  /* ---------- Fetch power chart data (15-min or by-date) when Energy Charts tab is active ---------- */
  useEffect(() => {
    if (tab !== 1) return;
    const fetchPowerChart = async () => {
      try {
        // Use 15-min summary (96 points, fast) — has all fields except temperature
        const p15 = await meterAPI.getPower15min(drn);
        const arr = Array.isArray(p15) ? p15 : p15?.data || [];
        if (arr.length > 0) {
          setPowerChartData(arr.map(r => {
            const freq = parseFloat(r.frequency || r.avg_frequency || 0);
            return {
              time: r.time || "",
              active_power: parseFloat(r.power || r.avg_power || 0),
              voltage: parseFloat(r.voltage || r.avg_voltage || 0),
              current: parseFloat(r.current || r.avg_current || 0),
              power_factor: parseFloat(r.pf || r.avg_pf || 0),
              reactive_power: parseFloat(r.reactive || r.avg_reactive || 0),
              apparent_power: parseFloat(r.apparent || r.avg_apparent || 0),
              frequency: freq < 10 ? freq * 100 : freq,
              temperature: parseFloat(r.temperature || 0),
            };
          }));
          return;
        }
      } catch (e) {
        console.warn("Failed to fetch power chart data:", e);
      }
    };
    fetchPowerChart();
  }, [drn, tab]);

  /* ---------- Auto-refresh commission reports when tab 10 is active ---------- */
  useEffect(() => {
    if (tab !== 10) return;
    const fetchReports = async () => {
      try {
        const res = await commissionReportAPI.getByDRN(drn);
        if (Array.isArray(res)) setCommissionReports(res);
      } catch (e) { /* ignore */ }
    };
    fetchReports();
    const interval = setInterval(fetchReports, 5000);
    return () => clearInterval(interval);
  }, [drn, tab]);

  /* ---------- Fetch geyser detection history when tab 10 is active ---------- */
  useEffect(() => {
    if (tab !== 10) return;
    commissionReportAPI.getGeyserDetections(drn)
      .then(res => { if (Array.isArray(res)) setGeyserDetHistory(res); })
      .catch(() => {});
  }, [drn, tab]);

  /* ---------- fallback mock meter ---------- */
  const mockMeter = mockMeters.find((m) => m.drn === drn);

  /* ---------- Derived values from API or mock ---------- */
  const meterName = profile
    ? `${profile.Name || ""} ${profile.Surname || ""}`.trim()
    : mockMeter?.customerName || drn;
  const meterArea = profile?.City || mockMeter?.area || "-";
  const meterSuburb = profile?.Region || mockMeter?.suburb || "-";
  const meterNo = profile?.DRN || drn;
  const transformer = profile?.TransformerDRN || mockMeter?.transformer || "-";
  const simNumber = profile?.SIMNumber || mockMeter?.network?.simPhone || "-";
  const tariffType = profile?.tariff_type || "Prepaid";

  // Power
  const voltage = powerData?.voltage ?? mockMeter?.power?.voltage ?? 0;
  const current = powerData?.current ?? mockMeter?.power?.current ?? 0;
  const activePower =
    powerData?.active_power ?? mockMeter?.power?.activePower ?? 0;
  const reactivePower =
    powerData?.reactive_power ?? mockMeter?.power?.reactivePower ?? 0;
  const apparentPower =
    powerData?.apparent_power ?? mockMeter?.power?.apparentPower ?? 0;
  const rawFreq = parseFloat(powerData?.frequency ?? mockMeter?.power?.frequency ?? 0);
  const frequency = rawFreq < 10 ? rawFreq * 100 : rawFreq;
  const powerFactor =
    powerData?.power_factor ?? mockMeter?.power?.powerFactor ?? 0;
  const temperature =
    powerData?.temperature ?? mockMeter?.power?.temperature ?? 0;

  // Energy (stored in Wh/VARh, convert to kWh/kVARh)
  const activeEnergy =
    (parseFloat(energyData?.active_energy ?? mockMeter?.energy?.activeEnergy ?? 0)) / 1000;
  const reactiveEnergy =
    (parseFloat(energyData?.reactive_energy ?? mockMeter?.energy?.reactiveEnergy ?? 0)) / 1000;
  const units = energyData?.units ?? mockMeter?.energy?.units ?? 0;
  const tamperState =
    energyData?.tamper_state ?? mockMeter?.energy?.tamperState ?? "Normal";
  const lastUpdate =
    energyData?.date_time || powerData?.date_time || mockMeter?.lastUpdate;

  // Actual relay states from meter feedback (read-only)
  const actualMainsOn =
    mainsState?.state === "1" || mainsState?.state === 1;
  const actualHeaterOn =
    heaterState?.state === "1" || heaterState?.state === 1;

  // Load control command states (for the Load Control tab)
  const lcMainsState =
    loadControlData?.mains_state ??
    (mockMeter?.loadControl?.mainsState === "ON" ? "1" : "0");
  const lcGeyserState =
    loadControlData?.geyser_state ??
    (mockMeter?.loadControl?.geyserState === "ON" ? "1" : "0");

  // Tamper detection from actual meter data
  const isTampered =
    tamperState === "1" || tamperState === "Tampered";

  // Cell network
  const signalStrength =
    cellNetwork?.signal_strength ?? mockMeter?.network?.signalStrength ?? -70;
  const serviceProvider =
    cellNetwork?.service_provider ??
    mockMeter?.network?.serviceProvider ??
    "-";
  const simPhone =
    cellNetwork?.sim_phone_number ?? mockMeter?.network?.simPhone ?? "-";
  const imei = cellNetwork?.IMEU ?? mockMeter?.network?.imei ?? "-";

  // Status based on actual mains state feedback from meter
  const status = actualMainsOn ? "Online" : "Offline";
  const statusChipColor =
    status === "Online" ? colors.greenAccent[500] : colors.grey[400];

  /* ---------- related mock data ---------- */
  const customer = customers.find(
    (c) => c.meterNo === (mockMeter?.meterNo || drn)
  );
  const meterTxns = transactions
    .filter((t) => t.meterNo === (mockMeter?.meterNo || drn))
    .sort((a, b) => new Date(b.dateTime) - new Date(a.dateTime));
  const tariff = tariffGroups.find(
    (t) => t.name === (mockMeter?.billing?.tariffGroup || "Residential")
  );
  const [hourlyData, setHourlyData] = useState([]);
  const [powerChartData, setPowerChartData] = useState([]);

  /* ---------- Daily power: this week vs last week ---------- */
  const weeklyPowerChart = useMemo(() => {
    if (!dailyPower || dailyPower.length === 0) return [];
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayOfWeek = today.getDay();
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - dayOfWeek);
    const lastWeekStart = new Date(weekStart);
    lastWeekStart.setDate(weekStart.getDate() - 7);

    // Parse API dates: "2026-03-01T22:00:00.000Z" → local date string "2026-03-02"
    const parsed = dailyPower.map((d) => {
      const dt = new Date(d.day);
      // Add a few hours to compensate for timezone offset from MySQL DATE
      dt.setHours(dt.getHours() + 12);
      const localDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      return { ...d, localDate };
    });

    const result = dayNames.map((name, i) => {
      const thisWeekDate = new Date(weekStart);
      thisWeekDate.setDate(weekStart.getDate() + i);
      const lastWeekDate = new Date(lastWeekStart);
      lastWeekDate.setDate(lastWeekStart.getDate() + i);

      const fmtDate = (dt) =>
        `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

      const tw = parsed.find((d) => d.localDate === fmtDate(thisWeekDate));
      const lw = parsed.find((d) => d.localDate === fmtDate(lastWeekDate));

      return {
        day: name,
        thisWeek: tw ? parseFloat(tw.avg_power) : 0,
        lastWeek: lw ? parseFloat(lw.avg_power) : 0,
      };
    });
    return result;
  }, [dailyPower]);

  /* ---------- Tariff change handler ---------- */
  const handleChangeMeterTariff = async () => {
    if (!changeTariffTarget) return;
    setChangeTariffLoading(true);
    try {
      const res = await vendingAPI.assignTariff(drn, changeTariffTarget, "Changed from meter profile");
      setSnackbar({ open: true, message: `Tariff changed to ${changeTariffTarget} — MQTT: ${res.mqttStatus || "sent"}`, severity: "success" });
      setChangeTariffOpen(false);
      setChangeTariffTarget("");
      const [tiRes, thRes] = await Promise.allSettled([vendingAPI.getTariffInfo(drn), vendingAPI.getTariffHistory(drn)]);
      if (tiRes.status === "fulfilled" && tiRes.value?.success) setTariffInfo(tiRes.value.data);
      if (thRes.status === "fulfilled" && thRes.value?.data) setTariffHistoryData(thRes.value.data);
    } catch (err) {
      setSnackbar({ open: true, message: err.message || "Failed to change tariff", severity: "error" });
    }
    setChangeTariffLoading(false);
  };

  /* ---------- Load Control handlers ---------- */
  const handleLoadControlClick = (type, action) => {
    setConfirmDialog({
      open: true,
      type,
      action,
    });
  };

  const handleConfirmLoadControl = async () => {
    const { type, action } = confirmDialog;
    const isStateControl = type === "mains_state" || type === "heater_state";
    const state = isStateControl ? (action === "on" ? 1 : 0) : (action === "enable" ? 1 : 0);
    const baseType = type.replace("_state", "");
    const reason = baseType === "mains" ? mainsReason : heaterReason;
    const userName = user?.Name || user?.name || "Admin";

    setCommandLoading(true);
    setConfirmDialog({ open: false, type: "", action: "" });

    try {
      if (isStateControl) {
        if (baseType === "mains") {
          await loadControlAPI.setMainsState(drn, state, userName, reason);
        } else {
          await loadControlAPI.setHeaterState(drn, state, userName, reason);
        }
      } else {
        if (type === "mains") {
          await loadControlAPI.setMains(drn, state, userName, reason);
        } else {
          await loadControlAPI.setHeater(drn, state, userName, reason);
        }
      }
      const labelType = baseType === "mains" ? "Mains" : "Heater";
      const labelAction = isStateControl
        ? (action === "on" ? "Turn ON" : "Turn OFF")
        : (action === "enable" ? "Enable" : "Disable");
      setSnackbar({
        open: true,
        message: `${labelType} ${labelAction} command sent successfully`,
        severity: "success",
      });

      // Refresh control data
      try {
        if (type === "mains") {
          const mc = await loadControlAPI.getMainsControl(drn);
          setMainsControl(mc);
        } else {
          const hc = await loadControlAPI.getHeaterControl(drn);
          setHeaterControl(hc);
        }
      } catch (e) {
        /* ignore refresh error */
      }
    } catch (err) {
      setSnackbar({
        open: true,
        message: `Failed: ${err.message}`,
        severity: "error",
      });
    } finally {
      setCommandLoading(false);
    }
  };

  /* ---------- config action handler ---------- */
  const handleConfigAction = async (actionType, payload) => {
    setCommandLoading(true);
    try {
      const reason = payload?.reason || "Web UI";
      const userName = user?.Email || user?.name || "Admin";
      switch (actionType) {
        case "reset_ble":
          await meterConfigAPI.resetBLE(drn, reason, userName);
          setSnackbar({ open: true, message: "Reset BLE PIN command sent", severity: "success" });
          break;
        case "clear_auth":
          await meterConfigAPI.resetAuthNumbers(drn, reason, userName);
          setSnackbar({ open: true, message: "Clear Authorized Numbers command sent", severity: "success" });
          break;
        case "restart_meter":
          await meterConfigAPI.resetMeter(drn, reason, userName);
          setSnackbar({ open: true, message: "Restart Meter command sent", severity: "success" });
          break;
        case "clear_tamper":
          await meterConfigAPI.clearTamper(drn, userName);
          setSnackbar({ open: true, message: "Clear Tamper command sent", severity: "success" });
          break;
        case "mains_on":
          await meterConfigAPI.setMainsControl(drn, 1);
          setSnackbar({ open: true, message: "Mains relay ON command sent", severity: "success" });
          break;
        case "mains_off":
          await meterConfigAPI.setMainsControl(drn, 0);
          setSnackbar({ open: true, message: "Mains relay OFF command sent", severity: "warning" });
          break;
        case "geyser_on":
          await meterConfigAPI.setHeaterControl(drn, 1);
          setSnackbar({ open: true, message: "Geyser relay ON command sent", severity: "success" });
          break;
        case "geyser_off":
          await meterConfigAPI.setHeaterControl(drn, 0);
          setSnackbar({ open: true, message: "Geyser relay OFF command sent", severity: "warning" });
          break;
        case "send_token":
          if (!payload?.tokenId) break;
          await meterConfigAPI.sendToken(drn, payload.tokenId);
          setConfigTokenId("");
          setSnackbar({ open: true, message: "Token sent to meter", severity: "success" });
          break;
        case "add_auth_number":
          break;
        case "set_sms":
          await meterConfigAPI.setSMSResponse(drn, payload?.number || "", payload?.enabled ?? true);
          setSnackbar({ open: true, message: "SMS configuration updated", severity: "success" });
          break;
        case "sleep_on":
          await meterConfigAPI.setSleepMode(drn, true);
          setSnackbar({ open: true, message: "Sleep mode enabled", severity: "warning" });
          break;
        case "sleep_off":
          await meterConfigAPI.setSleepMode(drn, false);
          setSnackbar({ open: true, message: "Sleep mode disabled (wake up)", severity: "success" });
          break;
        case "set_base_url":
          if (!payload?.url) break;
          await meterConfigAPI.setBaseUrl(drn, payload.url);
          setConfigBaseUrl("");
          setSnackbar({ open: true, message: "Base URL update command sent", severity: "success" });
          break;
        case "calibrate_auto":
          await meterConfigAPI.calibrate(drn, "auto");
          setSnackbar({ open: true, message: "Auto-calibration command sent", severity: "success" });
          meterConfigAPI.getCalibrationLog(drn).then(r => setCalibrationLog(r?.data || [])).catch(() => {});
          break;
        case "calibrate_verify":
          await meterConfigAPI.calibrate(drn, "verify");
          setSnackbar({ open: true, message: "Calibration verify command sent", severity: "success" });
          meterConfigAPI.getCalibrationLog(drn).then(r => setCalibrationLog(r?.data || [])).catch(() => {});
          break;
        case "calibrate_exercise":
          await meterConfigAPI.calibrate(drn, "exercise");
          setSnackbar({ open: true, message: "Exercise load switch command sent", severity: "success" });
          meterConfigAPI.getCalibrationLog(drn).then(r => setCalibrationLog(r?.data || [])).catch(() => {});
          break;
        default:
          break;
      }
      // Refresh config status
      try {
        const statusRes = await meterConfigAPI.getStatus(drn);
        setConfigStatus(statusRes?.data || null);
      } catch (_) {}
    } catch (err) {
      setSnackbar({ open: true, message: `Failed: ${err.message}`, severity: "error" });
    } finally {
      setCommandLoading(false);
    }
  };

  // Load config status and authorized numbers when switching to config tab
  useEffect(() => {
    if (tab === 8 && drn) {
      meterConfigAPI.getStatus(drn).then(r => setConfigStatus(r?.data || null)).catch(() => {});
      meterConfigAPI.getAuthorizedNumbers(drn).then(r => setAuthorizedNumbers(r?.numbers || [])).catch(() => {});
      meterConfigAPI.getCalibrationLog(drn).then(r => setCalibrationLog(r?.data || [])).catch(() => {});
    }
  }, [tab, drn]);

  /* ---------- vend helpers ---------- */
  const handleVend = () => {
    const amt = parseFloat(vendAmount);
    if (!amt || amt < 5) return;
    const kWh = (amt / 1.68).toFixed(2);
    const token = Array.from({ length: 20 }, () =>
      Math.floor(Math.random() * 10)
    ).join("");
    setGeneratedToken(
      `Token: ${token} | Amount: ${fmtCurrency(amt)} | kWh: ${kWh}`
    );
  };

  const presets = [50, 100, 200, 500, 1000, 2000];

  /* ---------- loading state ---------- */
  if (loading) {
    return (
      <Box
        m="20px"
        display="flex"
        justifyContent="center"
        alignItems="center"
        height="60vh"
      >
        <CircularProgress sx={{ color: colors.greenAccent[500] }} />
      </Box>
    );
  }

  /* ---------- not found ---------- */
  if (!profile && !mockMeter) {
    return (
      <Box m="20px">
        <Header title="METER NOT FOUND" subtitle={`DRN: ${drn}`} />
        {/* a split meter can report before it is commissioned */}
        <SplitMeterPanel drn={drn} />
        <Typography color={colors.grey[100]}>
          No meter found with that DRN.
        </Typography>
        <Button
          component={RouterLink}
          to="/meters"
          startIcon={<ArrowBackOutlined />}
          sx={{ mt: 2, color: colors.greenAccent[500] }}
        >
          Back to Meters
        </Button>
      </Box>
    );
  }

  return (
    <Box m="20px">
      {/* ---- Back link ---- */}
      <Button
        component={RouterLink}
        to="/meters"
        startIcon={<ArrowBackOutlined />}
        sx={{
          mb: 1,
          color: colors.greenAccent[500],
          textTransform: "none",
          fontSize: "0.82rem",
        }}
      >
        Back to Meters
      </Button>

      {/* ---- Split meter: Indoor / Outdoor / PLC / GSM (only for split meters) ---- */}
      <SplitMeterPanel drn={drn} />

      {/* ---- Header bar ---- */}
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        flexWrap="wrap"
        gap={2}
        mb={2}
      >
        <Box>
          <Typography
            variant="h3"
            color={colors.grey[100]}
            fontWeight="bold"
            fontFamily="monospace"
          >
            {meterNo}
          </Typography>
          <Typography variant="h5" color={colors.greenAccent[500]}>
            {meterName} &mdash; {meterArea}, {meterSuburb}
          </Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1}>
          <Chip
            label={status}
            sx={{
              bgcolor:
                status === "Online"
                  ? "rgba(76,206,172,0.15)"
                  : "rgba(108,117,125,0.2)",
              color: statusChipColor,
              fontWeight: 700,
              fontSize: "0.85rem",
              height: 32,
            }}
          />
          <Chip
            label={isTampered ? "Tampered" : "No Tamper"}
            sx={{
              bgcolor: isTampered
                ? "rgba(219,79,74,0.15)"
                : "rgba(76,206,172,0.1)",
              color: isTampered ? "#db4f4a" : colors.greenAccent[500],
              fontWeight: 700,
              fontSize: "0.85rem",
              height: 32,
            }}
          />
        </Box>
      </Box>

      {/* ---- Tabs ---- */}
      {(() => {
        const isDark = theme.palette.mode === "dark";
        const tabItems = [
          { icon: <SpeedOutlined sx={{ fontSize: 18 }} />, label: "Overview", accent: "#4cceac" },
          { icon: <BarChartOutlined sx={{ fontSize: 18 }} />, label: "Energy Charts", accent: "#00bcd4" },
          { icon: <SwapVertOutlined sx={{ fontSize: 18 }} />, label: "Relay Events", accent: "#00897b" },
          { icon: <PowerSettingsNewOutlined sx={{ fontSize: 18 }} />, label: "Load Control", accent: "#e2726e" },
          { icon: <AccountBalanceWalletOutlined sx={{ fontSize: 18 }} />, label: "Billing & Tariff", accent: "#6870fa" },
          { icon: <FavoriteBorderOutlined sx={{ fontSize: 18 }} />, label: "Meter Health", accent: "#e91e63" },
          { icon: <SolarPowerOutlined sx={{ fontSize: 18 }} />, label: "Net Metering", accent: "#4caf50" },
          { icon: <HistoryOutlined sx={{ fontSize: 18 }} />, label: "Token History", accent: "#a3a3a3" },
          { icon: <TuneOutlined sx={{ fontSize: 18 }} />, label: "Configuration", accent: "#868dfb" },
          { icon: <HomeOutlined sx={{ fontSize: 18 }} />, label: "Home Classification", accent: "#9c27b0" },
          { icon: <AssignmentOutlined sx={{ fontSize: 18 }} />, label: "Commission Report", accent: "#ff9800" },
        ];
        return (
          <Tabs
            value={tab}
            onChange={(_, v) => setTab(v)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              mb: 3,
              bgcolor: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.03)",
              borderRadius: "14px",
              p: "6px",
              minHeight: "auto",
              "& .MuiTabs-indicator": { display: "none" },
              "& .MuiTabs-flexContainer": { gap: "6px" },
              "& .MuiTab-root": {
                minHeight: "40px",
                px: "16px",
                py: "8px",
                borderRadius: "10px",
                textTransform: "none",
                fontWeight: 600,
                fontSize: "0.82rem",
                color: isDark ? colors.grey[400] : colors.grey[300],
                transition: "all 0.2s ease",
                "&:hover": {
                  bgcolor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)",
                  color: isDark ? colors.grey[200] : colors.grey[100],
                },
              },
            }}
          >
            {tabItems.map((t, i) => (
              <Tab
                key={i}
                icon={t.icon}
                iconPosition="start"
                label={t.label}
                sx={{
                  ...(tab === i && {
                    bgcolor: `${t.accent}20`,
                    color: `${t.accent} !important`,
                    border: `1.5px solid ${t.accent}40`,
                    boxShadow: `0 0 12px ${t.accent}15`,
                    "& .MuiSvgIcon-root": { color: t.accent },
                  }),
                }}
              />
            ))}
          </Tabs>
        );
      })()}

      {/* ================================================================ */}
      {/* TAB 0: Overview                                                  */}
      {/* ================================================================ */}
      {tab === 0 && (
        <Box>
          <Box display="flex" justifyContent="flex-end" mb={0.5}>
            <DataBadge live />
          </Box>
          {/* ---- Progress Circle + Satellite Map side by side ---- */}
          <Box display="flex" gap="5px" mb="5px" sx={{ flexDirection: { xs: "column", md: "row" } }}>
            {/* Left: Mains/Heater icons + Progress Circle + Metrics */}
            <Box
              sx={{
                backgroundColor: colors.primary[400],
                borderRadius: "4px",
                p: 3,
                flex: 1,
              }}
            >
              {/* Mains/Heater ON/OFF indicators (actual meter state) */}
              <Box
                display="flex"
                justifyContent="center"
                gap={4}
                mb={2}
              >
                <Box display="flex" alignItems="center" gap={0.8}>
                  <BoltOutlined
                    sx={{
                      color: actualMainsOn
                        ? colors.greenAccent[500]
                        : "#db4f4a",
                      fontSize: 22,
                    }}
                  />
                  <Typography
                    variant="body2"
                    sx={{
                      color: actualMainsOn
                        ? colors.greenAccent[500]
                        : "#db4f4a",
                      fontWeight: 600,
                      fontSize: "0.8rem",
                    }}
                  >
                    Mains {actualMainsOn ? "ON" : "OFF"}
                  </Typography>
                </Box>
                <Box display="flex" alignItems="center" gap={0.8}>
                  <WaterDropOutlined
                    sx={{
                      color: actualHeaterOn
                        ? colors.greenAccent[500]
                        : "#db4f4a",
                      fontSize: 22,
                    }}
                  />
                  <Typography
                    variant="body2"
                    sx={{
                      color: actualHeaterOn
                        ? colors.greenAccent[500]
                        : "#db4f4a",
                      fontWeight: 600,
                      fontSize: "0.8rem",
                    }}
                  >
                    Heater {actualHeaterOn ? "ON" : "OFF"}
                  </Typography>
                </Box>
                <Box display="flex" alignItems="center" gap={0.8}>
                  <ThermostatOutlined
                    sx={{
                      color: isTampered ? "#db4f4a" : colors.greenAccent[500],
                      fontSize: 22,
                    }}
                  />
                  <Typography
                    variant="body2"
                    sx={{
                      color: isTampered ? "#db4f4a" : colors.greenAccent[500],
                      fontWeight: 600,
                      fontSize: "0.8rem",
                    }}
                  >
                    {isTampered ? "Tamper Detected" : "No Tamper"}
                  </Typography>
                </Box>
              </Box>

              {/* Progress Circle */}
              <ProgressCircle units={units} colors={colors} size={250} />

              {/* 5 metrics below circle */}
              <Box
                display="flex"
                justifyContent="center"
                gap={3}
                mt={3}
                flexWrap="wrap"
              >
                <MetricBox
                  label="Power"
                  value={parseFloat(activePower).toFixed(1)}
                  unit="W"
                  color={colors.greenAccent[500]}
                />
                <MetricBox
                  label="Voltage"
                  value={parseFloat(voltage).toFixed(1)}
                  unit="V"
                  color="#f2b705"
                />
                <MetricBox
                  label="Current"
                  value={parseFloat(current).toFixed(2)}
                  unit="A"
                  color="#00b4d8"
                />
                <MetricBox
                  label="Frequency"
                  value={parseFloat(frequency).toFixed(2)}
                  unit="Hz"
                  color="#6870fa"
                />
                <MetricBox
                  label="Signal"
                  value={parseFloat(signalStrength).toFixed(0)}
                  unit="dBm"
                  color={signalLabel(signalStrength).color}
                />
              </Box>
            </Box>

            {/* Right: Google Maps Satellite View */}
            <Box
              sx={{
                backgroundColor: colors.primary[400],
                borderRadius: "4px",
                flex: 1,
                overflow: "hidden",
                position: "relative",
                minHeight: { xs: "300px", md: "auto" },
              }}
            >
              {meterLocation && meterLocation.Lat && meterLocation.Longitude && mapsLoaded ? (
                <>
                  <Box
                    sx={{
                      position: "absolute",
                      top: 12,
                      left: 12,
                      zIndex: 2,
                      bgcolor: "rgba(20,27,45,0.85)",
                      backdropFilter: "blur(6px)",
                      borderRadius: "8px",
                      px: 1.5,
                      py: 0.8,
                    }}
                  >
                    <Typography sx={{ fontSize: "0.7rem", color: colors.greenAccent[500], fontWeight: 700 }}>
                      METER LOCATION
                    </Typography>
                    <Typography sx={{ fontSize: "0.65rem", color: colors.grey[400] }}>
                      {meterLocation.LocationName || `${parseFloat(meterLocation.Lat).toFixed(5)}, ${parseFloat(meterLocation.Longitude).toFixed(5)}`}
                    </Typography>
                  </Box>
                  <GoogleMap
                    mapContainerStyle={{ width: "100%", height: "100%", minHeight: "300px" }}
                    center={{
                      lat: parseFloat(meterLocation.Lat),
                      lng: parseFloat(meterLocation.Longitude),
                    }}
                    zoom={19}
                    mapTypeId="satellite"
                    options={{
                      disableDefaultUI: true,
                      zoomControl: true,
                      mapTypeControl: false,
                      streetViewControl: false,
                      fullscreenControl: true,
                    }}
                  >
                    <Marker
                      position={{
                        lat: parseFloat(meterLocation.Lat),
                        lng: parseFloat(meterLocation.Longitude),
                      }}
                      title={meterLocation.LocationName || drn}
                    />
                  </GoogleMap>
                </>
              ) : (
                <Box
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  height="100%"
                  minHeight="300px"
                  flexDirection="column"
                  gap={1}
                >
                  <MapOutlinedIcon sx={{ fontSize: 48, color: colors.grey[600] }} />
                  <Typography color={colors.grey[500]} fontSize="0.85rem">
                    Location data not available
                  </Typography>
                </Box>
              )}
            </Box>
          </Box>

          {/* ---- Existing cards grid ---- */}
          <Box
            display="grid"
            gridTemplateColumns="repeat(12, 1fr)"
            gridAutoRows="140px"
            gap="5px"
          >
            {/* ---- Power Measurements Card ---- */}
            <Box
              gridColumn="span 6"
              gridRow="span 2"
              backgroundColor={colors.primary[400]}
              p="15px"
              borderRadius="4px"
              overflow="auto"
            >
              <Typography
                variant="h6"
                color={colors.grey[100]}
                fontWeight="bold"
                mb={1}
              >
                Power Measurements
              </Typography>
              <InfoRow
                label="Voltage"
                value={`${parseFloat(voltage).toFixed(1)} V`}
                color="#f2b705"
              />
              <InfoRow
                label="Current"
                value={`${parseFloat(current).toFixed(2)} A`}
                color="#00b4d8"
              />
              <InfoRow
                label="Active Power"
                value={`${parseFloat(activePower).toFixed(2)} kW`}
                color={colors.greenAccent[500]}
              />
              <InfoRow
                label="Reactive Power"
                value={`${parseFloat(reactivePower).toFixed(2)} kVAR`}
              />
              <InfoRow
                label="Apparent Power"
                value={`${parseFloat(apparentPower).toFixed(2)} kVA`}
              />
              <InfoRow
                label="Frequency"
                value={`${parseFloat(frequency).toFixed(2)} Hz`}
                color="#6870fa"
              />
              <InfoRow
                label="Power Factor"
                value={parseFloat(powerFactor).toFixed(3)}
                color={colors.greenAccent[500]}
              />
              <InfoRow
                label="Temperature"
                value={`${parseFloat(temperature).toFixed(1)}\u00B0C`}
                color="#db4f4a"
              />
            </Box>

            {/* ---- Energy Readings Card ---- */}
            <Box
              gridColumn="span 6"
              gridRow="span 2"
              backgroundColor={colors.primary[400]}
              p="15px"
              borderRadius="4px"
              overflow="auto"
            >
              <Typography
                variant="h6"
                color={colors.grey[100]}
                fontWeight="bold"
                mb={1}
              >
                Energy Readings
              </Typography>
              <InfoRow
                label="Active Energy"
                value={`${Number(activeEnergy).toFixed(2)} kWh`}
                color={colors.greenAccent[500]}
              />
              <InfoRow
                label="Reactive Energy"
                value={`${Number(reactiveEnergy).toFixed(2)} kVARh`}
              />
              <InfoRow label="Units" value={units} />
              <InfoRow
                label="Tamper State"
                value={
                  tamperState === "0" || tamperState === "Normal"
                    ? "Normal"
                    : "Tampered"
                }
                color={
                  tamperState === "0" || tamperState === "Normal"
                    ? colors.greenAccent[500]
                    : "#db4f4a"
                }
              />
              <Box mt={2}>
                <Typography
                  variant="body2"
                  color={colors.grey[400]}
                  fontSize="0.72rem"
                >
                  Last Update
                </Typography>
                <Typography
                  variant="body2"
                  color={colors.grey[100]}
                  fontWeight={600}
                >
                  {formatDateTime(lastUpdate)}
                </Typography>
              </Box>
            </Box>

            {/* ---- Network Card ---- */}
            <Box
              gridColumn="span 6"
              gridRow="span 2"
              backgroundColor={colors.primary[400]}
              p="15px"
              borderRadius="4px"
              overflow="auto"
            >
              <Typography
                variant="h6"
                color={colors.grey[100]}
                fontWeight="bold"
                mb={1}
              >
                Network
              </Typography>
              {(() => {
                const sig = signalLabel(signalStrength);
                return (
                  <InfoRow
                    label="Signal Strength"
                    value={`${signalStrength} dBm (${sig.label})`}
                    color={sig.color}
                  />
                );
              })()}
              <InfoRow label="Service Provider" value={serviceProvider} />
              <InfoRow label="SIM Phone" value={simPhone} mono />
              <InfoRow label="IMEI" value={imei} mono />
            </Box>

            {/* ---- Quick Stats Card ---- */}
            <Box
              gridColumn="span 6"
              gridRow="span 2"
              backgroundColor={colors.primary[400]}
              p="15px"
              borderRadius="4px"
              overflow="auto"
            >
              <Typography
                variant="h6"
                color={colors.grey[100]}
                fontWeight="bold"
                mb={1}
              >
                Quick Stats
              </Typography>
              <InfoRow
                label="Tariff Type"
                value={tariffType}
                color={colors.greenAccent[500]}
              />
              <InfoRow
                label="Units Remaining"
                value={`${parseFloat(units).toFixed(1)} kWh`}
                color="#00b4d8"
              />
              <InfoRow label="Transformer" value={transformer} mono />
              <InfoRow label="SIM Number" value={simNumber} mono />
              <InfoRow label="Street" value={profile?.StreetName || "-"} />
              <InfoRow label="DRN" value={drn} mono />
            </Box>
          </Box>

          {/* ---- MQTT Activity Log ---- */}
          <Box mt="5px" backgroundColor={colors.primary[400]} p="15px" borderRadius="4px">
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1.5}>
              Activity Log
            </Typography>
            {(mqttLog.power.length === 0 && mqttLog.energy.length === 0 && mqttLog.relays.length === 0) ? (
              <Typography color={colors.grey[500]} sx={{ textAlign: "center", py: 3 }}>
                No data received for this meter yet.
              </Typography>
            ) : (
              <Box sx={{ maxHeight: 280, overflow: "auto", "&::-webkit-scrollbar": { width: 4 }, "&::-webkit-scrollbar-thumb": { bgcolor: colors.grey[700], borderRadius: 2 } }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      {["Time", "Type", "Details"].map(h => (
                        <TableCell key={h} sx={{ color: colors.greenAccent[500], fontWeight: 600, fontSize: "0.72rem", borderBottom: `1px solid ${colors.grey[700]}`, whiteSpace: "nowrap" }}>{h}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {[
                      ...mqttLog.power.map(p => ({ time: p.date_time, type: "Power", detail: `${parseFloat(p.voltage || 0).toFixed(1)}V / ${parseFloat(p.current || 0).toFixed(2)}A / ${parseFloat(p.active_power || 0).toFixed(0)}W / PF ${parseFloat(p.power_factor || 0).toFixed(2)}`, sort: new Date(p.date_time).getTime() })),
                      ...mqttLog.energy.map(e => ({ time: e.date_time, type: "Energy", detail: `Active: ${(parseFloat(e.active_energy || 0) / 1000).toFixed(2)} kWh / Remaining: ${parseFloat(e.units || 0).toFixed(1)} kWh${parseInt(e.tamper_state) ? " / TAMPER" : ""}`, sort: new Date(e.date_time).getTime() })),
                      ...mqttLog.relays.map(r => ({ time: r.created_at, type: "Relay", detail: `${r.relay_index === 0 ? "Mains" : "Geyser"} → ${parseInt(r.state) ? "ON" : "OFF"} (${r.reason_text || "unknown"})`, sort: new Date(r.created_at).getTime() })),
                    ]
                      .sort((a, b) => b.sort - a.sort)
                      .slice(0, 20)
                      .map((row, i) => {
                        const typeColor = row.type === "Power" ? "#4cceac" : row.type === "Energy" ? "#00b4d8" : "#f2b705";
                        return (
                          <TableRow key={i} sx={{ "&:hover": { bgcolor: "rgba(0,180,216,0.05)" } }}>
                            <TableCell sx={{ color: colors.grey[300], fontSize: "0.72rem", borderBottom: `1px solid ${colors.grey[800]}`, whiteSpace: "nowrap" }}>
                              {row.time ? new Date(row.time).toLocaleString() : "-"}
                            </TableCell>
                            <TableCell sx={{ borderBottom: `1px solid ${colors.grey[800]}` }}>
                              <Box sx={{ bgcolor: `${typeColor}20`, color: typeColor, px: 1, py: 0.2, borderRadius: "4px", display: "inline-block", fontSize: "0.68rem", fontWeight: 700 }}>
                                {row.type}
                              </Box>
                            </TableCell>
                            <TableCell sx={{ color: colors.grey[100], fontSize: "0.72rem", borderBottom: `1px solid ${colors.grey[800]}` }}>
                              {row.detail}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </Box>
            )}
          </Box>
        </Box>
      )}

      {/* TAB 1 (Vend Token) removed — consolidated into Billing & Tariff */}
      {false && (
        <Box>
        <Box display="flex" justifyContent="flex-end" mb={0.5}>
          <DataBadge />
        </Box>
        <Box
          display="grid"
          gridTemplateColumns="repeat(12, 1fr)"
          gridAutoRows="140px"
          gap="5px"
        >
          {/* ---- Customer Info ---- */}
          <Box
            gridColumn="span 5"
            gridRow="span 3"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
            overflow="auto"
          >
            <Typography
              variant="h6"
              color={colors.grey[100]}
              fontWeight="bold"
              mb={2}
            >
              Customer Information
            </Typography>
            <InfoRow label="Customer" value={meterName} />
            <InfoRow label="Meter No" value={meterNo} mono />
            <InfoRow
              label="Account"
              value={mockMeter?.accountNo || drn}
              mono
            />
            <InfoRow label="Area" value={`${meterArea}, ${meterSuburb}`} />
            <InfoRow label="Tariff" value={tariffType} />
            <InfoRow
              label="Current Balance"
              value={`${parseFloat(units).toFixed(1)} kWh`}
              color="#00b4d8"
            />
            <InfoRow
              label="Last Calibrated"
              value={calibrationLog.length > 0 && calibrationLog[0].completed_at
                ? new Date(calibrationLog[0].completed_at).toLocaleString()
                : "Never"}
              color={calibrationLog.length > 0 && calibrationLog[0].result === "VERIFIED" ? "#4cceac"
                : calibrationLog.length > 0 && calibrationLog[0].result === "ACCEPTABLE" ? "#f2b705"
                : colors.grey[400]}
            />
          </Box>

          {/* ---- Vending Form ---- */}
          <Box
            gridColumn="span 7"
            gridRow="span 3"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
            overflow="auto"
          >
            <Typography
              variant="h6"
              color={colors.grey[100]}
              fontWeight="bold"
              mb={2}
            >
              Vend Electricity Token
            </Typography>

            {/* Amount presets */}
            <Box display="flex" gap={1} flexWrap="wrap" mb={2}>
              {presets.map((p) => (
                <Button
                  key={p}
                  variant={
                    vendAmount === String(p) ? "contained" : "outlined"
                  }
                  size="small"
                  onClick={() => setVendAmount(String(p))}
                  sx={{
                    fontSize: "0.78rem",
                    textTransform: "none",
                    color:
                      vendAmount === String(p)
                        ? "#fff"
                        : colors.greenAccent[500],
                    borderColor: colors.greenAccent[500],
                    backgroundColor:
                      vendAmount === String(p)
                        ? colors.greenAccent[700]
                        : "transparent",
                  }}
                >
                  N$ {p}
                </Button>
              ))}
            </Box>

            <TextField
              size="small"
              label="Amount (N$)"
              type="number"
              value={vendAmount}
              onChange={(e) => setVendAmount(e.target.value)}
              sx={{ mb: 2, width: "200px" }}
              inputProps={{ min: 5 }}
            />

            {vendAmount && parseFloat(vendAmount) >= 5 && (
              <Box mb={2}>
                <Typography
                  variant="body2"
                  color={colors.grey[100]}
                  fontWeight={600}
                  mb={1}
                >
                  Breakdown
                </Typography>
                <TableContainer>
                  <Table size="small">
                    <TableBody>
                      {(() => {
                        const amt = parseFloat(vendAmount);
                        const vat = amt * (tariffConfig.vatRate / 100);
                        const fixed = tariffConfig.fixedCharge;
                        const rel = tariffConfig.relLevy;
                        const arrearsDeduct =
                          customer && customer.arrears > 0
                            ? Math.min(
                                customer.arrears,
                                amt *
                                  (tariffConfig.arrearsPercentage / 100)
                              )
                            : 0;
                        const net = amt - vat - fixed - rel - arrearsDeduct;
                        const kWh = tariff?.blocks?.[0]
                          ? (net / tariff.blocks[0].rate).toFixed(2)
                          : (net / 1.68).toFixed(2);
                        const rows = [
                          {
                            label: "Purchase Amount",
                            value: fmtCurrency(amt),
                          },
                          {
                            label: `VAT (${tariffConfig.vatRate}%)`,
                            value: `- ${fmtCurrency(vat)}`,
                          },
                          {
                            label: "Fixed Charge",
                            value: `- ${fmtCurrency(fixed)}`,
                          },
                          {
                            label: "REL Levy",
                            value: `- ${fmtCurrency(rel)}`,
                          },
                        ];
                        if (arrearsDeduct > 0) {
                          rows.push({
                            label: "Arrears Deduction",
                            value: `- ${fmtCurrency(arrearsDeduct)}`,
                          });
                        }
                        rows.push({
                          label: "Net Amount",
                          value: fmtCurrency(net),
                        });
                        rows.push({
                          label: "Estimated kWh",
                          value: `${kWh} kWh`,
                        });
                        return rows.map((r) => (
                          <TableRow key={r.label}>
                            <TableCell
                              sx={{
                                color: colors.grey[100],
                                borderBottom:
                                  "1px solid rgba(255,255,255,0.05)",
                                fontSize: "0.8rem",
                              }}
                            >
                              {r.label}
                            </TableCell>
                            <TableCell
                              align="right"
                              sx={{
                                color: colors.greenAccent[500],
                                fontWeight: 600,
                                borderBottom:
                                  "1px solid rgba(255,255,255,0.05)",
                                fontSize: "0.8rem",
                              }}
                            >
                              {r.value}
                            </TableCell>
                          </TableRow>
                        ));
                      })()}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            )}

            <Button
              variant="contained"
              startIcon={<SendOutlined />}
              onClick={handleVend}
              disabled={!vendAmount || parseFloat(vendAmount) < 5}
              sx={{
                backgroundColor: colors.greenAccent[700],
                "&:hover": { backgroundColor: colors.greenAccent[600] },
                textTransform: "none",
              }}
            >
              Generate Token
            </Button>

            {generatedToken && (
              <Box
                mt={2}
                p={2}
                backgroundColor="rgba(76,206,172,0.1)"
                borderRadius="4px"
                border={`1px solid ${colors.greenAccent[700]}`}
              >
                <Box display="flex" alignItems="center" gap={1}>
                  <ConfirmationNumberOutlined
                    sx={{ color: colors.greenAccent[500] }}
                  />
                  <Typography
                    variant="body1"
                    color={colors.greenAccent[500]}
                    fontWeight={700}
                    fontFamily="monospace"
                    fontSize="0.9rem"
                  >
                    {generatedToken}
                  </Typography>
                  <IconButton
                    size="small"
                    onClick={() =>
                      navigator.clipboard.writeText(generatedToken)
                    }
                    sx={{ color: colors.greenAccent[500] }}
                  >
                    <ContentCopyOutlined sx={{ fontSize: 16 }} />
                  </IconButton>
                </Box>
              </Box>
            )}
          </Box>
        </Box>
        </Box>
      )}

      {/* ================================================================ */}
      {/* TAB 3: Load Control                                              */}
      {/* ================================================================ */}
      {tab === 3 && (
        <Box>
        <Box display="flex" justifyContent="flex-end" mb={0.5}>
          <DataBadge live />
        </Box>
        <Box
          display="grid"
          gridTemplateColumns="repeat(12, 1fr)"
          gridAutoRows="auto"
          gap="5px"
        >
          {/* ---- Mains Control ---- */}
          <Box
            gridColumn="span 6"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Box display="flex" alignItems="center" gap={1} mb={2}>
              <BoltOutlined sx={{ color: "#f2b705" }} />
              <Typography
                variant="h6"
                color={colors.grey[100]}
                fontWeight="bold"
              >
                Mains Control
              </Typography>
            </Box>

            <InfoRow
              label="Current State"
              value={lcMainsState === "1" ? "ON" : "OFF"}
              color={
                lcMainsState === "1" ? colors.greenAccent[500] : "#db4f4a"
              }
            />
            {mainsControl && (
              <>
                <InfoRow
                  label="Last Command"
                  value={
                    mainsControl.state === "1" || mainsControl.state === 1
                      ? "Enable"
                      : "Disable"
                  }
                />
                <InfoRow
                  label="By"
                  value={mainsControl.user || "-"}
                />
                <InfoRow
                  label="Reason"
                  value={mainsControl.reason || "-"}
                />
                <InfoRow
                  label="Processed"
                  value={
                    mainsControl.processed === "1" ||
                    mainsControl.processed === 1
                      ? "Yes"
                      : "Pending"
                  }
                  color={
                    mainsControl.processed === "1" ||
                    mainsControl.processed === 1
                      ? colors.greenAccent[500]
                      : "#f2b705"
                  }
                />
                <InfoRow
                  label="Time"
                  value={formatDateTime(mainsControl.date_time)}
                />
              </>
            )}

            <FormControl fullWidth size="small" sx={{ mt: 2, mb: 1.5 }}>
              <InputLabel sx={{ color: colors.grey[400] }}>Reason</InputLabel>
              <Select
                value={mainsReason}
                onChange={(e) => setMainsReason(e.target.value)}
                label="Reason"
              >
                {LOAD_REASONS.map((r) => (
                  <MenuItem key={r} value={r}>
                    {r}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Typography variant="caption" color={colors.grey[400]} mt={1} mb={0.5}>Control Mode (Enable/Disable Relay Control)</Typography>
            <Box display="flex" gap={1}>
              <Button
                variant="contained"
                startIcon={<CheckCircleOutlined />}
                onClick={() => handleLoadControlClick("mains", "enable")}
                disabled={commandLoading}
                sx={{
                  backgroundColor: colors.greenAccent[700],
                  "&:hover": { backgroundColor: colors.greenAccent[600] },
                  textTransform: "none",
                  flex: 1,
                }}
              >
                Enable
              </Button>
              <Button
                variant="contained"
                startIcon={<CancelOutlined />}
                onClick={() => handleLoadControlClick("mains", "disable")}
                disabled={commandLoading}
                sx={{
                  backgroundColor: "#db4f4a",
                  "&:hover": { backgroundColor: "#c0413c" },
                  textTransform: "none",
                  flex: 1,
                }}
              >
                Disable
              </Button>
            </Box>

            <Typography variant="caption" color={colors.grey[400]} mt={1.5} mb={0.5}>Relay State (Turn Relay ON/OFF)</Typography>
            <Box display="flex" gap={1}>
              <Button
                variant="contained"
                startIcon={<PowerSettingsNewOutlined />}
                onClick={() => handleLoadControlClick("mains_state", "on")}
                disabled={commandLoading}
                sx={{
                  backgroundColor: "#1b5e20",
                  "&:hover": { backgroundColor: "#2e7d32" },
                  textTransform: "none",
                  flex: 1,
                }}
              >
                Turn ON
              </Button>
              <Button
                variant="contained"
                startIcon={<PowerSettingsNewOutlined />}
                onClick={() => handleLoadControlClick("mains_state", "off")}
                disabled={commandLoading}
                sx={{
                  backgroundColor: "#b71c1c",
                  "&:hover": { backgroundColor: "#c62828" },
                  textTransform: "none",
                  flex: 1,
                }}
              >
                Turn OFF
              </Button>
            </Box>
          </Box>

          {/* ---- Heater Control ---- */}
          <Box
            gridColumn="span 6"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Box display="flex" alignItems="center" gap={1} mb={2}>
              <WaterDropOutlined sx={{ color: "#00b4d8" }} />
              <Typography
                variant="h6"
                color={colors.grey[100]}
                fontWeight="bold"
              >
                Heater Control
              </Typography>
            </Box>

            <InfoRow
              label="Current State"
              value={lcGeyserState === "1" ? "ON" : "OFF"}
              color={
                lcGeyserState === "1" ? colors.greenAccent[500] : "#db4f4a"
              }
            />
            {heaterControl && (
              <>
                <InfoRow
                  label="Last Command"
                  value={
                    heaterControl.state === "1" || heaterControl.state === 1
                      ? "Enable"
                      : "Disable"
                  }
                />
                <InfoRow
                  label="By"
                  value={heaterControl.user || "-"}
                />
                <InfoRow
                  label="Reason"
                  value={heaterControl.reason || "-"}
                />
                <InfoRow
                  label="Processed"
                  value={
                    heaterControl.processed === "1" ||
                    heaterControl.processed === 1
                      ? "Yes"
                      : "Pending"
                  }
                  color={
                    heaterControl.processed === "1" ||
                    heaterControl.processed === 1
                      ? colors.greenAccent[500]
                      : "#f2b705"
                  }
                />
                <InfoRow
                  label="Time"
                  value={formatDateTime(heaterControl.date_time)}
                />
              </>
            )}

            <FormControl fullWidth size="small" sx={{ mt: 2, mb: 1.5 }}>
              <InputLabel sx={{ color: colors.grey[400] }}>Reason</InputLabel>
              <Select
                value={heaterReason}
                onChange={(e) => setHeaterReason(e.target.value)}
                label="Reason"
              >
                {LOAD_REASONS.map((r) => (
                  <MenuItem key={r} value={r}>
                    {r}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Typography variant="caption" color={colors.grey[400]} mt={1} mb={0.5}>Control Mode (Enable/Disable Relay Control)</Typography>
            <Box display="flex" gap={1}>
              <Button
                variant="contained"
                startIcon={<CheckCircleOutlined />}
                onClick={() => handleLoadControlClick("heater", "enable")}
                disabled={commandLoading}
                sx={{
                  backgroundColor: colors.greenAccent[700],
                  "&:hover": { backgroundColor: colors.greenAccent[600] },
                  textTransform: "none",
                  flex: 1,
                }}
              >
                Enable
              </Button>
              <Button
                variant="contained"
                startIcon={<CancelOutlined />}
                onClick={() => handleLoadControlClick("heater", "disable")}
                disabled={commandLoading}
                sx={{
                  backgroundColor: "#db4f4a",
                  "&:hover": { backgroundColor: "#c0413c" },
                  textTransform: "none",
                  flex: 1,
                }}
              >
                Disable
              </Button>
            </Box>

            <Typography variant="caption" color={colors.grey[400]} mt={1.5} mb={0.5}>Relay State (Turn Relay ON/OFF)</Typography>
            <Box display="flex" gap={1}>
              <Button
                variant="contained"
                startIcon={<PowerSettingsNewOutlined />}
                onClick={() => handleLoadControlClick("heater_state", "on")}
                disabled={commandLoading}
                sx={{
                  backgroundColor: "#1b5e20",
                  "&:hover": { backgroundColor: "#2e7d32" },
                  textTransform: "none",
                  flex: 1,
                }}
              >
                Turn ON
              </Button>
              <Button
                variant="contained"
                startIcon={<PowerSettingsNewOutlined />}
                onClick={() => handleLoadControlClick("heater_state", "off")}
                disabled={commandLoading}
                sx={{
                  backgroundColor: "#b71c1c",
                  "&:hover": { backgroundColor: "#c62828" },
                  textTransform: "none",
                  flex: 1,
                }}
              >
                Turn OFF
              </Button>
            </Box>
          </Box>

          {/* ---- Mains State (read-only feedback) ---- */}
          <Box
            gridColumn="span 6"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Box display="flex" alignItems="center" gap={1} mb={2}>
              <ElectricalServicesOutlined sx={{ color: "#f2b705" }} />
              <Typography
                variant="h6"
                color={colors.grey[100]}
                fontWeight="bold"
              >
                Mains State (Feedback)
              </Typography>
            </Box>
            {mainsState ? (
              <>
                <InfoRow
                  label="State"
                  value={
                    mainsState.state === "1" || mainsState.state === 1
                      ? "ON"
                      : mainsState.state === "0" || mainsState.state === 0
                      ? "OFF"
                      : mainsState.state || "Unknown"
                  }
                  color={
                    mainsState.state === "1" || mainsState.state === 1
                      ? colors.greenAccent[500]
                      : "#db4f4a"
                  }
                />
                <InfoRow
                  label="Last Updated"
                  value={formatDateTime(mainsState.date_time)}
                />
              </>
            ) : (
              <Typography
                variant="body2"
                color={colors.grey[500]}
              >
                No mains state data available
              </Typography>
            )}
          </Box>

          {/* ---- Heater State (read-only feedback) ---- */}
          <Box
            gridColumn="span 6"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Box display="flex" alignItems="center" gap={1} mb={2}>
              <WaterDropOutlined sx={{ color: "#00b4d8" }} />
              <Typography
                variant="h6"
                color={colors.grey[100]}
                fontWeight="bold"
              >
                Heater State (Feedback)
              </Typography>
            </Box>
            {heaterState ? (
              <>
                <InfoRow
                  label="State"
                  value={
                    heaterState.state === "1" || heaterState.state === 1
                      ? "ON"
                      : heaterState.state === "0" || heaterState.state === 0
                      ? "OFF"
                      : heaterState.state || "Unknown"
                  }
                  color={
                    heaterState.state === "1" || heaterState.state === 1
                      ? colors.greenAccent[500]
                      : "#db4f4a"
                  }
                />
                <InfoRow
                  label="Last Updated"
                  value={formatDateTime(heaterState.date_time)}
                />
              </>
            ) : (
              <Typography
                variant="body2"
                color={colors.grey[500]}
              >
                No heater state data available
              </Typography>
            )}
          </Box>
        </Box>
        </Box>
      )}

      {/* ================================================================ */}
      {/* TAB 4: Billing & Tariff                                          */}
      {/* ================================================================ */}
      {tab === 4 && (
        <Box>
        <Box display="flex" justifyContent="flex-end" mb={0.5}>
          <DataBadge />
        </Box>

        {/* Billing sub-tabs */}
        <Tabs value={billingSubTab} onChange={(_, v) => setBillingSubTab(v)} sx={{ mb: 2,
          "& .MuiTab-root": { color: colors.grey[300], fontWeight: 600, textTransform: "none" },
          "& .Mui-selected": { color: colors.greenAccent[500] },
          "& .MuiTabs-indicator": { backgroundColor: colors.greenAccent[500] } }}>
          <Tab label="Billing Overview" />
          <Tab label="Prepaid" />
          <Tab label="Postpaid" />
          <Tab label="Tariff Rates" />
          <Tab label="Mode History" />
        </Tabs>

        {/* ---- Sub-tab 0: Billing Overview ---- */}
        {billingSubTab === 0 && (
        <Box display="grid" gridTemplateColumns="repeat(12, 1fr)" gridAutoRows="140px" gap="5px">
          <Box gridColumn="span 6" gridRow="span 2" backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" overflow="auto">
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>Billing Information</Typography>
            <InfoRow label="Billing Mode" value={billingConfig?.billing_mode || "Prepaid"} color={billingConfig?.billing_mode === "Postpaid" ? "#00b4d8" : colors.greenAccent[500]} />
            <InfoRow label="Meter Tier" value={billingConfig?.meter_tier || tariffType} />
            <InfoRow label="Credit Option" value={billingConfig?.credit_option || "Standard"} />
            <InfoRow label="Current Balance" value={`${parseFloat(units).toFixed(1)} kWh`} color="#00b4d8" />
            <InfoRow label="Last Token" value={tokenHistory[0]?.token_id || "---"} mono color={colors.greenAccent[500]} />
            {customer && (
              <>
                <InfoRow label="Customer Status" value={customer.status} color={customer.status === "Active" ? colors.greenAccent[500] : "#db4f4a"} />
                <InfoRow label="Arrears" value={fmtCurrency(customer.arrears)} color={customer.arrears > 0 ? "#db4f4a" : colors.greenAccent[500]} />
              </>
            )}
          </Box>
          <Box gridColumn="span 6" gridRow="span 2" backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" overflow="auto">
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>Billing Configuration</Typography>
            {billingConfig?.billing_mode === "Postpaid" ? (
              <>
                <InfoRow label="Billing Period" value={billingConfig?.billing_period || "1st of Month"} />
                <InfoRow label="Credit Days" value={billingConfig?.billing_credit_days || "14 Days"} />
                <InfoRow label="Turn-off Amount" value={billingConfig?.turn_off_max_amount ? `N$ ${billingConfig.turn_off_max_amount}` : "Not set"} />
                <InfoRow label="Turn-on Amount" value={billingConfig?.turn_on_max_amount ? `N$ ${billingConfig.turn_on_max_amount}` : "Not set"} />
                <InfoRow label="Notifications" value={Array.isArray(billingConfig?.notification_types) ? billingConfig.notification_types.join(", ") : String(billingConfig?.notification_types || "SMS, Push").replace(/,/g, ", ")} />
              </>
            ) : (
              <>
                <InfoRow label="Credit Option" value={billingConfig?.credit_option || "Standard"} />
                <InfoRow label="Notification Frequency" value={billingConfig?.notification_frequency || "Daily"} />
                <InfoRow label="Auto Credit Updates" value={billingConfig?.automatic_credit_updates ? "Enabled" : "Disabled"} />
                <InfoRow label="Notifications" value={Array.isArray(billingConfig?.notification_types) ? billingConfig.notification_types.join(", ") : String(billingConfig?.notification_types || "SMS, Push").replace(/,/g, ", ")} />
              </>
            )}
          </Box>
          <Box gridColumn="span 12" gridRow="span 1" backgroundColor={colors.primary[400]} p="15px" borderRadius="4px" overflow="auto">
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>System Charges</Typography>
            <Box display="flex" gap={4} flexWrap="wrap">
              {[
                { label: "VAT Rate", value: `${tariffConfig.vatRate}%` },
                { label: "Fixed Charge", value: fmtCurrency(tariffConfig.fixedCharge) },
                { label: "REL Levy", value: fmtCurrency(tariffConfig.relLevy) },
                { label: "Min Purchase", value: fmtCurrency(tariffConfig.minPurchase) },
                { label: "Arrears Deduction", value: `${tariffConfig.arrearsPercentage}%` },
              ].map(item => (
                <Box key={item.label}>
                  <Typography variant="body2" color={colors.greenAccent[500]} fontSize="0.72rem">{item.label}</Typography>
                  <Typography variant="body1" color={colors.grey[100]} fontWeight={600}>{item.value}</Typography>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
        )}

        {/* ---- Sub-tab 1: Prepaid ---- */}
        {billingSubTab === 1 && (
        <Box display="grid" gridTemplateColumns="repeat(12, 1fr)" gridAutoRows="140px" gap="5px">
          <Box gridColumn="span 6" gridRow="span 3" backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" overflow="auto">
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={2}>Vend Electricity Token</Typography>
            <Box display="flex" gap={1} flexWrap="wrap" mb={2}>
              {presets.map((p) => (
                <Button key={p} variant={vendAmount === String(p) ? "contained" : "outlined"} size="small" onClick={() => setVendAmount(String(p))}
                  sx={{ fontSize: "0.78rem", textTransform: "none", color: vendAmount === String(p) ? "#fff" : colors.greenAccent[500], borderColor: colors.greenAccent[500], backgroundColor: vendAmount === String(p) ? colors.greenAccent[700] : "transparent" }}>
                  N$ {p}
                </Button>
              ))}
            </Box>
            <TextField size="small" label="Amount (N$)" type="number" value={vendAmount} onChange={(e) => setVendAmount(e.target.value)} sx={{ mb: 2, width: "200px" }} inputProps={{ min: 5 }} />
            {vendAmount && parseFloat(vendAmount) >= 5 && (
              <Box mb={2}>
                <Typography variant="body2" color={colors.grey[100]} fontWeight={600} mb={1}>Breakdown</Typography>
                <TableContainer><Table size="small"><TableBody>
                  {(() => {
                    const amt = parseFloat(vendAmount);
                    const vat = amt * (tariffConfig.vatRate / 100);
                    const fixed = tariffConfig.fixedCharge;
                    const rel = tariffConfig.relLevy;
                    const arrearsDeduct = customer && customer.arrears > 0 ? Math.min(customer.arrears, amt * (tariffConfig.arrearsPercentage / 100)) : 0;
                    const net = amt - vat - fixed - rel - arrearsDeduct;
                    const kWh = tariff?.blocks?.[0] ? (net / tariff.blocks[0].rate).toFixed(2) : (net / 1.68).toFixed(2);
                    const rows = [
                      { label: "Purchase Amount", value: fmtCurrency(amt) },
                      { label: `VAT (${tariffConfig.vatRate}%)`, value: `- ${fmtCurrency(vat)}` },
                      { label: "Fixed Charge", value: `- ${fmtCurrency(fixed)}` },
                      { label: "REL Levy", value: `- ${fmtCurrency(rel)}` },
                    ];
                    if (arrearsDeduct > 0) rows.push({ label: "Arrears Deduction", value: `- ${fmtCurrency(arrearsDeduct)}` });
                    rows.push({ label: "Net Amount", value: fmtCurrency(net) }, { label: "Estimated kWh", value: `${kWh} kWh` });
                    return rows.map((r) => (
                      <TableRow key={r.label}>
                        <TableCell sx={{ color: colors.grey[100], borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: "0.8rem" }}>{r.label}</TableCell>
                        <TableCell align="right" sx={{ color: colors.greenAccent[500], fontWeight: 600, borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: "0.8rem" }}>{r.value}</TableCell>
                      </TableRow>
                    ));
                  })()}
                </TableBody></Table></TableContainer>
              </Box>
            )}
            <Button variant="contained" startIcon={<SendOutlined />} onClick={handleVend} disabled={!vendAmount || parseFloat(vendAmount) < 5}
              sx={{ backgroundColor: colors.greenAccent[700], "&:hover": { backgroundColor: colors.greenAccent[600] }, textTransform: "none" }}>
              Generate Token
            </Button>
            {generatedToken && (
              <Box mt={2} p={2} backgroundColor="rgba(76,206,172,0.1)" borderRadius="4px" border={`1px solid ${colors.greenAccent[700]}`}>
                <Box display="flex" alignItems="center" gap={1}>
                  <ConfirmationNumberOutlined sx={{ color: colors.greenAccent[500] }} />
                  <Typography variant="body1" color={colors.greenAccent[500]} fontWeight={700} fontFamily="monospace" fontSize="0.9rem">{generatedToken}</Typography>
                  <IconButton size="small" onClick={() => navigator.clipboard.writeText(generatedToken)} sx={{ color: colors.greenAccent[500] }}><ContentCopyOutlined sx={{ fontSize: 16 }} /></IconButton>
                </Box>
              </Box>
            )}
          </Box>
          <Box gridColumn="span 6" gridRow="span 3" backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" overflow="auto">
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={2}>Recent Processed Tokens</Typography>
            {tokenHistory.length > 0 ? (
              <TableContainer><Table size="small">
                <TableHead><TableRow>
                  {["Token ID", "Date/Time", "kWh", "Status"].map((col) => (
                    <TableCell key={col} sx={{ color: colors.greenAccent[500], fontWeight: 600, fontSize: "0.75rem", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>{col}</TableCell>
                  ))}
                </TableRow></TableHead>
                <TableBody>
                  {tokenHistory.slice(0, 10).map((t, i) => {
                    const isAccepted = (t.display_msg || "").toLowerCase().includes("accept");
                    return (
                      <TableRow key={t.id || i}>
                        <TableCell sx={{ color: colors.grey[100], fontFamily: "monospace", fontSize: "0.72rem", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{t.token_id}</TableCell>
                        <TableCell sx={{ color: colors.grey[100], fontSize: "0.78rem", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{t.date_time ? new Date(t.date_time).toLocaleString() : "-"}</TableCell>
                        <TableCell sx={{ color: colors.greenAccent[500], fontSize: "0.78rem", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{parseFloat(t.token_amount || 0).toFixed(1)}</TableCell>
                        <TableCell sx={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                          <Chip label={isAccepted ? "Accepted" : (t.display_msg || "Unknown")} size="small"
                            sx={{ bgcolor: isAccepted ? "rgba(76,206,172,0.15)" : "rgba(219,79,74,0.15)", color: isAccepted ? colors.greenAccent[500] : "#db4f4a", fontWeight: 600, fontSize: "0.68rem", height: 22 }} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table></TableContainer>
            ) : (
              <Typography color={colors.grey[500]} sx={{ textAlign: "center", py: 4 }}>No tokens processed yet.</Typography>
            )}
          </Box>
        </Box>
        )}

        {/* ---- Sub-tab 2: Postpaid ---- */}
        {billingSubTab === 2 && (
        <Box display="grid" gridTemplateColumns="repeat(12, 1fr)" gridAutoRows="140px" gap="5px">
          <Box gridColumn="span 12" gridRow="span 1" backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" overflow="auto">
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
              <Typography variant="h6" color={colors.grey[100]} fontWeight="bold">Postpaid Configuration</Typography>
              <Chip label={billingConfig?.billing_mode === "Postpaid" ? "Active" : "Inactive"} size="small"
                sx={{ backgroundColor: billingConfig?.billing_mode === "Postpaid" ? "rgba(76,206,172,0.15)" : "rgba(219,79,74,0.15)",
                  color: billingConfig?.billing_mode === "Postpaid" ? colors.greenAccent[500] : "#db4f4a", fontWeight: 600 }} />
            </Box>
            <Box display="flex" gap={4} flexWrap="wrap">
              <Box><Typography variant="body2" color={colors.greenAccent[500]} fontSize="0.72rem">Billing Period</Typography>
                <Typography variant="body1" color={colors.grey[100]} fontWeight={600}>{billingConfig?.billing_period || "1st of Month"}</Typography></Box>
              <Box><Typography variant="body2" color={colors.greenAccent[500]} fontSize="0.72rem">Credit Days</Typography>
                <Typography variant="body1" color={colors.grey[100]} fontWeight={600}>{billingConfig?.billing_credit_days || "14 Days"}</Typography></Box>
              <Box><Typography variant="body2" color={colors.greenAccent[500]} fontSize="0.72rem">Turn-off Threshold</Typography>
                <Typography variant="body1" color={colors.grey[100]} fontWeight={600}>{billingConfig?.turn_off_max_amount ? `N$ ${billingConfig.turn_off_max_amount}` : "Not set"}</Typography></Box>
              <Box><Typography variant="body2" color={colors.greenAccent[500]} fontSize="0.72rem">Turn-on Threshold</Typography>
                <Typography variant="body1" color={colors.grey[100]} fontWeight={600}>{billingConfig?.turn_on_max_amount ? `N$ ${billingConfig.turn_on_max_amount}` : "Not set"}</Typography></Box>
            </Box>
          </Box>
          <Box gridColumn="span 12" gridRow="span 3" backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" overflow="auto">
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>Postpaid Bills</Typography>
            {postpaidBillsForMeter.length > 0 ? (
              <TableContainer><Table size="small">
                <TableHead><TableRow>
                  {["Period", "kWh", "Energy Charge", "Fixed", "VAT", "Total", "Paid", "Due Date", "Status"].map(col => (
                    <TableCell key={col} align={["Energy Charge","Fixed","VAT","Total","Paid"].includes(col) ? "right" : "left"}
                      sx={{ color: colors.greenAccent[500], fontWeight: 600, fontSize: "0.75rem", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>{col}</TableCell>
                  ))}
                </TableRow></TableHead>
                <TableBody>
                  {postpaidBillsForMeter.map((b) => (
                    <TableRow key={b.id} hover>
                      <TableCell sx={{ color: colors.grey[100], fontSize: "0.78rem", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                        {new Date(b.bill_period_start).toLocaleDateString("en-ZA")} - {new Date(b.bill_period_end).toLocaleDateString("en-ZA")}
                      </TableCell>
                      <TableCell sx={{ color: colors.grey[100], borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{Number(b.total_kwh).toFixed(1)}</TableCell>
                      <TableCell align="right" sx={{ color: colors.grey[100], borderBottom: "1px solid rgba(255,255,255,0.05)" }}>N$ {Number(b.energy_charge).toFixed(2)}</TableCell>
                      <TableCell align="right" sx={{ color: colors.grey[100], borderBottom: "1px solid rgba(255,255,255,0.05)" }}>N$ {Number(b.fixed_charge).toFixed(2)}</TableCell>
                      <TableCell align="right" sx={{ color: colors.grey[100], borderBottom: "1px solid rgba(255,255,255,0.05)" }}>N$ {Number(b.vat_amount).toFixed(2)}</TableCell>
                      <TableCell align="right" sx={{ color: colors.grey[100], fontWeight: 700, borderBottom: "1px solid rgba(255,255,255,0.05)" }}>N$ {Number(b.total_amount).toFixed(2)}</TableCell>
                      <TableCell align="right" sx={{ color: colors.grey[100], borderBottom: "1px solid rgba(255,255,255,0.05)" }}>N$ {Number(b.paid_amount).toFixed(2)}</TableCell>
                      <TableCell sx={{ color: colors.grey[100], borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                        {new Date(b.due_date).toLocaleDateString("en-ZA", { year: "numeric", month: "short", day: "numeric" })}
                      </TableCell>
                      <TableCell sx={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                        <Chip label={b.status} size="small" sx={{
                          bgcolor: b.status === "Paid" ? "rgba(76,206,172,0.15)" : b.status === "Overdue" ? "rgba(219,79,74,0.15)" : "rgba(0,180,216,0.15)",
                          color: b.status === "Paid" ? colors.greenAccent[500] : b.status === "Overdue" ? "#db4f4a" : "#00b4d8",
                          fontWeight: 600, fontSize: "0.68rem", height: 22 }} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table></TableContainer>
            ) : (
              <Typography color={colors.grey[500]} sx={{ textAlign: "center", py: 4 }}>
                {billingConfig?.billing_mode === "Postpaid" ? "No postpaid bills generated yet for this meter." : "This meter is in Prepaid mode. Switch to Postpaid to enable billing."}
              </Typography>
            )}
          </Box>
        </Box>
        )}

        {/* ---- Sub-tab 3: Tariff Rates ---- */}
        {billingSubTab === 3 && (
        <Box display="grid" gridTemplateColumns="repeat(12, 1fr)" gridAutoRows="140px" gap="5px">
          {/* Tariff Assignment Info Card */}
          <Box gridColumn="span 12" gridRow="span 2" backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" overflow="auto">
            <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb="12px">
              <Box>
                <Typography variant="h6" color={colors.grey[100]} fontWeight="bold">Tariff Assignment</Typography>
                <Typography variant="caption" color={colors.grey[400]}>Current tariff group and live rate for this meter</Typography>
              </Box>
              <Button size="small" variant="contained" onClick={() => { setChangeTariffOpen(true); setChangeTariffTarget(""); }}
                sx={{ backgroundColor: colors.blueAccent[500], color: "#000", fontWeight: 600, textTransform: "none" }}>
                Change Tariff
              </Button>
            </Box>
            <Box display="flex" gap="16px" flexWrap="wrap">
              <Box flex="1" minWidth="180px" backgroundColor={colors.primary[500]} p="14px" borderRadius="4px">
                <Typography variant="caption" color={colors.grey[400]}>Tariff Group</Typography>
                <Typography variant="h5" color={colors.greenAccent[500]} fontWeight="bold">{tariffInfo?.tariffGroup?.name || tariff?.name || "Not assigned"}</Typography>
              </Box>
              <Box flex="1" minWidth="140px" backgroundColor={colors.primary[500]} p="14px" borderRadius="4px">
                <Typography variant="caption" color={colors.grey[400]}>Type</Typography>
                <Typography variant="body1" color={colors.grey[100]} fontWeight="600">
                  {(tariffInfo?.tariffGroup?.type || tariff?.type) === "TOU" ? "Time-of-Use" : (tariffInfo?.tariffGroup?.type || tariff?.type) === "Block" ? "Block/Tiered" : (tariffInfo?.tariffGroup?.type || tariff?.type) || "Flat"}
                </Typography>
              </Box>
              <Box flex="1" minWidth="140px" backgroundColor={colors.primary[500]} p="14px" borderRadius="4px">
                <Typography variant="caption" color={colors.grey[400]}>Billing Mode</Typography>
                <Chip size="small" label={(tariffInfo?.tariffGroup?.billingType || billingConfig?.mode || "prepaid").toUpperCase()}
                  sx={{ mt: "4px", backgroundColor: (tariffInfo?.tariffGroup?.billingType || billingConfig?.mode) === "postpaid" ? "#f2b70522" : "#4cceac22",
                    color: (tariffInfo?.tariffGroup?.billingType || billingConfig?.mode) === "postpaid" ? "#f2b705" : "#4cceac", fontWeight: 700 }} />
              </Box>
              <Box flex="1" minWidth="140px" backgroundColor={colors.primary[500]} p="14px" borderRadius="4px">
                <Typography variant="caption" color={colors.grey[400]}>Current Live Rate</Typography>
                <Typography variant="h5" color="#f2b705" fontWeight="bold">
                  N$ {tariffInfo?.currentRate != null ? Number(tariffInfo.currentRate).toFixed(2) : tariff?.blocks?.[0]?.rate ? Number(tariff.blocks[0].rate).toFixed(2) : "—"}/kWh
                </Typography>
              </Box>
              {tariffInfo?.tariffGroup?.type === "TOU" && tariffInfo?.currentPeriod && (
                <Box flex="1" minWidth="140px" backgroundColor={colors.primary[500]} p="14px" borderRadius="4px">
                  <Typography variant="caption" color={colors.grey[400]}>TOU Period</Typography>
                  <Chip size="small" label={tariffInfo.currentPeriod.toUpperCase()}
                    sx={{ mt: "4px", fontWeight: 700,
                      backgroundColor: tariffInfo.currentPeriod === "peak" ? "#db4f4a22" : tariffInfo.currentPeriod === "standard" ? "#f2b70522" : "#4cceac22",
                      color: tariffInfo.currentPeriod === "peak" ? "#db4f4a" : tariffInfo.currentPeriod === "standard" ? "#f2b705" : "#4cceac" }} />
                  {tariffInfo.nextPeriodChange && (
                    <Typography variant="caption" color={colors.grey[400]} display="block" mt="4px">Next: {tariffInfo.nextPeriodChange.period} in {tariffInfo.nextPeriodChange.hoursUntil}h</Typography>
                  )}
                </Box>
              )}
              <Box flex="1" minWidth="140px" backgroundColor={colors.primary[500]} p="14px" borderRadius="4px">
                <Typography variant="caption" color={colors.grey[400]}>Effective Date</Typography>
                <Typography variant="body2" color={colors.grey[100]} fontWeight="600">
                  {tariffInfo?.tariffGroup?.effectiveDate ? new Date(tariffInfo.tariffGroup.effectiveDate).toLocaleDateString("en-ZA") : "N/A"}
                </Typography>
              </Box>
            </Box>
          </Box>

          {/* Meter Tariff Rate Table */}
          <Box gridColumn="span 6" gridRow="span 3" backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" overflow="auto">
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>Meter Tariff Rate Table</Typography>
            <Typography variant="caption" color={colors.grey[400]} display="block" mb={1}>10-slot tariff rates configured on this meter</Typography>
            {meterTariffRates ? (
              <TableContainer><Table size="small">
                <TableHead><TableRow>
                  {["Index", "Tier", "Rate (N$/kWh)"].map(col => (
                    <TableCell key={col} align={col.includes("Rate") ? "right" : "left"}
                      sx={{ color: colors.greenAccent[500], fontWeight: 600, fontSize: "0.75rem", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>{col}</TableCell>
                  ))}
                </TableRow></TableHead>
                <TableBody>
                  {meterTariffRates.map((r) => (
                    <TableRow key={r.index} hover>
                      <TableCell sx={{ color: colors.grey[100], fontSize: "0.8rem", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{r.index}</TableCell>
                      <TableCell sx={{ color: colors.grey[100], fontSize: "0.8rem", fontWeight: 600, borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{r.label}</TableCell>
                      <TableCell align="right" sx={{ color: "#f2b705", fontWeight: 600, fontSize: "0.8rem", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                        N$ {Number(r.rate).toFixed(4)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table></TableContainer>
            ) : (
              <Typography color={colors.grey[500]} sx={{ textAlign: "center", py: 4 }}>Using default tariff rates</Typography>
            )}
          </Box>

          {/* Tariff Change History */}
          <Box gridColumn="span 6" gridRow="span 3" backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" overflow="auto">
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>Tariff Change History</Typography>
            {tariffHistoryData.length > 0 ? (
              <TableContainer><Table size="small">
                <TableHead><TableRow>
                  {["Date", "From", "To", "MQTT"].map(col => (
                    <TableCell key={col} sx={{ color: colors.greenAccent[500], fontWeight: 600, fontSize: "0.75rem", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>{col}</TableCell>
                  ))}
                </TableRow></TableHead>
                <TableBody>
                  {tariffHistoryData.slice(0, 15).map((h, idx) => (
                    <TableRow key={idx} hover>
                      <TableCell sx={{ color: colors.grey[100], fontSize: "0.75rem", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                        {new Date(h.created_at).toLocaleDateString("en-ZA", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </TableCell>
                      <TableCell sx={{ color: "#db4f4a", fontSize: "0.75rem", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{h.previousTariff}</TableCell>
                      <TableCell sx={{ color: colors.greenAccent[500], fontWeight: 600, fontSize: "0.75rem", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{h.newTariff}</TableCell>
                      <TableCell sx={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                        <Chip size="small" label={h.mqttStatus || "—"}
                          sx={{ fontSize: "0.6rem", height: 20,
                            backgroundColor: h.mqttStatus === "sent" ? "#4cceac22" : "#f2b70522",
                            color: h.mqttStatus === "sent" ? "#4cceac" : "#f2b705", fontWeight: 600 }} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table></TableContainer>
            ) : (
              <Typography color={colors.grey[500]} sx={{ textAlign: "center", py: 4 }}>No tariff changes recorded</Typography>
            )}
          </Box>
        </Box>
        )}

        {/* Change Tariff Dialog */}
        <Dialog open={changeTariffOpen} onClose={() => setChangeTariffOpen(false)} maxWidth="sm" fullWidth
          PaperProps={{ sx: { backgroundColor: colors.primary[400], backgroundImage: "none" } }}>
          <DialogTitle sx={{ color: colors.grey[100], fontWeight: 700 }}>Change Tariff — {drn}</DialogTitle>
          <DialogContent>
            <Box display="flex" flexDirection="column" gap="16px" mt="10px">
              <Box backgroundColor={colors.primary[500]} p="12px" borderRadius="4px">
                <Typography variant="caption" color={colors.grey[400]}>Current Tariff</Typography>
                <Typography variant="body1" color={colors.grey[100]} fontWeight="600">{tariffInfo?.tariffGroup?.name || tariff?.name || "Not assigned"}</Typography>
              </Box>
              <FormControl fullWidth size="small">
                <InputLabel>New Tariff Group</InputLabel>
                <Select label="New Tariff Group" value={changeTariffTarget} onChange={(e) => setChangeTariffTarget(e.target.value)}>
                  {allTariffGroups.filter(g => g.name !== (tariffInfo?.tariffGroup?.name || tariff?.name)).map((g) => (
                    <MenuItem key={g.id} value={g.name}>{g.name} ({g.type})</MenuItem>
                  ))}
                </Select>
              </FormControl>
              {changeTariffTarget && (
                <Alert severity="info" sx={{ backgroundColor: "#1e3a5f", color: colors.grey[100] }}>
                  This will update the tariff and push new rates via MQTT to the meter.
                </Alert>
              )}
            </Box>
          </DialogContent>
          <DialogActions sx={{ p: "16px" }}>
            <Button onClick={() => setChangeTariffOpen(false)} sx={{ color: colors.grey[300] }}>Cancel</Button>
            <Button variant="contained" disabled={!changeTariffTarget || changeTariffLoading}
              onClick={handleChangeMeterTariff}
              startIcon={changeTariffLoading ? <CircularProgress size={14} sx={{ color: "#000" }} /> : <SendOutlined />}
              sx={{ backgroundColor: colors.greenAccent[500], color: "#000", fontWeight: 600 }}>
              Assign & Push
            </Button>
          </DialogActions>
        </Dialog>

        {/* ---- Sub-tab 4: Mode History ---- */}
        {billingSubTab === 4 && (
        <Box backgroundColor={colors.primary[400]} borderRadius="4px" p="20px" overflow="auto">
          <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>Billing Mode Switch History</Typography>
          {modeHistory.length > 0 ? (
            <TableContainer><Table size="small">
              <TableHead><TableRow>
                {["Date", "From", "To", "Remaining Credit", "Reason", "Switched By"].map(col => (
                  <TableCell key={col} sx={{ color: colors.greenAccent[500], fontWeight: 600, fontSize: "0.75rem", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>{col}</TableCell>
                ))}
              </TableRow></TableHead>
              <TableBody>
                {modeHistory.map((h) => (
                  <TableRow key={h.id} hover>
                    <TableCell sx={{ color: colors.grey[100], fontSize: "0.78rem", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                      {new Date(h.created_at).toLocaleString("en-ZA")}
                    </TableCell>
                    <TableCell sx={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                      <Chip label={h.from_mode} size="small" sx={{
                        bgcolor: h.from_mode === "Prepaid" ? "rgba(76,206,172,0.15)" : "rgba(0,180,216,0.15)",
                        color: h.from_mode === "Prepaid" ? colors.greenAccent[500] : "#00b4d8", fontWeight: 600, fontSize: "0.68rem", height: 22 }} />
                    </TableCell>
                    <TableCell sx={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                      <Chip label={h.to_mode} size="small" sx={{
                        bgcolor: h.to_mode === "Prepaid" ? "rgba(76,206,172,0.15)" : "rgba(0,180,216,0.15)",
                        color: h.to_mode === "Prepaid" ? colors.greenAccent[500] : "#00b4d8", fontWeight: 600, fontSize: "0.68rem", height: 22 }} />
                    </TableCell>
                    <TableCell sx={{ color: colors.grey[100], borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                      {Number(h.remaining_credit_kwh).toFixed(1)} kWh
                    </TableCell>
                    <TableCell sx={{ color: colors.grey[300], borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{h.reason || "-"}</TableCell>
                    <TableCell sx={{ color: colors.grey[300], borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{h.switched_by || "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table></TableContainer>
          ) : (
            <Typography color={colors.grey[500]} sx={{ textAlign: "center", py: 4 }}>No mode switches recorded for this meter.</Typography>
          )}
        </Box>
        )}

        </Box>
      )}

      {/* ================================================================ */}
      {/* TAB 8: Configuration                                             */}
      {/* ================================================================ */}
      {tab === 8 && (
        <Box>
        <Box display="flex" justifyContent="flex-end" mb={0.5}>
          <DataBadge live />
        </Box>
        <Box
          display="grid"
          gridTemplateColumns="repeat(12, 1fr)"
          gridAutoRows="140px"
          gap="5px"
        >
          {/* ── Device Actions ── */}
          <Box
            gridColumn="span 6"
            gridRow="span 2"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={2}>
              Device Actions
            </Typography>
            <Box display="flex" flexDirection="column" gap={1.5}>
              <Button variant="outlined" startIcon={<BluetoothDisabled />} disabled={commandLoading}
                onClick={() => setConfirmDialog({ open: true, type: "config_reset_ble", action: "reset_ble" })}
                sx={{ textTransform: "none", justifyContent: "flex-start", color: "#00b4d8", borderColor: "#00b4d8" }}>
                Reset BLE PIN to Default
              </Button>
              <Button variant="outlined" startIcon={<PersonRemoveOutlined />} disabled={commandLoading}
                onClick={() => setConfirmDialog({ open: true, type: "config_clear_auth", action: "clear_auth" })}
                sx={{ textTransform: "none", justifyContent: "flex-start", color: "#f2b705", borderColor: "#f2b705" }}>
                Clear All Authorized Numbers
              </Button>
              <Button variant="outlined" startIcon={<RestartAltOutlined />} disabled={commandLoading}
                onClick={() => setConfirmDialog({ open: true, type: "config_restart", action: "restart_meter" })}
                sx={{ textTransform: "none", justifyContent: "flex-start", color: "#db4f4a", borderColor: "#db4f4a" }}>
                Restart Meter
              </Button>
              <Button variant="outlined" startIcon={<GppBadOutlined />} disabled={commandLoading}
                onClick={() => setConfirmDialog({ open: true, type: "config_clear_tamper", action: "clear_tamper" })}
                sx={{ textTransform: "none", justifyContent: "flex-start", color: "#f97316", borderColor: "#f97316" }}>
                Clear Tamper
              </Button>
            </Box>
          </Box>

          {/* ── Sleep Mode (sd) ── */}
          <Box
            gridColumn="span 6"
            gridRow="span 2"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>
              Sleep Mode
            </Typography>
            <Typography variant="body2" color={colors.grey[300]} mb={2}>
              Put meter into deep sleep or wake it up. Deep sleep stops all meter activity until a wake-up command is sent.
            </Typography>
            <Box display="flex" gap={2}>
              <Button variant="outlined" startIcon={<BedtimeOutlined />} disabled={commandLoading}
                onClick={() => setConfirmDialog({ open: true, type: "config_sleep", action: "sleep_on" })}
                sx={{ textTransform: "none", color: "#9c27b0", borderColor: "#9c27b0", flex: 1 }}>
                Enter Deep Sleep
              </Button>
              <Button variant="outlined" startIcon={<WbSunnyOutlined />} disabled={commandLoading}
                onClick={() => handleConfigAction("sleep_off")}
                sx={{ textTransform: "none", color: "#ff9800", borderColor: "#ff9800", flex: 1 }}>
                Wake Up
              </Button>
            </Box>
            {configStatus?.sleepMode && (
              <Typography variant="caption" color={colors.grey[400]} mt={1} display="block">
                Last: {configStatus.sleepMode.sleep_mode_enabled ? "Sleep" : "Awake"} {configStatus.sleepMode.processed ? "(processed)" : "(pending)"}
              </Typography>
            )}
          </Box>

          {/* ── Calibration ── */}
          <Box
            gridColumn="span 12"
            gridRow="span 2"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="h6" color={colors.grey[100]} fontWeight="bold">
                Meter Calibration
              </Typography>
              {calibrationLog.length > 0 && calibrationLog[0].completed_at && (
                <Chip
                  label={`Last calibrated: ${new Date(calibrationLog[0].completed_at).toLocaleString()}`}
                  size="small"
                  sx={{ bgcolor: "rgba(104,112,250,0.15)", color: "#868dfb", fontWeight: 600, fontSize: "0.72rem" }}
                />
              )}
            </Box>

            <Box display="flex" gap={2} mb={2}>
              <Button variant="outlined" startIcon={<BuildOutlined />} disabled={commandLoading}
                onClick={() => setConfirmDialog({ open: true, type: "config_calibrate_auto", action: "calibrate_auto" })}
                sx={{ textTransform: "none", color: "#6870fa", borderColor: "#6870fa", flex: 1 }}>
                Auto-Calibrate
              </Button>
              <Button variant="outlined" startIcon={<VerifiedOutlined />} disabled={commandLoading}
                onClick={() => handleConfigAction("calibrate_verify")}
                sx={{ textTransform: "none", color: "#f2b705", borderColor: "#f2b705", flex: 1 }}>
                Verify Calibration
              </Button>
              <Button variant="outlined" startIcon={<SpeedOutlined />} disabled={commandLoading}
                onClick={() => handleConfigAction("calibrate_exercise")}
                sx={{ textTransform: "none", color: "#4cceac", borderColor: "#4cceac", flex: 1 }}>
                Exercise Load Switch
              </Button>
            </Box>

            {calibrationLog.length > 0 ? (
              <TableContainer sx={{ maxHeight: 160, overflow: "auto" }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ bgcolor: colors.primary[500], color: colors.grey[100], fontSize: "0.75rem", py: 0.5 }}>Date</TableCell>
                      <TableCell sx={{ bgcolor: colors.primary[500], color: colors.grey[100], fontSize: "0.75rem", py: 0.5 }}>Action</TableCell>
                      <TableCell sx={{ bgcolor: colors.primary[500], color: colors.grey[100], fontSize: "0.75rem", py: 0.5 }}>Result</TableCell>
                      <TableCell sx={{ bgcolor: colors.primary[500], color: colors.grey[100], fontSize: "0.75rem", py: 0.5 }}>Deviation</TableCell>
                      <TableCell sx={{ bgcolor: colors.primary[500], color: colors.grey[100], fontSize: "0.75rem", py: 0.5 }}>Health</TableCell>
                      <TableCell sx={{ bgcolor: colors.primary[500], color: colors.grey[100], fontSize: "0.75rem", py: 0.5 }}>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {calibrationLog.slice(0, 10).map((log, idx) => (
                      <TableRow key={idx}>
                        <TableCell sx={{ color: colors.grey[300], fontSize: "0.72rem", py: 0.5, borderBottom: `1px solid ${colors.primary[500]}` }}>
                          {log.created_at ? new Date(log.created_at).toLocaleString() : "-"}
                        </TableCell>
                        <TableCell sx={{ color: colors.grey[100], fontSize: "0.72rem", py: 0.5, borderBottom: `1px solid ${colors.primary[500]}` }}>
                          {log.action}
                        </TableCell>
                        <TableCell sx={{ py: 0.5, borderBottom: `1px solid ${colors.primary[500]}` }}>
                          <Chip label={log.result || "-"} size="small" sx={{
                            fontSize: "0.68rem", height: 20,
                            bgcolor: log.result === "VERIFIED" ? "rgba(76,206,172,0.15)" : log.result === "ACCEPTABLE" ? "rgba(242,183,5,0.15)" : log.result === "NEEDS_ATTENTION" ? "rgba(219,79,74,0.15)" : "rgba(108,117,125,0.2)",
                            color: log.result === "VERIFIED" ? "#4cceac" : log.result === "ACCEPTABLE" ? "#f2b705" : log.result === "NEEDS_ATTENTION" ? "#db4f4a" : colors.grey[400],
                          }} />
                        </TableCell>
                        <TableCell sx={{ color: colors.grey[300], fontSize: "0.72rem", py: 0.5, borderBottom: `1px solid ${colors.primary[500]}` }}>
                          {log.deviation_pct != null ? `${Number(log.deviation_pct).toFixed(1)}%` : "-"}
                        </TableCell>
                        <TableCell sx={{ color: colors.grey[300], fontSize: "0.72rem", py: 0.5, borderBottom: `1px solid ${colors.primary[500]}` }}>
                          {log.health_score != null ? log.health_score : "-"}
                        </TableCell>
                        <TableCell sx={{ py: 0.5, borderBottom: `1px solid ${colors.primary[500]}` }}>
                          <Chip label={log.status} size="small" sx={{
                            fontSize: "0.68rem", height: 20,
                            bgcolor: log.status === "completed" ? "rgba(76,206,172,0.15)" : log.status === "pending" ? "rgba(242,183,5,0.15)" : "rgba(219,79,74,0.15)",
                            color: log.status === "completed" ? "#4cceac" : log.status === "pending" ? "#f2b705" : "#db4f4a",
                          }} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography color={colors.grey[400]} fontSize="0.85rem">
                No calibration history found
              </Typography>
            )}
          </Box>

          {/* ── Send STS Token (tk) ── */}
          <Box
            gridColumn="span 6"
            gridRow="span 1"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>
              Send Token
            </Typography>
            <Box display="flex" gap={1} alignItems="center">
              <TextField size="small" placeholder="Enter STS Token ID" value={configTokenId}
                onChange={(e) => setConfigTokenId(e.target.value)}
                sx={{ flex: 1, "& .MuiInputBase-root": { color: "#fff", backgroundColor: colors.primary[500] } }} />
              <Button variant="contained" size="small" disabled={commandLoading || !configTokenId}
                startIcon={<SendOutlined />}
                onClick={() => handleConfigAction("send_token", { tokenId: configTokenId })}
                sx={{ backgroundColor: colors.greenAccent[600], textTransform: "none" }}>
                Send
              </Button>
            </Box>
            {configStatus?.pendingToken && (
              <Typography variant="caption" color={colors.grey[400]} mt={0.5} display="block">
                Last: {configStatus.pendingToken.token_ID} {configStatus.pendingToken.processed ? "(processed)" : "(pending)"}
              </Typography>
            )}
          </Box>

          {/* ── Authorized Numbers (read-only) ── */}
          <Box
            gridColumn="span 6"
            gridRow="span 1"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>
              Authorized Numbers
            </Typography>
            {authorizedNumbers.length > 0 ? (
              <Box>
                {authorizedNumbers.map((num, idx) => (
                  <Box key={idx} display="flex" alignItems="center" gap={1} py={0.5}
                    borderBottom={idx < authorizedNumbers.length - 1 ? `1px solid ${colors.primary[500]}` : "none"}>
                    <PhoneAndroidOutlined sx={{ color: colors.greenAccent[500], fontSize: 18 }} />
                    <Typography color={colors.grey[100]} fontFamily="monospace" fontSize="0.9rem">
                      {num.phone_number}
                    </Typography>
                    <Typography color={colors.grey[300]} fontSize="0.75rem" ml="auto">
                      {num.synced_at ? new Date(num.synced_at).toLocaleDateString() : ""}
                    </Typography>
                  </Box>
                ))}
              </Box>
            ) : (
              <Typography color={colors.grey[300]} fontSize="0.85rem">
                No authorized numbers found
              </Typography>
            )}
          </Box>

          {/* ── SMS Response Config (as/ase/sm) ── */}
          <Box
            gridColumn="span 12"
            gridRow="span 1"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={1}>
              SMS Response Configuration
            </Typography>
            <Box display="flex" gap={2} alignItems="center">
              <TextField size="small" placeholder="SMS Response Number" value={configSmsNumber}
                onChange={(e) => setConfigSmsNumber(e.target.value)}
                sx={{ flex: 1, "& .MuiInputBase-root": { color: "#fff", backgroundColor: colors.primary[500] } }} />
              <FormControlLabel
                control={<Switch checked={configSmsEnabled} onChange={(e) => setConfigSmsEnabled(e.target.checked)} color="success" />}
                label={<Typography variant="body2" color={colors.grey[300]}>{configSmsEnabled ? "Enabled" : "Disabled"}</Typography>}
              />
              <Button variant="contained" size="small" disabled={commandLoading || !configSmsNumber}
                startIcon={<SmsOutlined />}
                onClick={() => handleConfigAction("set_sms", { number: configSmsNumber, enabled: configSmsEnabled })}
                sx={{ backgroundColor: "#7b1fa2", textTransform: "none" }}>
                Set SMS
              </Button>
            </Box>
            {configStatus?.smsResponse && (
              <Typography variant="caption" color={colors.grey[400]} mt={0.5} display="block">
                Current: {configStatus.smsResponse.sms_response_number || "none"} | {configStatus.smsResponse.sms_response_enabled ? "Enabled" : "Disabled"} {configStatus.smsResponse.processed ? "(processed)" : "(pending)"}
              </Typography>
            )}
          </Box>

        </Box>
        </Box>
      )}

      {/* ================================================================ */}
      {/* TAB 1: Energy Charts                                             */}
      {/* ================================================================ */}
      {tab === 1 && (
        <Box>
        <Box display="flex" justifyContent="flex-end" mb={0.5}>
          <DataBadge />
        </Box>
        <Box
          display="grid"
          gridTemplateColumns="repeat(12, 1fr)"
          gridAutoRows="140px"
          gap="5px"
        >
          <Box
            gridColumn="span 12"
            gridRow="span 3"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
          >
            <Typography
              variant="h6"
              color={colors.grey[100]}
              fontWeight="bold"
              mb={2}
            >
              24-Hour Energy Consumption
            </Typography>
            <ResponsiveContainer width="100%" height="80%">
              <AreaChart
                data={hourlyData}
                margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.06)"
                />
                <XAxis
                  dataKey="hour"
                  tick={{ fill: colors.grey[100], fontSize: 11 }}
                  axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: colors.grey[100], fontSize: 11 }}
                  axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                  tickLine={false}
                  unit=" kWh"
                />
                <RechartsTooltip
                  contentStyle={{
                    background: colors.primary[400],
                    border: `1px solid ${colors.greenAccent[700]}`,
                    borderRadius: 4,
                    color: colors.grey[100],
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="kWh"
                  stroke={colors.greenAccent[500]}
                  fill={colors.greenAccent[500]}
                  fillOpacity={0.2}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </Box>

          {/* Weekly Power Comparison Bar Chart */}
          <Box
            gridColumn="span 12"
            gridRow="span 3"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
            mt="5px"
          >
            <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
              <Typography variant="h6" color={colors.grey[100]} fontWeight="bold">
                Weekly Power Consumption — This Week vs Last Week
              </Typography>
              <DataBadge live />
            </Box>
            {weeklyPowerChart.length > 0 && weeklyPowerChart.some((d) => d.thisWeek > 0 || d.lastWeek > 0) ? (
              <ResponsiveContainer width="100%" height="80%">
                <BarChart
                  data={weeklyPowerChart}
                  margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: colors.grey[100], fontSize: 12 }}
                    axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: colors.grey[100], fontSize: 11 }}
                    axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                    tickLine={false}
                    unit=" W"
                  />
                  <RechartsTooltip
                    contentStyle={{
                      background: colors.primary[400],
                      border: `1px solid ${colors.greenAccent[700]}`,
                      borderRadius: 4,
                      color: colors.grey[100],
                    }}
                    formatter={(value) => [`${Number(value).toFixed(2)} W`]}
                  />
                  <Legend
                    wrapperStyle={{ color: colors.grey[100], fontSize: 12 }}
                  />
                  <Bar
                    dataKey="thisWeek"
                    name="This Week"
                    fill={colors.greenAccent[500]}
                    radius={[4, 4, 0, 0]}
                    barSize={20}
                  />
                  <Bar
                    dataKey="lastWeek"
                    name="Last Week"
                    fill={colors.blueAccent[400]}
                    radius={[4, 4, 0, 0]}
                    barSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Box display="flex" alignItems="center" justifyContent="center" height="80%">
                <Typography variant="body2" color={colors.grey[400]}>
                  No power data available for comparison
                </Typography>
              </Box>
            )}
          </Box>
        </Box>

        {/* ---- Power Charts Section ---- */}
        {(() => {
          const isDark = theme.palette.mode === "dark";
          const pv = powerData?.voltage ?? 0;
          const pc = powerData?.current ?? 0;
          const pap = powerData?.active_power ?? 0;
          const ppf = powerData?.power_factor ?? 0;
          const statCards = [
            { label: "Active Power", value: `${Number(pap).toFixed(1)}`, unit: "W", color: "#2563EB" },
            { label: "Voltage", value: `${Number(pv).toFixed(1)}`, unit: "V", color: "#F59E0B" },
            { label: "Current", value: `${Number(pc).toFixed(2)}`, unit: "A", color: "#EF4444" },
            { label: "Power Factor", value: `${Number(ppf).toFixed(3)}`, unit: "", color: "#10B981" },
          ];
          return (
            <Box mt="10px">
              <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={2}>
                Live Power
              </Typography>
              <Box display="grid" gridTemplateColumns="repeat(4, 1fr)" gap="8px" mb="10px">
                {statCards.map((s, i) => (
                  <Box key={i} backgroundColor={colors.primary[400]} borderRadius="4px" p="14px" textAlign="center">
                    <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: s.color, mx: "auto", mb: 0.5 }} />
                    <Typography variant="caption" color={colors.grey[300]}>{s.label}</Typography>
                    <Typography variant="h5" color={colors.grey[100]} fontWeight="bold">
                      {s.value} <span style={{ fontSize: 11, fontWeight: 400, color: colors.grey[300] }}>{s.unit}</span>
                    </Typography>
                  </Box>
                ))}
              </Box>

              {/* Hourly Active Power Chart */}
              <Box backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" mb="10px" height="340px">
                <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={2}>
                  Active Power — Last 24 Hours
                </Typography>
                {powerChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="80%">
                    <LineChart data={powerChartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="time" tick={{ fill: colors.grey[100], fontSize: 10 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} interval="preserveStartEnd" />
                      <YAxis tick={{ fill: colors.grey[100], fontSize: 11 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} unit=" W" />
                      <RechartsTooltip contentStyle={{ background: colors.primary[400], border: `1px solid ${colors.greenAccent[700]}`, borderRadius: 4, color: colors.grey[100] }} formatter={(v) => [`${Number(v).toFixed(1)} W`]} />
                      <Line type="monotone" dataKey="active_power" stroke="#2563EB" strokeWidth={2} dot={false} name="Active Power" />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <Box display="flex" alignItems="center" justifyContent="center" height="80%">
                    <Typography variant="body2" color={colors.grey[400]}>No power history data available</Typography>
                  </Box>
                )}
              </Box>

              {/* Voltage Chart with Normal Range Band */}
              <Box backgroundColor={colors.primary[400]} p="20px" borderRadius="4px" height="340px">
                <Typography variant="h6" color={colors.grey[100]} fontWeight="bold" mb={2}>
                  Voltage — Last 24 Hours
                </Typography>
                {powerChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="80%">
                    <LineChart data={powerChartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="time" tick={{ fill: colors.grey[100], fontSize: 10 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} interval="preserveStartEnd" />
                      <YAxis tick={{ fill: colors.grey[100], fontSize: 11 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} unit=" V" domain={["dataMin - 10", "dataMax + 10"]} />
                      <RechartsTooltip contentStyle={{ background: colors.primary[400], border: `1px solid ${colors.greenAccent[700]}`, borderRadius: 4, color: colors.grey[100] }} formatter={(v) => [`${Number(v).toFixed(1)} V`]} />
                      <ReferenceArea y1={220} y2={240} fill="#F59E0B" fillOpacity={0.08} label={{ value: "Normal (220-240V)", fill: colors.grey[300], fontSize: 10, position: "insideTopRight" }} />
                      <Line type="monotone" dataKey="voltage" stroke="#F59E0B" strokeWidth={2} dot={false} name="Voltage" />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <Box display="flex" alignItems="center" justifyContent="center" height="80%">
                    <Typography variant="body2" color={colors.grey[400]}>No voltage history data available</Typography>
                  </Box>
                )}
              </Box>

              {/* ---- Additional Telemetry Charts (2-column grid) ---- */}
              <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2, mt: 2 }}>
                {/* Current Chart */}
                <Box sx={{ bgcolor: colors.primary[400], borderRadius: "12px", p: 2 }}>
                  <Typography variant="subtitle2" color={colors.grey[100]} fontWeight="bold" mb={1}>Current — Last 24 Hours</Typography>
                  {powerChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={powerChartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="time" tick={{ fill: colors.grey[100], fontSize: 10 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} interval="preserveStartEnd" />
                        <YAxis tick={{ fill: colors.grey[100], fontSize: 11 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} unit=" A" />
                        <RechartsTooltip contentStyle={{ background: colors.primary[400], border: `1px solid ${colors.greenAccent[700]}`, borderRadius: 4, color: colors.grey[100] }} formatter={(v) => [`${Number(v).toFixed(2)} A`]} />
                        <Line type="monotone" dataKey="current" stroke="#06B6D4" strokeWidth={2} dot={false} name="Current" />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <Box display="flex" alignItems="center" justifyContent="center" height={220}><Typography variant="body2" color={colors.grey[400]}>No data</Typography></Box>
                  )}
                </Box>

                {/* Reactive Power Chart */}
                <Box sx={{ bgcolor: colors.primary[400], borderRadius: "12px", p: 2 }}>
                  <Typography variant="subtitle2" color={colors.grey[100]} fontWeight="bold" mb={1}>Reactive Power — Last 24 Hours</Typography>
                  {powerChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={powerChartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="time" tick={{ fill: colors.grey[100], fontSize: 10 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} interval="preserveStartEnd" />
                        <YAxis tick={{ fill: colors.grey[100], fontSize: 11 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} unit=" VAR" />
                        <RechartsTooltip contentStyle={{ background: colors.primary[400], border: `1px solid ${colors.greenAccent[700]}`, borderRadius: 4, color: colors.grey[100] }} formatter={(v) => [`${Number(v).toFixed(1)} VAR`]} />
                        <Line type="monotone" dataKey="reactive_power" stroke="#8B5CF6" strokeWidth={2} dot={false} name="Reactive Power" />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <Box display="flex" alignItems="center" justifyContent="center" height={220}><Typography variant="body2" color={colors.grey[400]}>No data</Typography></Box>
                  )}
                </Box>

                {/* Apparent Power Chart */}
                <Box sx={{ bgcolor: colors.primary[400], borderRadius: "12px", p: 2 }}>
                  <Typography variant="subtitle2" color={colors.grey[100]} fontWeight="bold" mb={1}>Apparent Power — Last 24 Hours</Typography>
                  {powerChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={powerChartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="time" tick={{ fill: colors.grey[100], fontSize: 10 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} interval="preserveStartEnd" />
                        <YAxis tick={{ fill: colors.grey[100], fontSize: 11 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} unit=" VA" />
                        <RechartsTooltip contentStyle={{ background: colors.primary[400], border: `1px solid ${colors.greenAccent[700]}`, borderRadius: 4, color: colors.grey[100] }} formatter={(v) => [`${Number(v).toFixed(1)} VA`]} />
                        <Line type="monotone" dataKey="apparent_power" stroke="#EC4899" strokeWidth={2} dot={false} name="Apparent Power" />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <Box display="flex" alignItems="center" justifyContent="center" height={220}><Typography variant="body2" color={colors.grey[400]}>No data</Typography></Box>
                  )}
                </Box>

                {/* Power Factor Chart */}
                <Box sx={{ bgcolor: colors.primary[400], borderRadius: "12px", p: 2 }}>
                  <Typography variant="subtitle2" color={colors.grey[100]} fontWeight="bold" mb={1}>Power Factor — Last 24 Hours</Typography>
                  {powerChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={powerChartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="time" tick={{ fill: colors.grey[100], fontSize: 10 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} interval="preserveStartEnd" />
                        <YAxis tick={{ fill: colors.grey[100], fontSize: 11 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} domain={[0, 1.1]} />
                        <RechartsTooltip contentStyle={{ background: colors.primary[400], border: `1px solid ${colors.greenAccent[700]}`, borderRadius: 4, color: colors.grey[100] }} formatter={(v) => [`${Number(v).toFixed(3)}`]} />
                        <ReferenceArea y1={0.85} y2={1.0} fill="#10B981" fillOpacity={0.08} label={{ value: "Normal (0.85-1.0)", fill: colors.grey[300], fontSize: 10, position: "insideTopRight" }} />
                        <Line type="monotone" dataKey="power_factor" stroke="#10B981" strokeWidth={2} dot={false} name="Power Factor" />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <Box display="flex" alignItems="center" justifyContent="center" height={220}><Typography variant="body2" color={colors.grey[400]}>No data</Typography></Box>
                  )}
                </Box>

                {/* Frequency Chart */}
                <Box sx={{ bgcolor: colors.primary[400], borderRadius: "12px", p: 2 }}>
                  <Typography variant="subtitle2" color={colors.grey[100]} fontWeight="bold" mb={1}>Frequency — Last 24 Hours</Typography>
                  {powerChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={powerChartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="time" tick={{ fill: colors.grey[100], fontSize: 10 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} interval="preserveStartEnd" />
                        <YAxis tick={{ fill: colors.grey[100], fontSize: 11 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} unit=" Hz" domain={["dataMin - 1", "dataMax + 1"]} />
                        <RechartsTooltip contentStyle={{ background: colors.primary[400], border: `1px solid ${colors.greenAccent[700]}`, borderRadius: 4, color: colors.grey[100] }} formatter={(v) => [`${Number(v).toFixed(2)} Hz`]} />
                        <ReferenceArea y1={49.5} y2={50.5} fill="#F97316" fillOpacity={0.08} label={{ value: "Normal (49.5-50.5 Hz)", fill: colors.grey[300], fontSize: 10, position: "insideTopRight" }} />
                        <Line type="monotone" dataKey="frequency" stroke="#F97316" strokeWidth={2} dot={false} name="Frequency" />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <Box display="flex" alignItems="center" justifyContent="center" height={220}><Typography variant="body2" color={colors.grey[400]}>No data</Typography></Box>
                  )}
                </Box>

                {/* Temperature Chart */}
                <Box sx={{ bgcolor: colors.primary[400], borderRadius: "12px", p: 2 }}>
                  <Typography variant="subtitle2" color={colors.grey[100]} fontWeight="bold" mb={1}>Temperature — Last 24 Hours</Typography>
                  {powerChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={powerChartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="time" tick={{ fill: colors.grey[100], fontSize: 10 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} interval="preserveStartEnd" />
                        <YAxis tick={{ fill: colors.grey[100], fontSize: 11 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} unit=" °C" />
                        <RechartsTooltip contentStyle={{ background: colors.primary[400], border: `1px solid ${colors.greenAccent[700]}`, borderRadius: 4, color: colors.grey[100] }} formatter={(v) => [`${Number(v).toFixed(1)} °C`]} />
                        <Line type="monotone" dataKey="temperature" stroke="#EF4444" strokeWidth={2} dot={false} name="Temperature" />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <Box display="flex" alignItems="center" justifyContent="center" height={220}><Typography variant="body2" color={colors.grey[400]}>No data</Typography></Box>
                  )}
                </Box>
              </Box>
            </Box>
          );
        })()}
        </Box>
      )}

      {/* ================================================================ */}
      {/* TAB 7: Token History                                              */}
      {/* ================================================================ */}
      {tab === 7 && (
        <Box>
        <Box display="flex" justifyContent="flex-end" mb={0.5}>
          <DataBadge />
        </Box>
        <Box display="grid" gridTemplateColumns="repeat(12, 1fr)" gap="5px">
          <Box gridColumn="span 12" backgroundColor={colors.primary[400]} borderRadius="4px" overflow="hidden" sx={{ display: "flex", flexDirection: "column", maxHeight: "600px" }}>
            <Box sx={{ px: 2.5, pt: 2, pb: 1 }}>
              <Typography variant="h6" color={colors.grey[100]} fontWeight="bold">Processed Tokens</Typography>
            </Box>
            <Divider sx={{ borderColor: "rgba(255,255,255,0.1)" }} />
            {tokenHistory.length > 0 ? (
              <>
                <Box sx={{ flex: 1, overflowY: "auto", px: 0.5 }}>
                  {tokenHistory.map((t, idx) => {
                    const amt = parseFloat(t.token_amount || 0);
                    const kwh = parseFloat(t.kwk || t.token_amount || 0);
                    const avatarColor = amt >= 150 ? colors.greenAccent[600] : amt >= 50 ? colors.blueAccent?.[500] || "#6870fa" : colors.redAccent?.[400] || "#db4f4a";
                    return (
                      <Box
                        key={t.id || idx}
                        sx={{
                          display: "flex", alignItems: "center", py: 1.5, px: 2,
                          borderBottom: idx < tokenHistory.length - 1 ? "1px solid rgba(255,255,255,0.06)" : "none",
                          "&:hover": { bgcolor: "rgba(0,180,216,0.05)" },
                        }}
                      >
                        <Box sx={{
                          width: 40, height: 40, borderRadius: "50%", bgcolor: colors.grey[800],
                          display: "flex", alignItems: "center", justifyContent: "center", mr: 2, flexShrink: 0,
                        }}>
                          <ConfirmationNumberOutlined sx={{ color: avatarColor, fontSize: 20 }} />
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography variant="subtitle2" color={colors.grey[100]} noWrap>
                            Token: {t.token_id}
                          </Typography>
                          <Typography variant="caption" color={colors.grey[400]}>
                            {t.date_time ? new Date(t.date_time).toLocaleString("en-ZA", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-"}
                          </Typography>
                        </Box>
                        <Box sx={{ textAlign: "right", flexShrink: 0, ml: 1 }}>
                          <Typography variant="subtitle2" color={colors.grey[100]} noWrap>
                            {kwh.toFixed(1)} kWh
                          </Typography>
                          <Typography variant="body2" color={colors.greenAccent[500]} fontWeight="bold">
                            N$ {amt.toFixed(2)}
                          </Typography>
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
                <Divider sx={{ borderColor: "rgba(255,255,255,0.1)" }} />
                <Box sx={{ display: "flex", justifyContent: "space-between", px: 2.5, py: 1.5 }}>
                  <Typography variant="subtitle2" color={colors.grey[100]}>
                    Total Amount: N$ {tokenHistory.reduce((s, t) => s + parseFloat(t.token_amount || 0), 0).toFixed(2)}
                  </Typography>
                  <Typography variant="subtitle2" color={colors.grey[100]}>
                    Total Power: {tokenHistory.reduce((s, t) => s + parseFloat(t.kwk || t.token_amount || 0), 0).toFixed(1)} kWh
                  </Typography>
                </Box>
              </>
            ) : (
              <Typography color={colors.grey[500]} sx={{ textAlign: "center", py: 4 }}>No token history found for this meter.</Typography>
            )}
          </Box>
        </Box>
        </Box>
      )}
      {false && (
        <Box>
        <Box display="flex" justifyContent="flex-end" mb={0.5}>
          <DataBadge />
        </Box>
        <Box
          display="grid"
          gridTemplateColumns="repeat(12, 1fr)"
          gridAutoRows="140px"
          gap="5px"
        >
          <Box
            gridColumn="span 12"
            gridRow="span 4"
            backgroundColor={colors.primary[400]}
            p="20px"
            borderRadius="4px"
            overflow="auto"
          >
            <Typography
              variant="h6"
              color={colors.grey[100]}
              fontWeight="bold"
              mb={2}
            >
              Transaction History
            </Typography>
            {meterTxns.length > 0 ? (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      {[
                        "Ref",
                        "Date/Time",
                        "Amount",
                        "kWh",
                        "Token",
                        "Status",
                        "Operator",
                      ].map((col) => (
                        <TableCell
                          key={col}
                          sx={{
                            color: colors.greenAccent[500],
                            fontWeight: 600,
                            fontSize: "0.75rem",
                            borderBottom:
                              "1px solid rgba(255,255,255,0.1)",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {col}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {meterTxns.map((t) => {
                      const sc =
                        t.status === "Completed"
                          ? {
                              bg: "rgba(76,206,172,0.15)",
                              text: colors.greenAccent[500],
                            }
                          : t.status === "Failed"
                          ? { bg: "rgba(219,79,74,0.15)", text: "#db4f4a" }
                          : {
                              bg: "rgba(242,183,5,0.15)",
                              text: "#f2b705",
                            };
                      return (
                        <TableRow
                          key={t.id}
                          sx={{
                            "&:hover": {
                              bgcolor: "rgba(0,180,216,0.05)",
                            },
                          }}
                        >
                          <TableCell
                            sx={{
                              color: colors.grey[100],
                              fontSize: "0.78rem",
                              fontFamily: "monospace",
                              borderBottom:
                                "1px solid rgba(255,255,255,0.05)",
                            }}
                          >
                            {t.refNo}
                          </TableCell>
                          <TableCell
                            sx={{
                              color: colors.grey[100],
                              fontSize: "0.78rem",
                              borderBottom:
                                "1px solid rgba(255,255,255,0.05)",
                            }}
                          >
                            {formatDateTime(t.dateTime)}
                          </TableCell>
                          <TableCell
                            sx={{
                              color: colors.grey[100],
                              fontWeight: 600,
                              fontSize: "0.78rem",
                              borderBottom:
                                "1px solid rgba(255,255,255,0.05)",
                            }}
                          >
                            {fmtCurrency(t.amount)}
                          </TableCell>
                          <TableCell
                            sx={{
                              color: colors.greenAccent[500],
                              fontSize: "0.78rem",
                              borderBottom:
                                "1px solid rgba(255,255,255,0.05)",
                            }}
                          >
                            {Number(t.kWh).toFixed(2)}
                          </TableCell>
                          <TableCell
                            sx={{
                              color: colors.grey[100],
                              fontFamily: "monospace",
                              fontSize: "0.72rem",
                              borderBottom:
                                "1px solid rgba(255,255,255,0.05)",
                            }}
                          >
                            {t.token}
                          </TableCell>
                          <TableCell
                            sx={{
                              borderBottom:
                                "1px solid rgba(255,255,255,0.05)",
                            }}
                          >
                            <Chip
                              label={t.status}
                              size="small"
                              sx={{
                                bgcolor: sc.bg,
                                color: sc.text,
                                fontWeight: 600,
                                fontSize: "0.68rem",
                                height: 22,
                              }}
                            />
                          </TableCell>
                          <TableCell
                            sx={{
                              color: colors.grey[100],
                              fontSize: "0.78rem",
                              borderBottom:
                                "1px solid rgba(255,255,255,0.05)",
                            }}
                          >
                            {t.operator}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography
                color={colors.grey[500]}
                sx={{ textAlign: "center", py: 4 }}
              >
                No transactions found for this meter.
              </Typography>
            )}
          </Box>
        </Box>
        </Box>
      )}

      {/* ================================================================ */}
      {/* TAB 10: Commission Report                                      */}
      {/* ================================================================ */}
      {tab === 10 && (() => {
        /* ── Color Tokens ── */
        const tk = {
          pass: "#4ADE80",
          passBg: "rgba(74, 222, 128, 0.12)",
          passBorder: "rgba(74, 222, 128, 0.30)",
          fail: "#F87171",
          failBg: "rgba(248, 113, 113, 0.12)",
          failBorder: "rgba(248, 113, 113, 0.30)",
          blue: "#60A5FA",
          blueBg: "rgba(96, 165, 250, 0.10)",
          purple: "#818CF8",
          purpleBg: "rgba(129, 140, 248, 0.10)",
          amber: "#FBBF24",
          amberBg: "rgba(251, 191, 36, 0.10)",
          pink: "#F472B6",
          pinkBg: "rgba(244, 114, 182, 0.10)",
          text: "#E2E8F0",
          textMuted: colors.grey[400],
          textDim: colors.grey[500],
          cardBg: colors.primary[500],
          innerBg: colors.primary[600],
          panelBg: colors.primary[400],
          border: colors.primary[600],
          rowHover: "rgba(255,255,255,0.03)",
          rowAlt: "rgba(255,255,255,0.015)",
          shadow: "0 2px 8px rgba(0,0,0,0.18), 0 1px 3px rgba(0,0,0,0.12)",
          shadowLg: "0 4px 16px rgba(0,0,0,0.25), 0 2px 6px rgba(0,0,0,0.15)",
        };
        const fs = { sm: "0.72rem", md: "0.8rem", sub: "0.9rem" };

        /* Helper: render a detail row */
        const DetailRow = ({ label, value, color: rowColor, bold }) => (
          <Box display="grid" gridTemplateColumns="1fr 1fr" alignItems="center" py={0.5} px={1}
            sx={{ borderBottom: `1px solid ${tk.border}`, "&:last-child": { borderBottom: "none" },
              "&:hover": { backgroundColor: tk.rowHover } }}>
            <Typography color={tk.textMuted} fontSize={fs.sm}>{label}</Typography>
            <Typography color={rowColor || tk.text} fontSize={fs.md} fontWeight={bold ? 700 : 500} textAlign="right">{value}</Typography>
          </Box>
        );

        /* Helper: pass/fail chip */
        const PassFailChip = ({ passed, label }) => (
          <Chip
            icon={passed ? <CheckCircleOutlined sx={{ fontSize: 14, color: `${tk.pass} !important` }} /> : <CancelOutlined sx={{ fontSize: 14, color: `${tk.fail} !important` }} />}
            label={label || (passed ? "PASS" : "FAIL")}
            size="small"
            sx={{ backgroundColor: passed ? tk.passBg : tk.failBg,
              color: passed ? tk.pass : tk.fail, fontWeight: 700, fontSize: fs.sm, minWidth: 72,
              border: `1px solid ${passed ? tk.passBorder : tk.failBorder}`,
              "& .MuiChip-icon": { marginLeft: "6px" } }} />
        );

        /* Helper: section card with left accent strip */
        const SectionCard = ({ title, icon, children, accentColor }) => (
          <Box sx={{ backgroundColor: tk.cardBg, borderRadius: "8px", border: `1px solid ${tk.border}`,
            borderLeft: `3px solid ${accentColor || tk.blue}`,
            boxShadow: tk.shadow, mb: 2, overflow: "hidden", transition: "box-shadow 0.2s ease",
            "&:hover": { boxShadow: tk.shadowLg } }}>
            <Box sx={{ px: 2, py: 1.2, borderBottom: `1px solid ${tk.border}`,
              display: "flex", alignItems: "center", gap: 1,
              background: `linear-gradient(90deg, ${accentColor || tk.blue}08 0%, transparent 100%)` }}>
              {icon}
              <Typography fontSize={fs.sub} fontWeight={700} color={colors.grey[100]} letterSpacing="0.5px">{title}</Typography>
            </Box>
            <Box px={2} py={1.5}>{children}</Box>
          </Box>
        );

        /* Helper: measurement row - proper grid layout */
        // Thresholds for meaningful comparison (below = no-load condition)
        const MIN_EXPECTED_CURRENT = 0.01; // 10mA
        const MIN_EXPECTED_POWER = 1.0;    // 1W

        const MeasRow = ({ label, unit, expected, measured, error, passed }) => {
          // Determine if this is a no-load condition (expected near zero)
          const isNoLoad = (label === "Current" && expected != null && Math.abs(Number(expected)) < MIN_EXPECTED_CURRENT)
            || (label === "Power" && expected != null && Math.abs(Number(expected)) < MIN_EXPECTED_POWER);
          const effectivePassed = isNoLoad ? true : passed;
          const showError = error != null && !isNoLoad;

          return (
          <Box sx={{ borderBottom: `1px solid ${tk.border}`, py: 0.8, px: 1,
            "&:last-of-type": { borderBottom: "none" },
            "&:hover": { backgroundColor: tk.rowHover } }}>
            <Box display="grid" gridTemplateColumns="1fr auto" alignItems="center" mb={0.4}>
              <Typography color={colors.grey[200]} fontSize={fs.md} fontWeight={600}>
                {label}
                {isNoLoad && <span style={{color: tk.textDim, fontWeight: 400, fontSize: fs.sm}}> (no load)</span>}
              </Typography>
              {isNoLoad
                ? <Chip label="NO LOAD" size="small" sx={{ backgroundColor: "rgba(148,163,184,0.12)", color: tk.textDim, fontWeight: 700, fontSize: fs.sm, border: `1px solid rgba(148,163,184,0.25)`, height: 22 }} />
                : <PassFailChip passed={effectivePassed} />}
            </Box>
            <Box display="grid" gridTemplateColumns="repeat(3, 1fr)" gap={1}>
              {expected != null && (
                <Box>
                  <Typography color={tk.textMuted} fontSize={fs.sm} lineHeight={1.2}>Expected</Typography>
                  <Typography color={isNoLoad ? tk.textDim : tk.text} fontSize={fs.md} fontWeight={500}>
                    {isNoLoad ? "—" : `${Number(expected).toFixed(label === "Current" ? 3 : 1)} ${unit}`}
                  </Typography>
                </Box>
              )}
              {measured != null && (
                <Box>
                  <Typography color={tk.textMuted} fontSize={fs.sm} lineHeight={1.2}>Measured</Typography>
                  <Typography color={isNoLoad ? tk.textDim : effectivePassed ? tk.pass : tk.fail} fontSize={fs.md} fontWeight={600}>{Number(measured).toFixed(label === "Current" ? 3 : 1)} {unit}</Typography>
                </Box>
              )}
              {showError ? (
                <Box>
                  <Typography color={tk.textMuted} fontSize={fs.sm} lineHeight={1.2}>Error</Typography>
                  <Typography color={Math.abs(Number(error)) <= 5 ? tk.pass : tk.fail} fontSize={fs.md} fontWeight={600}>{Number(error).toFixed(2)}%</Typography>
                </Box>
              ) : isNoLoad ? (
                <Box>
                  <Typography color={tk.textMuted} fontSize={fs.sm} lineHeight={1.2}>Status</Typography>
                  <Typography color={tk.textDim} fontSize={fs.md} fontWeight={500}>No load detected</Typography>
                </Box>
              ) : null}
            </Box>
          </Box>
        );
        };

        /* Shared table header cell style */
        const thSx = { color: tk.textMuted, fontSize: fs.sm, fontWeight: 700, py: 0.6, px: 1.2,
          borderBottom: `2px solid ${tk.border}`, textTransform: "uppercase", letterSpacing: "0.3px",
          whiteSpace: "nowrap" };
        /* Shared table body cell style */
        const tdSx = (si) => ({ fontSize: fs.sm, py: 0.5, px: 1.2,
          borderBottom: `1px solid ${tk.border}`,
          backgroundColor: si % 2 === 1 ? tk.rowAlt : "transparent" });

        return (
        <Box>
          {/* ── Page Header ── */}
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2.5}>
            <Box display="flex" alignItems="center" gap={1.2}>
              <Box sx={{ width: 36, height: 36, borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center",
                background: "linear-gradient(135deg, #ff9800 0%, #f57c00 100%)", boxShadow: "0 2px 8px rgba(255,152,0,0.3)" }}>
                <AssignmentOutlined sx={{ color: "#fff", fontSize: 20 }} />
              </Box>
              <Box>
                <Typography variant="h5" fontWeight="bold" color={colors.grey[100]} lineHeight={1.2}>
                  Diagnostic & Commission Reports
                </Typography>
                {commissionReports.length > 0 && (
                  <Typography color={tk.textMuted} fontSize={fs.sm}>
                    {commissionReports.length} report{commissionReports.length > 1 ? "s" : ""} available
                  </Typography>
                )}
              </Box>
            </Box>
            <Box display="flex" alignItems="center" gap={1}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, px: 1.2, py: 0.4, borderRadius: "12px",
                backgroundColor: "rgba(74, 222, 128, 0.12)", border: "1px solid rgba(74, 222, 128, 0.30)" }}>
                <Box sx={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#4ADE80",
                  animation: "pulse 2s ease-in-out infinite",
                  "@keyframes pulse": { "0%, 100%": { opacity: 1 }, "50%": { opacity: 0.4 } } }} />
                <Typography fontSize="0.7rem" fontWeight={700} color="#4ADE80" letterSpacing="0.5px">LIVE</Typography>
              </Box>
              <Typography color={tk.textDim} fontSize="0.68rem">Auto-refreshing every 5s</Typography>
            </Box>
          </Box>

          {/* ── RELAY CONTROL & COMMISSIONING SECTION ── */}
          {(() => {
            const handleCommRelay = async (action) => {
              setCommRelayLoading(true);
              try {
                if (action === "mains_on") await loadControlAPI.setMains(drn, 1, "Commissioning", "manual");
                else if (action === "mains_off") await loadControlAPI.setMains(drn, 0, "Commissioning", "manual");
                else if (action === "geyser_on") await loadControlAPI.setHeater(drn, 1, "Commissioning", "manual");
                else if (action === "geyser_off") await loadControlAPI.setHeater(drn, 0, "Commissioning", "manual");
                setSnackbar({ open: true, message: "Relay command sent", severity: "success" });
              } catch (e) {
                setSnackbar({ open: true, message: `Command failed: ${e.message}`, severity: "error" });
              } finally {
                setCommRelayLoading(false);
              }
            };

            const runGeyserDetection = async () => {
              setGeyserDetRunning(true);
              setGeyserDetLog([]);
              setGeyserDetResult(null);
              const logLine = (msg) => setGeyserDetLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
              const delay = (ms) => new Promise(r => setTimeout(r, ms));
              try {
                logLine("Step 1: Ensuring mains ON...");
                await loadControlAPI.setMains(drn, 1, "Commissioning", "geyser-detection");
                await delay(3000);
                logLine("Step 2: Setting geyser OFF for baseline measurement...");
                await loadControlAPI.setHeater(drn, 0, "Commissioning", "geyser-detection");
                await delay(4000);
                logLine("Step 3: Reading baseline current (geyser OFF)...");
                const base = await meterAPI.getPower(drn);
                const baseCurrent = base ? parseFloat(base.current ?? base.Current ?? base.I ?? 0) : 0;
                logLine(`Baseline current: ${baseCurrent.toFixed(3)} A`);
                logLine("Step 4: Turning geyser ON...");
                await loadControlAPI.setHeater(drn, 1, "Commissioning", "geyser-detection");
                await delay(6000);
                logLine("Step 5: Reading current with geyser ON...");
                const on = await meterAPI.getPower(drn);
                const onCurrent = on ? parseFloat(on.current ?? on.Current ?? on.I ?? 0) : 0;
                logLine(`Geyser-ON current: ${onCurrent.toFixed(3)} A`);
                const delta = onCurrent - baseCurrent;
                const threshold = geyserDetThreshold;
                const detected = delta >= threshold;
                const confidence = Math.min(100, Math.round((Math.abs(delta) / Math.max(threshold, 0.01)) * 60));
                logLine(`Delta: ${delta >= 0 ? "+" : ""}${delta.toFixed(3)} A — ${detected ? "Geyser DETECTED ✓" : delta >= 0.2 ? "Uncertain" : "Not detected ✗"}`);
                logLine("Step 6: Restoring geyser OFF...");
                await loadControlAPI.setHeater(drn, 0, "Commissioning", "geyser-detection");
                const result = { baseline_current: baseCurrent, geyser_on_current: onCurrent, delta, threshold, detected, confidence, timestamp: new Date().toISOString(), passed: detected };
                setGeyserDetResult(result);
                try {
                  await commissionReportAPI.saveGeyserDetection({ DRN: drn, ...result, test_source: "web" });
                  const hist = await commissionReportAPI.getGeyserDetections(drn);
                  if (Array.isArray(hist)) setGeyserDetHistory(hist);
                } catch (persistErr) { console.warn("Failed to persist geyser result:", persistErr.message); }
                logLine("Test complete.");
              } catch (e) {
                logLine(`ERROR: ${e.message}`);
              } finally {
                setGeyserDetRunning(false);
              }
            };

            const mainsOn = actualMainsOn;
            const geyserOn = actualHeaterOn;

            return (
              <Box mb={3}>
                {/* Section title */}
                <Box display="flex" alignItems="center" gap={1.5} mb={2}>
                  <Box sx={{ width: 4, height: 24, borderRadius: "2px", backgroundColor: tk.blue }} />
                  <Typography variant="h6" fontWeight={700} color={colors.grey[100]} letterSpacing="0.5px">
                    RELAY CONTROL &amp; COMMISSIONING
                  </Typography>
                </Box>

                <Grid container spacing={2} mb={2}>
                  {/* Mains Relay */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ backgroundColor: tk.panelBg, borderRadius: "10px", overflow: "hidden", boxShadow: tk.shadow, borderLeft: `3px solid ${mainsOn ? tk.pass : tk.fail}` }}>
                      <Box sx={{ px: 2, py: 1.2, borderBottom: `1px solid ${tk.border}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <Box display="flex" alignItems="center" gap={1}>
                          <PowerOutlined sx={{ fontSize: 18, color: tk.blue }} />
                          <Typography fontSize={fs.sub} fontWeight={700} color={colors.grey[100]}>MAINS RELAY</Typography>
                        </Box>
                        <Chip size="small" label={mainsOn ? "ON" : "OFF"} sx={{ fontWeight: 700, fontSize: fs.sm, backgroundColor: mainsOn ? tk.passBg : tk.failBg, color: mainsOn ? tk.pass : tk.fail, border: `1px solid ${mainsOn ? tk.passBorder : tk.failBorder}` }} />
                      </Box>
                      <Box px={2} py={1.5}>
                        {mainsState && <Typography color={tk.textDim} fontSize={fs.sm} mb={1.2}>Last update: {formatDateTime(mainsState.date_time)}</Typography>}
                        <Box display="flex" gap={1} flexWrap="wrap">
                          <Button size="small" variant="contained" disabled={commRelayLoading || mainsOn} onClick={() => handleCommRelay("mains_on")} sx={{ bgcolor: "#166534", "&:hover": { bgcolor: "#14532d" }, fontSize: fs.sm }}>Turn ON</Button>
                          <Button size="small" variant="contained" disabled={commRelayLoading || !mainsOn} onClick={() => handleCommRelay("mains_off")} sx={{ bgcolor: "#7f1d1d", "&:hover": { bgcolor: "#6b1919" }, fontSize: fs.sm }}>Turn OFF</Button>
                        </Box>
                      </Box>
                    </Box>
                  </Grid>

                  {/* Geyser Relay */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ backgroundColor: tk.panelBg, borderRadius: "10px", overflow: "hidden", boxShadow: tk.shadow, borderLeft: `3px solid ${geyserOn ? "#38bdf8" : tk.textDim}` }}>
                      <Box sx={{ px: 2, py: 1.2, borderBottom: `1px solid ${tk.border}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <Box display="flex" alignItems="center" gap={1}>
                          <WaterDropOutlined sx={{ fontSize: 18, color: "#38bdf8" }} />
                          <Typography fontSize={fs.sub} fontWeight={700} color={colors.grey[100]}>GEYSER RELAY</Typography>
                        </Box>
                        <Chip size="small" label={geyserOn ? "ON" : "OFF"} sx={{ fontWeight: 700, fontSize: fs.sm, backgroundColor: geyserOn ? "rgba(56,189,248,0.12)" : tk.failBg, color: geyserOn ? "#38bdf8" : tk.fail, border: `1px solid ${geyserOn ? "rgba(56,189,248,0.30)" : tk.failBorder}` }} />
                      </Box>
                      <Box px={2} py={1.5}>
                        {heaterState && <Typography color={tk.textDim} fontSize={fs.sm} mb={1.2}>Last update: {formatDateTime(heaterState.date_time)}</Typography>}
                        <Box display="flex" gap={1} flexWrap="wrap" mb={!mainsOn ? 0.5 : 0}>
                          <Button size="small" variant="contained" disabled={commRelayLoading || geyserOn || !mainsOn} onClick={() => handleCommRelay("geyser_on")} sx={{ bgcolor: "#0c4a6e", "&:hover": { bgcolor: "#0a3d5e" }, fontSize: fs.sm }}>Turn ON</Button>
                          <Button size="small" variant="contained" disabled={commRelayLoading || !geyserOn} onClick={() => handleCommRelay("geyser_off")} sx={{ bgcolor: "#7f1d1d", "&:hover": { bgcolor: "#6b1919" }, fontSize: fs.sm }}>Turn OFF</Button>
                        </Box>
                        {!mainsOn && <Typography color={tk.amber} fontSize={fs.sm} mt={0.8}>⚠ Mains must be ON before enabling geyser relay</Typography>}
                      </Box>
                    </Box>
                  </Grid>
                </Grid>

                {/* Geyser Detection Test */}
                <Box sx={{ backgroundColor: tk.panelBg, borderRadius: "10px", overflow: "hidden", boxShadow: tk.shadow, mb: 2, borderLeft: `3px solid ${tk.purple}` }}>
                  <Box sx={{ px: 2, py: 1.2, borderBottom: `1px solid ${tk.border}`, display: "flex", alignItems: "center", gap: 1 }}>
                    <TuneOutlined sx={{ fontSize: 18, color: tk.purple }} />
                    <Typography fontSize={fs.sub} fontWeight={700} color={colors.grey[100]}>AUTOMATIC GEYSER PRESENCE DETECTION</Typography>
                  </Box>
                  <Box px={2} py={1.5}>
                    <Typography color={tk.textMuted} fontSize={fs.sm} mb={1.5}>
                      Measures current delta when the geyser relay is toggled. Current increase ≥ threshold confirms a geyser load is present. Mains relay is enabled automatically.
                    </Typography>
                    <Box display="flex" alignItems="center" gap={2} mb={1.5} flexWrap="wrap">
                      <TextField label="Detection Threshold (A)" type="number" size="small"
                        value={geyserDetThreshold}
                        onChange={(e) => setGeyserDetThreshold(parseFloat(e.target.value) || 0.5)}
                        inputProps={{ min: 0.1, max: 10, step: 0.1 }}
                        sx={{ width: 200, "& .MuiInputBase-root": { fontSize: fs.sm } }}
                      />
                      <Button variant="contained" disabled={geyserDetRunning}
                        startIcon={geyserDetRunning ? <CircularProgress size={14} color="inherit" /> : <PowerOutlined />}
                        onClick={runGeyserDetection}
                        sx={{ bgcolor: "#6d28d9", "&:hover": { bgcolor: "#5b21b6" } }}>
                        {geyserDetRunning ? "Running Test..." : "Run Detection Test"}
                      </Button>
                    </Box>

                    {geyserDetRunning && <LinearProgress sx={{ mb: 1.5, borderRadius: "4px", bgcolor: "rgba(129,140,248,0.2)", "& .MuiLinearProgress-bar": { bgcolor: tk.purple } }} />}

                    {geyserDetLog.length > 0 && (
                      <Box sx={{ bgcolor: "#0d1117", borderRadius: "6px", p: 1.2, fontFamily: "monospace", fontSize: fs.sm, color: "#58a6ff", maxHeight: "140px", overflowY: "auto", mb: geyserDetResult ? 2 : 0 }}>
                        {geyserDetLog.map((line, i) => <Box key={i}>{line}</Box>)}
                      </Box>
                    )}

                    {geyserDetResult && (
                      <>
                        <Divider sx={{ mb: 1.5, borderColor: tk.border }} />
                        <Typography fontSize={fs.sm} fontWeight={700} color={tk.textMuted} mb={1} letterSpacing="0.5px">LATEST DETECTION RESULTS</Typography>
                        <Grid container spacing={1.5} mb={1.5}>
                          {[
                            { label: "Baseline Current", val: `${geyserDetResult.baseline_current.toFixed(3)} A`, color: tk.text },
                            { label: "Current After Activation", val: `${geyserDetResult.geyser_on_current.toFixed(3)} A`, color: tk.blue },
                            { label: "Current Difference", val: `${geyserDetResult.delta >= 0 ? "+" : ""}${geyserDetResult.delta.toFixed(3)} A`, color: geyserDetResult.detected ? tk.pass : tk.fail },
                            { label: "Detection Threshold", val: `${geyserDetResult.threshold.toFixed(2)} A`, color: tk.textMuted },
                          ].map(m => (
                            <Grid item xs={6} sm={3} key={m.label}>
                              <Box sx={{ backgroundColor: tk.innerBg, borderRadius: "8px", p: 1.2, textAlign: "center" }}>
                                <Typography fontSize="9px" color={tk.textMuted} mb={0.4} textTransform="uppercase" letterSpacing="0.5px">{m.label}</Typography>
                                <Typography fontSize="1.05rem" fontWeight={700} fontFamily="monospace" color={m.color}>{m.val}</Typography>
                              </Box>
                            </Grid>
                          ))}
                        </Grid>
                        <Box sx={{ backgroundColor: tk.innerBg, borderRadius: "8px", p: 1.5, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
                          <Box display="flex" alignItems="center" gap={2}>
                            <Box sx={{ width: 36, height: 36, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: geyserDetResult.detected ? tk.passBg : tk.failBg, border: `2px solid ${geyserDetResult.detected ? tk.passBorder : tk.failBorder}` }}>
                              {geyserDetResult.detected ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 20 }} /> : <CancelOutlined sx={{ color: tk.fail, fontSize: 20 }} />}
                            </Box>
                            <Box>
                              <Typography fontSize={fs.sm} color={tk.textMuted}>Geyser Present</Typography>
                              <Typography fontSize="1.05rem" fontWeight={700} color={geyserDetResult.detected ? tk.pass : tk.fail}>{geyserDetResult.detected ? "YES" : "NO"}</Typography>
                            </Box>
                            <Box>
                              <Typography fontSize={fs.sm} color={tk.textMuted}>Confidence</Typography>
                              <Typography fontSize="1.05rem" fontWeight={700} color={tk.text}>{geyserDetResult.confidence}%</Typography>
                            </Box>
                          </Box>
                          <Box textAlign="right">
                            <Typography fontSize={fs.sm} color={tk.textMuted} mb={0.5}>{formatDateTime(geyserDetResult.timestamp)}</Typography>
                            <PassFailChip passed={geyserDetResult.passed} />
                          </Box>
                        </Box>
                      </>
                    )}
                  </Box>
                </Box>

                {/* Detection History */}
                {geyserDetHistory.length > 0 && (
                  <Box sx={{ backgroundColor: tk.panelBg, borderRadius: "10px", overflow: "hidden", boxShadow: tk.shadow, mb: 3, borderLeft: `3px solid ${tk.amber}` }}>
                    <Box sx={{ px: 2, py: 1.2, borderBottom: `1px solid ${tk.border}`, display: "flex", alignItems: "center", gap: 1 }}>
                      <HistoryOutlined sx={{ fontSize: 18, color: tk.amber }} />
                      <Typography fontSize={fs.sub} fontWeight={700} color={colors.grey[100]}>DETECTION HISTORY ({geyserDetHistory.length})</Typography>
                    </Box>
                    <Box sx={{ overflowX: "auto" }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            {["Timestamp", "Baseline (A)", "Geyser-ON (A)", "Delta (A)", "Threshold", "Detected", "Source", "Result"].map(h => (
                              <TableCell key={h} sx={thSx}>{h}</TableCell>
                            ))}
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {geyserDetHistory.map((r, i) => {
                            const rd = r.report_data || {};
                            return (
                              <TableRow key={r.id || i} sx={{ "&:hover": { backgroundColor: tk.rowHover } }}>
                                <TableCell sx={tdSx(i)}>{formatDateTime(r.date_time)}</TableCell>
                                <TableCell sx={tdSx(i)}>{r.load_off_current != null ? Number(r.load_off_current).toFixed(3) : "—"}</TableCell>
                                <TableCell sx={tdSx(i)}>{r.load_on_current != null ? Number(r.load_on_current).toFixed(3) : "—"}</TableCell>
                                <TableCell sx={{ ...tdSx(i), color: rd.delta >= (rd.threshold || 0.5) ? tk.pass : tk.fail, fontWeight: 700 }}>
                                  {rd.delta != null ? `${rd.delta >= 0 ? "+" : ""}${Number(rd.delta).toFixed(3)}` : "—"}
                                </TableCell>
                                <TableCell sx={tdSx(i)}>{rd.threshold != null ? `${Number(rd.threshold).toFixed(2)} A` : "—"}</TableCell>
                                <TableCell sx={{ ...tdSx(i), color: rd.detected ? tk.pass : tk.fail, fontWeight: 700 }}>
                                  {rd.detected != null ? (rd.detected ? "YES" : "NO") : "—"}
                                </TableCell>
                                <TableCell sx={tdSx(i)}>{rd.test_source || "—"}</TableCell>
                                <TableCell sx={tdSx(i)}><PassFailChip passed={r.overall_passed} /></TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </Box>
                  </Box>
                )}

                <Divider sx={{ mb: 3, borderColor: tk.border }} />
              </Box>
            );
          })()}

          {commissionReports.length > 0 ? (
            commissionReports.map((report, idx) => (
              <Box key={report.id || idx} mb={3} sx={{ backgroundColor: tk.panelBg, borderRadius: "10px", overflow: "hidden", boxShadow: tk.shadowLg }}>
                {/* ── Report Header Banner ── */}
                <Box sx={{ background: report.overall_passed
                    ? `linear-gradient(135deg, ${tk.passBg} 0%, transparent 100%)`
                    : `linear-gradient(135deg, ${tk.failBg} 0%, transparent 100%)`,
                  borderBottom: `2px solid ${report.overall_passed ? tk.pass : tk.fail}`,
                  px: 2.5, py: 1.8 }}>
                  <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                    <Box display="flex" alignItems="center" gap={1.5}>
                      <Box sx={{ width: 42, height: 42, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                        backgroundColor: report.overall_passed ? tk.passBg : tk.failBg,
                        border: `2px solid ${report.overall_passed ? tk.passBorder : tk.failBorder}` }}>
                        {report.overall_passed
                          ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 24 }} />
                          : <CancelOutlined sx={{ color: tk.fail, fontSize: 24 }} />}
                      </Box>
                      <Box>
                        <Typography variant="h6" fontWeight={700} color={colors.grey[100]} sx={{ textTransform: "uppercase", letterSpacing: 1 }}>
                          {report.report_type?.replace(/_/g, " ")} Test Report
                        </Typography>
                        <Typography color={colors.grey[300]} fontSize={fs.md}>
                          {report.date_time ? formatDateTime(report.date_time) : "---"}
                          {report.tester_app_version ? ` | App v${report.tester_app_version}` : ""}
                        </Typography>
                      </Box>
                    </Box>
                    {(() => {
                      const inProgress = report.report_type === "full_system" &&
                        (report.measurement_test_passed == null || report.load_test_passed == null || report.api_test_passed == null);
                      const chipLabel = inProgress ? "COMMISSION IN PROGRESS" : report.overall_passed ? "ALL TESTS PASSED" : "TESTS FAILED";
                      const chipColor = inProgress ? tk.amber : report.overall_passed ? tk.pass : tk.fail;
                      const chipBg = inProgress ? "rgba(251,191,36,0.12)" : report.overall_passed ? tk.passBg : tk.failBg;
                      return (
                        <Chip label={chipLabel} size="medium"
                          icon={inProgress
                            ? <Box sx={{ width: 16, height: 16, border: `2px solid ${tk.amber}`, borderTop: "2px solid transparent",
                                borderRadius: "50%", animation: "spin 1s linear infinite",
                                "@keyframes spin": { "0%": { transform: "rotate(0deg)" }, "100%": { transform: "rotate(360deg)" } } }} />
                            : report.overall_passed
                              ? <CheckCircleOutlined sx={{ fontSize: 18, color: `${tk.pass} !important` }} />
                              : <CancelOutlined sx={{ fontSize: 18, color: `${tk.fail} !important` }} />}
                          sx={{ backgroundColor: chipBg, color: chipColor, fontWeight: 700, fontSize: fs.md,
                            border: `1px solid ${chipColor}`, px: 1,
                            "& .MuiChip-icon": { marginLeft: "8px" } }} />
                      );
                    })()}
                  </Box>
                </Box>

                <Box p={2.5}>
                  {/* ── Full System Summary (for full_system type) ── */}
                  {report.report_type === "full_system" && (
                    <Box mb={2.5}>
                      <Grid container spacing={1.5}>
                        {[
                          { label: "Measurement Test", passed: report.measurement_test_passed, icon: <BoltOutlined sx={{ fontSize: 22 }} />, color: tk.blue },
                          { label: "Load Test", passed: report.load_test_passed, icon: <PowerOutlined sx={{ fontSize: 22 }} />, color: tk.amber },
                          { label: "Energy Test", passed: report.energy_test_passed, icon: <BoltOutlined sx={{ fontSize: 22 }} />, color: tk.blue },
                          { label: "API Connectivity Test", passed: report.api_test_passed, icon: <TuneOutlined sx={{ fontSize: 22 }} />, color: tk.purple },
                        ].map((t) => {
                          const pending = t.passed == null;
                          const bg = pending
                            ? `linear-gradient(135deg, rgba(251,191,36,0.10) 0%, rgba(251,191,36,0.03) 100%)`
                            : t.passed
                              ? `linear-gradient(135deg, ${tk.passBg} 0%, rgba(74,222,128,0.04) 100%)`
                              : `linear-gradient(135deg, ${tk.failBg} 0%, rgba(248,113,113,0.04) 100%)`;
                          const borderColor = pending ? "rgba(251,191,36,0.35)" : t.passed ? tk.passBorder : tk.failBorder;
                          const statusColor = pending ? tk.amber : t.passed ? tk.pass : tk.fail;
                          return (
                          <Grid item xs={3} key={t.label}>
                            <Box sx={{ background: bg, border: `1px solid ${borderColor}`,
                              borderRadius: "8px", p: 1.4, textAlign: "center", boxShadow: tk.shadow,
                              transition: "all 0.3s ease", "&:hover": { transform: "translateY(-1px)" } }}>
                              <Box sx={{ color: statusColor, mb: 0.5 }}>
                                {pending
                                  ? <Box sx={{ width: 30, height: 30, margin: "0 auto", border: `3px solid ${tk.amber}`,
                                      borderTop: "3px solid transparent", borderRadius: "50%",
                                      animation: "spin 1s linear infinite",
                                      "@keyframes spin": { "0%": { transform: "rotate(0deg)" }, "100%": { transform: "rotate(360deg)" } } }} />
                                  : t.passed
                                    ? <CheckCircleOutlined sx={{ fontSize: 30 }} />
                                    : <CancelOutlined sx={{ fontSize: 30 }} />}
                              </Box>
                              <Typography color={colors.grey[100]} fontSize={fs.md} fontWeight={600}>{t.label}</Typography>
                              <Typography color={statusColor} fontSize={fs.sm} fontWeight={700} mt={0.3}>
                                {pending ? "PENDING..." : t.passed ? "PASSED" : "FAILED"}
                              </Typography>
                            </Box>
                          </Grid>
                          );
                        })}
                      </Grid>
                    </Box>
                  )}

                  <Grid container spacing={2}>
                    {/* ── Measurement Test Section ── */}
                    {(report.report_type === "measurement" || report.report_type === "auto_calibration" || report.report_type === "full_system") && report.voltage_measured != null && (
                      <Grid item xs={12} md={6}>
                        <SectionCard title="MEASUREMENT TEST RESULTS" accentColor={tk.blue}
                          icon={<BoltOutlined sx={{ color: tk.blue, fontSize: 20 }} />}>
                          <MeasRow label="Voltage" unit="V" expected={report.voltage_expected} measured={report.voltage_measured} error={report.voltage_error} passed={report.voltage_passed} />
                          <MeasRow label="Current" unit="A" expected={report.current_expected} measured={report.current_measured} error={report.current_error} passed={report.current_passed} />
                          {report.power_measured != null && (
                            <MeasRow label="Power" unit="W" expected={report.power_expected} measured={report.power_measured} error={report.power_error} passed={report.power_passed} />
                          )}
                          {/* Pass/Fail Criteria */}
                          <Box mt={1.5} sx={{ backgroundColor: tk.innerBg, borderRadius: "6px", p: 1.4, border: `1px solid ${tk.border}` }}>
                            <Typography color={colors.grey[300]} fontSize={fs.sm} fontWeight={700} mb={0.5} letterSpacing="0.3px">PASS/FAIL CRITERIA</Typography>
                            {(() => {
                              const currentNoLoad = report.current_expected != null && Math.abs(Number(report.current_expected)) < MIN_EXPECTED_CURRENT;
                              const powerNoLoad = report.power_expected != null && Math.abs(Number(report.power_expected)) < MIN_EXPECTED_POWER;
                              return [
                                { l: "Voltage Accuracy", v: report.voltage_error, p: report.voltage_passed, criteria: true, noLoad: false },
                                { l: "Current Accuracy", v: report.current_error, p: report.current_passed, criteria: true, noLoad: currentNoLoad },
                                ...(report.power_measured != null ? [{ l: "Power Accuracy", v: report.power_error, p: report.power_passed, criteria: false, noLoad: powerNoLoad }] : []),
                              ].map(c => (
                                <Box key={c.l} display="grid" gridTemplateColumns="1fr auto" alignItems="center" py={0.3}
                                  sx={{ "&:hover": { backgroundColor: tk.rowHover }, px: 0.5, borderRadius: "4px" }}>
                                  <Typography color={tk.textMuted} fontSize={fs.sm}>
                                    {c.l}: {c.noLoad ? "N/A (no load)" : c.v != null ? `${Math.abs(Number(c.v)).toFixed(2)}% \u2264 5.0%` : "N/A"}
                                    {!c.criteria && !c.noLoad && <span style={{color: tk.textDim, fontStyle: "italic"}}> (recorded only)</span>}
                                  </Typography>
                                  <Box display="flex" alignItems="center" gap={0.5}>
                                    {c.noLoad ? (
                                      <Typography color={tk.textDim} fontSize={fs.sm} fontWeight={600}>NO LOAD</Typography>
                                    ) : c.criteria ? (
                                      <>
                                        {c.p ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 14 }} /> : <CancelOutlined sx={{ color: tk.fail, fontSize: 14 }} />}
                                        <Typography color={c.p ? tk.pass : tk.fail} fontSize={fs.sm} fontWeight={700}>{c.p ? "PASS" : "FAIL"}</Typography>
                                      </>
                                    ) : (
                                      <Typography color={tk.textDim} fontSize={fs.sm} fontWeight={600}>RECORDED</Typography>
                                    )}
                                  </Box>
                                </Box>
                              ));
                            })()}
                          </Box>
                          {/* Test metadata */}
                          {(report.attempts != null || report.sample_count != null) && (
                            <Box mt={1.2} display="flex" gap={2.5} px={0.5}>
                              {report.attempts != null && <Typography color={tk.textMuted} fontSize={fs.sm}>Attempts: <span style={{color: tk.text, fontWeight: 600}}>{report.attempts} / 5</span></Typography>}
                              {report.sample_count != null && <Typography color={tk.textMuted} fontSize={fs.sm}>Samples: <span style={{color: tk.text, fontWeight: 600}}>{report.sample_count}</span></Typography>}
                            </Box>
                          )}
                        </SectionCard>
                      </Grid>
                    )}

                    {/* ── Load Test Section ── */}
                    {(report.report_type === "load" || report.report_type === "auto_calibration" || report.report_type === "full_system") && report.load_off_current != null && (
                      <Grid item xs={12} md={6}>
                        <SectionCard title="LOAD TEST RESULTS" accentColor={tk.amber}
                          icon={<PowerOutlined sx={{ color: tk.amber, fontSize: 20 }} />}>
                          {/* Load OFF */}
                          <Box sx={{ borderBottom: `1px solid ${tk.border}`, py: 1, px: 1,
                            "&:hover": { backgroundColor: tk.rowHover } }}>
                            <Box display="grid" gridTemplateColumns="1fr auto" alignItems="center">
                              <Box display="flex" alignItems="center" gap={1}>
                                <Box sx={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: report.load_off_passed ? tk.pass : tk.fail,
                                  boxShadow: `0 0 6px ${report.load_off_passed ? tk.pass : tk.fail}40` }} />
                                <Typography color={colors.grey[200]} fontSize={fs.md} fontWeight={600}>Load OFF State</Typography>
                              </Box>
                              <PassFailChip passed={report.load_off_passed} />
                            </Box>
                            <Box ml={2.3} mt={0.4}>
                              <Typography color={tk.textMuted} fontSize={fs.sm}>
                                Current: <span style={{color: report.load_off_passed ? tk.pass : tk.fail, fontWeight: 600}}>{Number(report.load_off_current).toFixed(3)} A</span>
                                <span style={{color: tk.textDim}}> (threshold: &lt; {report.calibrated_load_off_threshold ? Number(report.calibrated_load_off_threshold).toFixed(3) : "0.200"}A{report.calibrated_load_off_threshold ? " calibrated" : ""})</span>
                              </Typography>
                              {report.baseline_current != null && (
                                <Typography color={tk.textDim} fontSize={fs.sm} mt={0.2}>
                                  Baseline no-load: {Number(report.baseline_current).toFixed(3)} A
                                </Typography>
                              )}
                            </Box>
                          </Box>
                          {/* Load ON */}
                          <Box sx={{ py: 1, px: 1, "&:hover": { backgroundColor: tk.rowHover } }}>
                            <Box display="grid" gridTemplateColumns="1fr auto" alignItems="center">
                              <Box display="flex" alignItems="center" gap={1}>
                                <Box sx={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: report.load_on_passed ? tk.pass : tk.fail,
                                  boxShadow: `0 0 6px ${report.load_on_passed ? tk.pass : tk.fail}40` }} />
                                <Typography color={colors.grey[200]} fontSize={fs.md} fontWeight={600}>Load ON State</Typography>
                              </Box>
                              <PassFailChip passed={report.load_on_passed} />
                            </Box>
                            <Box ml={2.3} mt={0.4}>
                              <Typography color={tk.textMuted} fontSize={fs.sm}>
                                Current: <span style={{color: report.load_on_passed ? tk.pass : tk.fail, fontWeight: 600}}>{Number(report.load_on_current).toFixed(3)} A</span>
                                <span style={{color: tk.textDim}}> (threshold: &gt; 0.5A)</span>
                              </Typography>
                            </Box>
                          </Box>
                          {/* System Verification */}
                          <Box mt={1.2} sx={{ backgroundColor: tk.innerBg, borderRadius: "6px", p: 1.4, border: `1px solid ${tk.border}` }}>
                            <Typography color={colors.grey[300]} fontSize={fs.sm} fontWeight={700} mb={0.5} letterSpacing="0.3px">SYSTEM VERIFICATION</Typography>
                            {[
                              { l: "Relay Control", ok: report.load_off_passed && report.load_on_passed },
                              { l: "Load Isolation", ok: report.load_off_passed },
                              { l: "Current Measurement", ok: true },
                              { l: "Safety Function", ok: report.load_off_passed },
                            ].map(s => (
                              <Box key={s.l} display="grid" gridTemplateColumns="1fr auto" alignItems="center" py={0.3}
                                sx={{ "&:hover": { backgroundColor: tk.rowHover }, px: 0.5, borderRadius: "4px" }}>
                                <Box display="flex" alignItems="center" gap={0.6}>
                                  {s.ok ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 13 }} /> : <CancelOutlined sx={{ color: tk.fail, fontSize: 13 }} />}
                                  <Typography color={tk.textMuted} fontSize={fs.sm}>{s.l}</Typography>
                                </Box>
                                <Typography color={s.ok ? tk.pass : tk.fail} fontSize={fs.sm} fontWeight={600}>{s.ok ? "WORKING" : "ISSUE"}</Typography>
                              </Box>
                            ))}
                          </Box>
                          {(report.attempts != null || report.sample_count != null) && (
                            <Box mt={1.2} display="flex" gap={2.5} px={0.5}>
                              {report.attempts != null && <Typography color={tk.textMuted} fontSize={fs.sm}>Attempts: <span style={{color: tk.text, fontWeight: 600}}>{report.attempts} / 5</span></Typography>}
                              {report.sample_count != null && <Typography color={tk.textMuted} fontSize={fs.sm}>Samples: <span style={{color: tk.text, fontWeight: 600}}>{report.sample_count}</span></Typography>}
                            </Box>
                          )}
                        </SectionCard>
                      </Grid>
                    )}

                    {/* ── API Test Section ── */}
                    {(report.report_type === "api" || report.report_type === "full_system") && report.api_tests_total != null && (
                      <Grid item xs={12} md={6}>
                        <SectionCard title="API TEST RESULTS" accentColor={tk.purple}
                          icon={<TuneOutlined sx={{ color: tk.purple, fontSize: 20 }} />}>
                          <Box display="flex" justifyContent="space-between" alignItems="center" mb={1.2} px={0.5}>
                            <Typography color={colors.grey[200]} fontSize={fs.sub} fontWeight={600}>
                              Endpoints Tested
                            </Typography>
                            <Chip label={`${report.api_tests_passed} / ${report.api_tests_total} Passed`} size="small"
                              sx={{ backgroundColor: report.api_tests_passed === report.api_tests_total ? tk.passBg : tk.failBg,
                                color: report.api_tests_passed === report.api_tests_total ? tk.pass : tk.fail, fontWeight: 700, fontSize: fs.sm,
                                border: `1px solid ${report.api_tests_passed === report.api_tests_total ? tk.passBorder : tk.failBorder}` }} />
                          </Box>
                          {/* Progress bar */}
                          <Box sx={{ position: "relative", height: 6, backgroundColor: tk.innerBg, borderRadius: 3, overflow: "hidden", mx: 0.5 }}>
                            <Box sx={{ position: "absolute", left: 0, top: 0, height: "100%", borderRadius: 3,
                              width: `${report.api_tests_total > 0 ? (report.api_tests_passed / report.api_tests_total) * 100 : 0}%`,
                              background: report.api_tests_passed === report.api_tests_total
                                ? `linear-gradient(90deg, ${tk.pass}CC, ${tk.pass})`
                                : `linear-gradient(90deg, ${tk.amber}CC, ${tk.amber})`,
                              transition: "width 0.5s ease" }} />
                          </Box>
                          <Box mt={1.5} sx={{ backgroundColor: tk.innerBg, borderRadius: "6px", p: 1.4, border: `1px solid ${tk.border}` }}>
                            <Typography color={colors.grey[300]} fontSize={fs.sm} fontWeight={700} mb={0.3} letterSpacing="0.3px">STATUS</Typography>
                            <Box display="flex" alignItems="center" gap={0.6}>
                              {report.api_tests_passed === report.api_tests_total
                                ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 16 }} />
                                : <CancelOutlined sx={{ color: tk.fail, fontSize: 16 }} />}
                              <Typography color={report.api_tests_passed === report.api_tests_total ? tk.pass : tk.fail} fontSize={fs.md} fontWeight={600}>
                                {report.api_tests_passed === report.api_tests_total
                                  ? "All API endpoints responding correctly"
                                  : `${report.api_tests_total - report.api_tests_passed} endpoint(s) failed - review meter connectivity`}
                              </Typography>
                            </Box>
                          </Box>
                        </SectionCard>
                      </Grid>
                    )}

                    {/* ── Energy Accounting Test Results ── */}
                    {report.energy_test_avg_power != null && (
                      <Grid item xs={12} md={6}>
                        <SectionCard title="ENERGY ACCOUNTING TEST" accentColor={tk.blue}
                          icon={<BoltOutlined sx={{ fontSize: 20, color: tk.blue }} />}>
                          <Box display="flex" justifyContent="space-between" alignItems="center" mb={1.5}>
                            <Typography color={colors.grey[300]} fontSize={fs.sm}>Test Duration</Typography>
                            <Typography color={colors.grey[100]} fontSize={fs.md} fontWeight={600}>
                              {report.energy_test_duration || 60}s ({report.energy_test_samples || 0} samples)
                            </Typography>
                          </Box>
                          <Grid container spacing={1}>
                            {[
                              { label: "Avg Voltage", value: `${Number(report.energy_test_avg_voltage || 0).toFixed(1)} V` },
                              { label: "Avg Current", value: `${Number(report.energy_test_avg_current || 0).toFixed(3)} A` },
                              { label: "Avg Power", value: `${Number(report.energy_test_avg_power || 0).toFixed(1)} W` },
                              { label: "Expected", value: `${Number(report.energy_test_expected_wh || 0).toFixed(3)} Wh` },
                              { label: "Actual", value: `${Number(report.energy_test_actual_wh || 0).toFixed(3)} Wh` },
                              { label: "Deviation", value: `${Number(report.energy_test_deviation_pct || 0).toFixed(1)}%` },
                            ].map((item) => (
                              <Grid item xs={4} key={item.label}>
                                <Box sx={{ backgroundColor: tk.innerBg, borderRadius: "6px", p: 1, textAlign: "center",
                                  border: `1px solid ${tk.border}` }}>
                                  <Typography color={colors.grey[400]} fontSize={fs.xs}>{item.label}</Typography>
                                  <Typography color={colors.grey[100]} fontSize={fs.md} fontWeight={600}>{item.value}</Typography>
                                </Box>
                              </Grid>
                            ))}
                          </Grid>
                          <Box mt={1.5} sx={{ backgroundColor: tk.innerBg, borderRadius: "6px", p: 1.4, border: `1px solid ${tk.border}` }}>
                            <Box display="flex" alignItems="center" gap={0.6}>
                              {report.energy_test_passed
                                ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 16 }} />
                                : <CancelOutlined sx={{ color: tk.fail, fontSize: 16 }} />}
                              <Typography color={report.energy_test_passed ? tk.pass : tk.fail} fontSize={fs.md} fontWeight={600}>
                                {report.energy_test_passed
                                  ? "Energy accounting verified - deviation within 5% tolerance"
                                  : `Energy accounting deviation ${Number(report.energy_test_deviation_pct || 0).toFixed(1)}% exceeds 5% tolerance`}
                              </Typography>
                            </Box>
                          </Box>
                        </SectionCard>
                      </Grid>
                    )}

                    {/* ── Detailed Report Data (from report_data JSON) ── */}
                    {(() => {
                      let rd = report.report_data;
                      if (!rd) return null;
                      if (typeof rd === "string") { try { rd = JSON.parse(rd); } catch { return null; } }

                      // Helper for measurement detail rendering (used by both standalone and full_system)
                      const renderMeasurementDetail = (meas, title) => {
                        if (!meas) return null;
                        return (
                          <Grid item xs={12}>
                            <SectionCard title={title || "MEASUREMENT SAMPLE HISTORY"} accentColor={tk.purple}
                              icon={<AssignmentOutlined sx={{ color: tk.purple, fontSize: 20 }} />}>
                              {/* Sample Table */}
                              {meas.samples && meas.samples.length > 0 && (
                                <>
                                  <Typography color={colors.grey[300]} fontSize={fs.sm} fontWeight={700} mb={0.8} letterSpacing="0.3px">Sample History</Typography>
                                  <TableContainer sx={{ mb: 1.5, borderRadius: "6px", border: `1px solid ${tk.border}`, overflow: "hidden" }}>
                                    <Table size="small">
                                      <TableHead>
                                        <TableRow sx={{ backgroundColor: tk.innerBg }}>
                                          {["ID", "Voltage (V)", "V Error", "Current (A)", "I Error", "Power (W)", "P Error"].map(h => (
                                            <TableCell key={h} sx={thSx}>{h}</TableCell>
                                          ))}
                                        </TableRow>
                                      </TableHead>
                                      <TableBody>
                                        {meas.samples.map((s, si) => (
                                          <TableRow key={si} sx={{ "&:hover": { backgroundColor: `${tk.rowHover} !important` } }}>
                                            <TableCell sx={{ ...tdSx(si), color: colors.grey[300], fontWeight: 600 }}>A{s.attempt}-S{s.sample_number}</TableCell>
                                            <TableCell sx={{ ...tdSx(si), color: tk.text }}>{Number(s.voltage).toFixed(1)}</TableCell>
                                            <TableCell sx={{ ...tdSx(si), color: Math.abs(s.voltage_error) <= 5 ? tk.pass : tk.fail, fontWeight: 600 }}>{Number(s.voltage_error).toFixed(1)}%</TableCell>
                                            <TableCell sx={{ ...tdSx(si), color: tk.text }}>{Number(s.current).toFixed(3)}</TableCell>
                                            <TableCell sx={{ ...tdSx(si), color: Math.abs(s.current_error) <= 5 ? tk.pass : tk.fail, fontWeight: 600 }}>{Number(s.current_error).toFixed(1)}%</TableCell>
                                            <TableCell sx={{ ...tdSx(si), color: tk.text }}>{Number(s.power).toFixed(0)}</TableCell>
                                            <TableCell sx={{ ...tdSx(si), color: Math.abs(s.power_error) <= 5 ? tk.pass : tk.fail, fontWeight: 600 }}>{Number(s.power_error).toFixed(1)}%</TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  </TableContainer>
                                </>
                              )}
                              {/* Statistical Analysis - Grid layout */}
                              {meas.statistics && (
                                <Box sx={{ backgroundColor: tk.innerBg, borderRadius: "6px", p: 1.4, border: `1px solid ${tk.border}` }}>
                                  <Typography color={colors.grey[300]} fontSize={fs.sm} fontWeight={700} mb={1} letterSpacing="0.3px">STATISTICAL ANALYSIS</Typography>
                                  <Box display="grid" gridTemplateColumns="auto repeat(4, 1fr)" gap={0.5} alignItems="center">
                                    {/* Header row */}
                                    <Typography color={tk.textDim} fontSize={fs.sm} fontWeight={700} px={0.5}></Typography>
                                    <Typography color={tk.textDim} fontSize={fs.sm} fontWeight={700} textAlign="center">Avg</Typography>
                                    <Typography color={tk.textDim} fontSize={fs.sm} fontWeight={700} textAlign="center">Max</Typography>
                                    <Typography color={tk.textDim} fontSize={fs.sm} fontWeight={700} textAlign="center">Min</Typography>
                                    <Typography color={tk.textDim} fontSize={fs.sm} fontWeight={700} textAlign="center">{"\u03C3"}</Typography>
                                    {/* Data rows */}
                                    {[
                                      { l: "Voltage", avg: meas.statistics.voltage_avg ?? meas.voltage_error, max: meas.statistics.voltage_max, min: meas.statistics.voltage_min, sd: meas.statistics.voltage_stddev },
                                      { l: "Current", avg: meas.statistics.current_avg ?? meas.current_error, max: meas.statistics.current_max, min: meas.statistics.current_min, sd: meas.statistics.current_stddev },
                                      { l: "Power", avg: meas.statistics.power_avg ?? meas.power_error, max: meas.statistics.power_max, min: meas.statistics.power_min, sd: meas.statistics.power_stddev },
                                    ].map((row, ri) => (
                                      <React.Fragment key={row.l}>
                                        <Typography color={tk.text} fontSize={fs.sm} fontWeight={600} px={0.5}
                                          sx={{ py: 0.4, backgroundColor: ri % 2 === 1 ? tk.rowAlt : "transparent", borderRadius: "4px 0 0 4px" }}>
                                          {row.l}
                                        </Typography>
                                        <Typography color={tk.text} fontSize={fs.sm} textAlign="center"
                                          sx={{ py: 0.4, backgroundColor: ri % 2 === 1 ? tk.rowAlt : "transparent" }}>
                                          {row.avg != null ? Number(row.avg).toFixed(1) : "-"}%
                                        </Typography>
                                        <Typography color={tk.text} fontSize={fs.sm} textAlign="center"
                                          sx={{ py: 0.4, backgroundColor: ri % 2 === 1 ? tk.rowAlt : "transparent" }}>
                                          {row.max != null ? Number(row.max).toFixed(1) : "-"}%
                                        </Typography>
                                        <Typography color={tk.text} fontSize={fs.sm} textAlign="center"
                                          sx={{ py: 0.4, backgroundColor: ri % 2 === 1 ? tk.rowAlt : "transparent" }}>
                                          {row.min != null ? Number(row.min).toFixed(1) : "-"}%
                                        </Typography>
                                        <Typography color={tk.text} fontSize={fs.sm} textAlign="center"
                                          sx={{ py: 0.4, backgroundColor: ri % 2 === 1 ? tk.rowAlt : "transparent", borderRadius: "0 4px 4px 0" }}>
                                          {row.sd != null ? Number(row.sd).toFixed(1) : "-"}%
                                        </Typography>
                                      </React.Fragment>
                                    ))}
                                  </Box>
                                </Box>
                              )}
                            </SectionCard>
                          </Grid>
                        );
                      };

                      // Helper for load detail rendering
                      const renderLoadDetail = (load, title) => {
                        if (!load) return null;
                        const cycles = load.load_cycles || [];
                        const sv = load.system_verification;

                        // Build flat sample measurements list from cycles
                        const allSamples = [];
                        cycles.forEach(c => {
                          if (c.off_samples) {
                            c.off_samples.forEach(s => allSamples.push({ attempt: c.attempt, state: "OFF", ...s }));
                          }
                          if (c.on_samples) {
                            c.on_samples.forEach(s => allSamples.push({ attempt: c.attempt, state: "ON", ...s }));
                          }
                        });

                        return (
                          <Grid item xs={12}>
                            <SectionCard title={title || "LOAD TEST DETAIL"} accentColor={tk.amber}
                              icon={<PowerOutlined sx={{ color: tk.amber, fontSize: 20 }} />}>
                              {/* Load Test Cycles */}
                              {cycles.length > 0 && (
                                <>
                                  <Typography color={colors.grey[300]} fontSize={fs.sm} fontWeight={700} mb={0.8} letterSpacing="0.3px">Load Test Cycles</Typography>
                                  {cycles.map((c, ci) => (
                                    <Box key={ci} sx={{ mb: 1.5, borderRadius: "6px", border: `1px solid ${tk.border}`, overflow: "hidden" }}>
                                      {/* OFF row */}
                                      <Box display="grid" gridTemplateColumns="24px 1fr auto" alignItems="center" gap={1} py={0.6} px={1.2}
                                        sx={{ backgroundColor: tk.innerBg, borderBottom: `1px solid ${tk.border}` }}>
                                        <Box sx={{ display: "flex", justifyContent: "center" }}>
                                          {c.off_passed ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 16 }} /> : <CancelOutlined sx={{ color: tk.fail, fontSize: 16 }} />}
                                        </Box>
                                        <Typography color={tk.text} fontSize={fs.md} fontWeight={600}>
                                          Attempt {c.attempt} &mdash; OFF
                                        </Typography>
                                        <Typography color={c.off_passed ? tk.pass : tk.fail} fontSize={fs.sm} fontWeight={700}>
                                          {c.off_passed ? "PASS" : "FAIL"}
                                        </Typography>
                                      </Box>
                                      <Box px={1.2} py={0.6} display="grid" gridTemplateColumns="repeat(3, 1fr)" gap={1}
                                        sx={{ borderBottom: c.on_current > 0 ? `1px solid ${tk.border}` : "none" }}>
                                        <Box>
                                          <Typography color={tk.textMuted} fontSize={fs.sm}>Voltage</Typography>
                                          <Typography color={tk.text} fontSize={fs.md} fontWeight={500}>{Number(c.off_voltage).toFixed(1)} V</Typography>
                                        </Box>
                                        <Box>
                                          <Typography color={tk.textMuted} fontSize={fs.sm}>Current</Typography>
                                          <Typography color={tk.text} fontSize={fs.md} fontWeight={500}>{Number(c.off_current).toFixed(3)} A</Typography>
                                        </Box>
                                        <Box>
                                          <Typography color={tk.textMuted} fontSize={fs.sm}>Power</Typography>
                                          <Typography color={tk.text} fontSize={fs.md} fontWeight={500}>{Number(c.off_power).toFixed(0)} W</Typography>
                                        </Box>
                                      </Box>
                                      {/* ON row */}
                                      {c.on_current > 0 && (
                                        <>
                                          <Box display="grid" gridTemplateColumns="24px 1fr auto" alignItems="center" gap={1} py={0.6} px={1.2}
                                            sx={{ backgroundColor: tk.innerBg, borderBottom: `1px solid ${tk.border}` }}>
                                            <Box sx={{ display: "flex", justifyContent: "center" }}>
                                              {c.on_passed ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 16 }} /> : <CancelOutlined sx={{ color: tk.fail, fontSize: 16 }} />}
                                            </Box>
                                            <Typography color={tk.text} fontSize={fs.md} fontWeight={600}>
                                              Attempt {c.attempt} &mdash; ON
                                            </Typography>
                                            <Typography color={c.on_passed ? tk.pass : tk.fail} fontSize={fs.sm} fontWeight={700}>
                                              {c.on_passed ? "PASS" : "FAIL"}
                                            </Typography>
                                          </Box>
                                          <Box px={1.2} py={0.6} display="grid" gridTemplateColumns="repeat(3, 1fr)" gap={1}>
                                            <Box>
                                              <Typography color={tk.textMuted} fontSize={fs.sm}>Voltage</Typography>
                                              <Typography color={tk.text} fontSize={fs.md} fontWeight={500}>{Number(c.on_voltage).toFixed(1)} V</Typography>
                                            </Box>
                                            <Box>
                                              <Typography color={tk.textMuted} fontSize={fs.sm}>Current</Typography>
                                              <Typography color={tk.text} fontSize={fs.md} fontWeight={500}>{Number(c.on_current).toFixed(3)} A</Typography>
                                            </Box>
                                            <Box>
                                              <Typography color={tk.textMuted} fontSize={fs.sm}>Power</Typography>
                                              <Typography color={tk.text} fontSize={fs.md} fontWeight={500}>{Number(c.on_power).toFixed(0)} W</Typography>
                                            </Box>
                                          </Box>
                                        </>
                                      )}
                                    </Box>
                                  ))}
                                </>
                              )}

                              {/* Sample Measurements Table */}
                              {allSamples.length > 0 && (
                                <>
                                  <Divider sx={{ my: 1.5, borderColor: tk.border }} />
                                  <Typography color={colors.grey[300]} fontSize={fs.sm} fontWeight={700} mb={0.8} letterSpacing="0.3px">Sample Measurements</Typography>
                                  <TableContainer sx={{ mb: 1.5, borderRadius: "6px", border: `1px solid ${tk.border}`, overflow: "hidden" }}>
                                    <Table size="small">
                                      <TableHead>
                                        <TableRow sx={{ backgroundColor: tk.innerBg }}>
                                          {["Attempt", "State", "Sample", "Voltage (V)", "Current (A)", "Power (W)"].map(h => (
                                            <TableCell key={h} sx={thSx}>{h}</TableCell>
                                          ))}
                                        </TableRow>
                                      </TableHead>
                                      <TableBody>
                                        {allSamples.map((s, si) => (
                                          <TableRow key={si} sx={{ "&:hover": { backgroundColor: `${tk.rowHover} !important` } }}>
                                            <TableCell sx={{ ...tdSx(si), color: colors.grey[300], fontWeight: 600 }}>A{s.attempt}</TableCell>
                                            <TableCell sx={{ ...tdSx(si) }}>
                                              <Chip label={s.state} size="small" sx={{ height: 20, fontSize: fs.sm, fontWeight: 700,
                                                backgroundColor: s.state === "ON" ? tk.passBg : tk.blueBg,
                                                color: s.state === "ON" ? tk.pass : tk.blue,
                                                border: `1px solid ${s.state === "ON" ? tk.passBorder : "rgba(96,165,250,0.3)"}` }} />
                                            </TableCell>
                                            <TableCell sx={{ ...tdSx(si), color: colors.grey[300] }}>S{s.sample_number}</TableCell>
                                            <TableCell sx={{ ...tdSx(si), color: tk.text }}>{Number(s.voltage).toFixed(1)}</TableCell>
                                            <TableCell sx={{ ...tdSx(si), color: tk.text }}>{Number(s.current).toFixed(3)}</TableCell>
                                            <TableCell sx={{ ...tdSx(si), color: tk.text }}>{Number(s.power).toFixed(0)}</TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  </TableContainer>
                                </>
                              )}

                              {/* Load Statistics */}
                              {(() => {
                                const stats = load.statistics || load;
                                const hasStats = stats.avg_off_voltage != null || stats.avg_on_voltage != null;
                                if (!hasStats) return null;
                                return (
                                  <Box sx={{ backgroundColor: tk.innerBg, borderRadius: "6px", p: 1.4, mt: 1.2, border: `1px solid ${tk.border}` }}>
                                    <Typography color={colors.grey[300]} fontSize={fs.sm} fontWeight={700} mb={0.8} letterSpacing="0.3px">LOAD TEST STATISTICS</Typography>
                                    <Box display="grid" gridTemplateColumns="auto 1fr 1fr" gap={0.5} alignItems="center">
                                      {/* Header */}
                                      <Typography color={tk.textDim} fontSize={fs.sm} fontWeight={700} px={0.5}></Typography>
                                      <Typography color={tk.blue} fontSize={fs.sm} fontWeight={700} textAlign="center">OFF</Typography>
                                      <Typography color={tk.pass} fontSize={fs.sm} fontWeight={700} textAlign="center">ON</Typography>
                                      {[
                                        { l: "Avg Voltage", off: stats.avg_off_voltage, on: stats.avg_on_voltage, u: "V", d: 1 },
                                        { l: "Avg Current", off: stats.avg_off_current, on: stats.avg_on_current, u: "A", d: 3 },
                                        { l: "Avg Power", off: stats.avg_off_power, on: stats.avg_on_power, u: "W", d: 0 },
                                        { l: "Max Current", off: stats.max_off_current, on: stats.max_on_current, u: "A", d: 3 },
                                      ].map((row, ri) => (
                                        <React.Fragment key={row.l}>
                                          <Typography color={tk.text} fontSize={fs.sm} fontWeight={600} px={0.5}
                                            sx={{ py: 0.4, backgroundColor: ri % 2 === 1 ? tk.rowAlt : "transparent", borderRadius: "4px 0 0 4px" }}>
                                            {row.l}
                                          </Typography>
                                          <Typography color={tk.blue} fontSize={fs.sm} textAlign="center"
                                            sx={{ py: 0.4, backgroundColor: ri % 2 === 1 ? tk.rowAlt : "transparent" }}>
                                            {row.off != null ? Number(row.off).toFixed(row.d) : "-"} {row.u}
                                          </Typography>
                                          <Typography color={tk.pass} fontSize={fs.sm} textAlign="center"
                                            sx={{ py: 0.4, backgroundColor: ri % 2 === 1 ? tk.rowAlt : "transparent", borderRadius: "0 4px 4px 0" }}>
                                            {row.on != null ? Number(row.on).toFixed(row.d) : "-"} {row.u}
                                          </Typography>
                                        </React.Fragment>
                                      ))}
                                    </Box>
                                  </Box>
                                );
                              })()}

                              {/* Analysis */}
                              {(() => {
                                const offCurrent = load.avg_off_current ?? load.statistics?.avg_off_current;
                                const onCurrent = load.avg_on_current ?? load.statistics?.avg_on_current;
                                if (offCurrent == null && onCurrent == null) return null;
                                return (
                                  <Box sx={{ backgroundColor: tk.innerBg, borderRadius: "6px", p: 1.4, mt: 1.2, border: `1px solid ${tk.border}` }}>
                                    <Typography color={colors.grey[300]} fontSize={fs.sm} fontWeight={700} mb={0.5} letterSpacing="0.3px">ANALYSIS</Typography>
                                    {offCurrent != null && (
                                      <Box display="flex" alignItems="center" gap={0.8} py={0.4} px={0.5}
                                        sx={{ "&:hover": { backgroundColor: tk.rowHover }, borderRadius: "4px" }}>
                                        {offCurrent < 0.2
                                          ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 16 }} />
                                          : <CancelOutlined sx={{ color: tk.fail, fontSize: 16 }} />}
                                        <Box>
                                          <Typography color={offCurrent < 0.2 ? tk.pass : tk.fail} fontSize={fs.sm} fontWeight={600}>Load OFF</Typography>
                                          <Typography color={tk.textMuted} fontSize={fs.sm}>Current {Number(offCurrent).toFixed(3)} A {offCurrent < 0.2 ? "<" : ">"} 0.2A threshold</Typography>
                                        </Box>
                                      </Box>
                                    )}
                                    {onCurrent != null && (
                                      <Box display="flex" alignItems="center" gap={0.8} py={0.4} px={0.5}
                                        sx={{ "&:hover": { backgroundColor: tk.rowHover }, borderRadius: "4px" }}>
                                        {onCurrent > 0.5
                                          ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 16 }} />
                                          : <CancelOutlined sx={{ color: tk.fail, fontSize: 16 }} />}
                                        <Box>
                                          <Typography color={onCurrent > 0.5 ? tk.pass : tk.fail} fontSize={fs.sm} fontWeight={600}>Load ON</Typography>
                                          <Typography color={tk.textMuted} fontSize={fs.sm}>Current {Number(onCurrent).toFixed(3)} A {onCurrent > 0.5 ? ">" : "<"} 0.5A threshold</Typography>
                                        </Box>
                                      </Box>
                                    )}
                                  </Box>
                                );
                              })()}

                              {/* System Verification */}
                              {sv && (
                                <Box sx={{ backgroundColor: tk.innerBg, borderRadius: "6px", p: 1.4, mt: 1.2, border: `1px solid ${tk.border}` }}>
                                  <Typography color={colors.grey[300]} fontSize={fs.sm} fontWeight={700} mb={0.5} letterSpacing="0.3px">SYSTEM VERIFICATION</Typography>
                                  {[
                                    { l: "Relay Control", ok: sv.relay_control },
                                    { l: "Load Isolation", ok: sv.load_isolation },
                                    { l: "Current Measurement", ok: sv.current_measurement },
                                    { l: "BLE Communication", ok: sv.ble_communication },
                                    { l: "Safety Function", ok: sv.safety_function },
                                  ].map(s => (
                                    <Box key={s.l} display="grid" gridTemplateColumns="1fr auto" alignItems="center" py={0.3}
                                      sx={{ "&:hover": { backgroundColor: tk.rowHover }, px: 0.5, borderRadius: "4px" }}>
                                      <Box display="flex" alignItems="center" gap={0.6}>
                                        {s.ok ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 13 }} /> : <CancelOutlined sx={{ color: tk.fail, fontSize: 13 }} />}
                                        <Typography color={tk.textMuted} fontSize={fs.sm}>{s.l}</Typography>
                                      </Box>
                                      <Typography color={s.ok ? tk.pass : tk.fail} fontSize={fs.sm} fontWeight={600}>{s.ok ? "WORKING" : "ISSUE"}</Typography>
                                    </Box>
                                  ))}
                                </Box>
                              )}
                            </SectionCard>
                          </Grid>
                        );
                      };

                      // Helper for API detail rendering
                      const renderApiDetail = (api, title) => {
                        if (!api) return null;
                        const endpoints = api.endpoint_results || [];
                        if (endpoints.length === 0) return null;
                        return (
                          <Grid item xs={12} md={6}>
                            <SectionCard title={title || "API ENDPOINT RESULTS"} accentColor={tk.purple}
                              icon={<TuneOutlined sx={{ color: tk.purple, fontSize: 20 }} />}>
                              <TableContainer sx={{ borderRadius: "6px", border: `1px solid ${tk.border}`, overflow: "hidden" }}>
                                <Table size="small">
                                  <TableHead>
                                    <TableRow sx={{ backgroundColor: tk.innerBg }}>
                                      {["", "Endpoint", "Status", "Response Time"].map(h => (
                                        <TableCell key={h} sx={thSx}>{h}</TableCell>
                                      ))}
                                    </TableRow>
                                  </TableHead>
                                  <TableBody>
                                    {endpoints.map((t, ti) => (
                                      <TableRow key={ti} sx={{ "&:hover": { backgroundColor: `${tk.rowHover} !important` } }}>
                                        <TableCell sx={{ ...tdSx(ti), width: 28 }}>
                                          {t.passed
                                            ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 16 }} />
                                            : <CancelOutlined sx={{ color: tk.fail, fontSize: 16 }} />}
                                        </TableCell>
                                        <TableCell sx={{ ...tdSx(ti), color: tk.text, fontWeight: 600, fontSize: fs.md }}>{t.name}</TableCell>
                                        <TableCell sx={tdSx(ti)}>
                                          <Chip label={t.passed ? "PASSED" : "FAILED"} size="small"
                                            sx={{ backgroundColor: t.passed ? tk.passBg : tk.failBg,
                                              color: t.passed ? tk.pass : tk.fail, fontWeight: 700, fontSize: fs.sm, height: 22,
                                              border: `1px solid ${t.passed ? tk.passBorder : tk.failBorder}` }} />
                                        </TableCell>
                                        <TableCell sx={{ ...tdSx(ti), color: tk.textMuted }}>
                                          {t.response_time != null ? `${t.response_time}ms` : "-"}
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              </TableContainer>
                            </SectionCard>
                          </Grid>
                        );
                      };

                      // Render based on report type
                      if (rd.type === "measurement") {
                        return renderMeasurementDetail(rd);
                      } else if (rd.type === "load") {
                        return renderLoadDetail(rd);
                      } else if (rd.type === "api") {
                        return renderApiDetail(rd);
                      } else if (rd.type === "full_system") {
                        return (
                          <>
                            {renderMeasurementDetail(rd.measurement, "MEASUREMENT SAMPLE HISTORY")}
                            {renderLoadDetail(rd.load, "LOAD TEST DETAIL")}
                            {renderApiDetail(rd.api, "API ENDPOINT RESULTS")}
                          </>
                        );
                      }
                      return null;
                    })()}

                    {/* ── Commissioning Details Section ── */}
                    {(report.report_type === "commissioning" || report.report_type === "full_system") && (report.region || report.sim_number || report.owner_name || report.firmware_version) && (
                      <>
                        {/* Location & Installation */}
                        <Grid item xs={12} md={6}>
                          <SectionCard title="LOCATION & INSTALLATION" accentColor={tk.pass}
                            icon={<MapOutlinedIcon sx={{ color: tk.pass, fontSize: 20 }} />}>
                            {report.region && <DetailRow label="Region" value={report.region} />}
                            {report.sub_region && <DetailRow label="Sub-Region" value={report.sub_region} />}
                            {report.area && <DetailRow label="Area" value={report.area} />}
                            {report.street_name && <DetailRow label="Street" value={report.street_name} />}
                            {report.erf_number && <DetailRow label="ERF Number" value={report.erf_number} />}
                            {(report.gps_latitude || report.gps_longitude) && (
                              <DetailRow label="GPS Coordinates" value={`${report.gps_latitude?.toFixed(6)}, ${report.gps_longitude?.toFixed(6)}`} />
                            )}
                            {report.sim_number && <DetailRow label="SIM Number" value={report.sim_number} />}
                          </SectionCard>
                        </Grid>

                        {/* Owner Information */}
                        <Grid item xs={12} md={6}>
                          <SectionCard title="OWNER INFORMATION" accentColor={tk.pink}
                            icon={<HomeOutlined sx={{ color: tk.pink, fontSize: 20 }} />}>
                            {report.owner_name && <DetailRow label="Name" value={`${report.owner_name} ${report.owner_surname || ""}`} />}
                            {report.owner_phone && <DetailRow label="Phone" value={report.owner_phone} />}
                            {report.owner_email && <DetailRow label="Email" value={report.owner_email} />}
                          </SectionCard>
                        </Grid>

                        {/* System Status */}
                        <Grid item xs={12} md={6}>
                          <SectionCard title="SYSTEM STATUS" accentColor={tk.blue}
                            icon={<SpeedOutlined sx={{ color: tk.blue, fontSize: 20 }} />}>
                            {report.firmware_version && <DetailRow label="Firmware Version" value={`v${report.firmware_version}`} />}
                            {report.nextion_connected != null && (
                              <DetailRow label="Nextion Display" value={report.nextion_connected ? "Connected" : "Disconnected"}
                                color={report.nextion_connected ? tk.pass : tk.fail} bold />
                            )}
                            {report.gsm_registered != null && (
                              <DetailRow label="GSM Network" value={report.gsm_registered ? "Registered" : "Not Registered"}
                                color={report.gsm_registered ? tk.pass : tk.fail} bold />
                            )}
                            {/* Measurement summary if available */}
                            {report.voltage_measured != null && (
                              <>
                                <DetailRow label="Voltage" value={`${Number(report.voltage_measured).toFixed(1)} V (${Number(report.voltage_error).toFixed(1)}%)`}
                                  color={report.voltage_passed ? tk.pass : tk.fail} bold />
                                <DetailRow label="Current" value={`${Number(report.current_measured).toFixed(3)} A (${Number(report.current_error).toFixed(1)}%)`}
                                  color={report.current_passed ? tk.pass : tk.fail} bold />
                              </>
                            )}
                            {report.load_off_current != null && (
                              <>
                                <DetailRow label="Load OFF Current" value={`${Number(report.load_off_current).toFixed(3)} A`}
                                  color={report.load_off_passed ? tk.pass : tk.fail} bold />
                                <DetailRow label="Load ON Current" value={`${Number(report.load_on_current).toFixed(3)} A`}
                                  color={report.load_on_passed ? tk.pass : tk.fail} bold />
                              </>
                            )}
                          </SectionCard>
                        </Grid>

                        {/* Baseline Calibration */}
                        {report.baseline_current != null && (
                          <Grid item xs={12} md={6}>
                            <SectionCard title="BASELINE CALIBRATION" accentColor={tk.purple}
                              icon={<TuneOutlined sx={{ color: tk.purple, fontSize: 20 }} />}>
                              <DetailRow label="No-Load Voltage" value={`${Number(report.baseline_voltage).toFixed(1)} V`} />
                              <DetailRow label="No-Load Current" value={`${Number(report.baseline_current).toFixed(3)} A`} />
                              <DetailRow label="No-Load Power" value={`${Number(report.baseline_power).toFixed(1)} W`} />
                              {report.calibrated_load_off_threshold != null && (
                                <DetailRow label="Calibrated OFF Threshold" value={`< ${Number(report.calibrated_load_off_threshold).toFixed(3)} A`}
                                  color={tk.amber} bold />
                              )}
                            </SectionCard>
                          </Grid>
                        )}
                      </>
                    )}

                    {/* ── Divider before Recommendations ── */}
                    <Grid item xs={12}>
                      <Divider sx={{ borderColor: tk.border, my: 0.5 }} />
                    </Grid>

                    {/* ── Recommendations Section ── */}
                    <Grid item xs={12}>
                      <Box sx={{ backgroundColor: tk.cardBg, borderRadius: "8px",
                        border: `1px solid ${tk.border}`,
                        borderLeft: `3px solid ${report.overall_passed ? tk.pass : tk.fail}`,
                        boxShadow: tk.shadow, p: 2,
                        background: report.overall_passed
                          ? `linear-gradient(135deg, ${tk.passBg} 0%, ${tk.cardBg} 40%)`
                          : `linear-gradient(135deg, ${tk.failBg} 0%, ${tk.cardBg} 40%)` }}>
                        <Box display="flex" alignItems="center" gap={0.8} mb={1}>
                          {report.overall_passed
                            ? <CheckCircleOutlined sx={{ color: tk.pass, fontSize: 18 }} />
                            : <CancelOutlined sx={{ color: tk.fail, fontSize: 18 }} />}
                          <Typography color={colors.grey[200]} fontSize={fs.sub} fontWeight={700} letterSpacing="0.3px">
                            {report.overall_passed ? "RECOMMENDATIONS" : "ACTION REQUIRED"}
                          </Typography>
                        </Box>
                        {report.overall_passed ? (
                          <Box display="flex" flexDirection="column" gap={0.5} pl={0.5}>
                            <Typography color={tk.pass} fontSize={fs.md} fontWeight={600}>All {report.report_type === "full_system" ? "system " : ""}tests within acceptable limits</Typography>
                            {(report.report_type === "measurement" || report.report_type === "full_system") && (
                              <Typography color={tk.textMuted} fontSize={fs.sm}>System calibration is accurate. No adjustments required.</Typography>
                            )}
                            {(report.report_type === "load" || report.report_type === "full_system") && (
                              <Typography color={tk.textMuted} fontSize={fs.sm}>Relay control and load isolation working correctly. Schedule next test in 6 months.</Typography>
                            )}
                          </Box>
                        ) : (
                          <Box display="flex" flexDirection="column" gap={0.5} pl={0.5}>
                            <Typography color={tk.fail} fontSize={fs.md} fontWeight={600}>One or more tests failed. Review the following:</Typography>
                            {report.voltage_passed === false && <Typography color={tk.textMuted} fontSize={fs.sm}>- Review voltage measurement setup and check calibration equipment</Typography>}
                            {report.current_passed === false && <Typography color={tk.textMuted} fontSize={fs.sm}>- Verify current measurement sensor and expected reference values</Typography>}
                            {report.power_passed === false && <Typography color={tk.textMuted} fontSize={fs.sm}>- Power accuracy outside tolerance (recorded for reference, not a pass/fail criterion)</Typography>}
                            {report.load_off_passed === false && <Typography color={tk.textMuted} fontSize={fs.sm}>- Load isolation failed — physically inspect relay contacts and wiring</Typography>}
                            {report.load_on_passed === false && <Typography color={tk.textMuted} fontSize={fs.sm}>- Load ON test failed — verify load wiring, check relay coil voltage, consider relay replacement</Typography>}
                            {report.api_tests_passed != null && report.api_tests_passed < report.api_tests_total && (
                              <Typography color={tk.textMuted} fontSize={fs.sm}>- API endpoints not responding — check meter connectivity and firmware version</Typography>
                            )}
                          </Box>
                        )}
                      </Box>
                    </Grid>
                  </Grid>
                </Box>
              </Box>
            ))
          ) : (
            /* ── Empty State ── */
            <Box sx={{ backgroundColor: tk.panelBg, borderRadius: "12px", p: 5, textAlign: "center",
              border: `1px dashed ${tk.border}`, boxShadow: tk.shadow }}>
              <Box sx={{ width: 64, height: 64, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center",
                backgroundColor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", mb: 2 }}>
                <AssignmentOutlined sx={{ fontSize: 32, color: colors.grey[500] }} />
              </Box>
              <Typography color={colors.grey[400]} fontSize={fs.sub} fontWeight={600} mb={0.5}>
                No Commission Reports Found
              </Typography>
              <Typography color={colors.grey[500]} fontSize={fs.md} maxWidth={360} mx="auto">
                Run a commission test from the GRIDx Maintenance app to generate diagnostic reports for this meter.
              </Typography>
            </Box>
          )}
        </Box>
        );
      })()}

      {/* ================================================================ */}
      {/* TAB 9: Home Classification                                      */}
      {/* ================================================================ */}
      {tab === 9 && (
        <Box>
          <Box display="flex" justifyContent="flex-end" mb={0.5}>
            <DataBadge />
          </Box>
          <Box
            display="grid"
            gridTemplateColumns="repeat(12, 1fr)"
            gap="5px"
          >
            {/* Home Classifications List */}
            <Box
              gridColumn="span 12"
              backgroundColor={colors.primary[400]}
              p="20px"
              borderRadius="4px"
            >
              <Typography
                variant="h6"
                color={colors.grey[100]}
                fontWeight="bold"
                mb={2}
              >
                Home Classification Records
              </Typography>

              {homeClassifications.length > 0 ? (
                homeClassifications.map((cls, idx) => {
                  const loads = Array.isArray(cls.selected_loads)
                    ? cls.selected_loads
                    : typeof cls.selected_loads === "string"
                    ? (() => { try { return JSON.parse(cls.selected_loads); } catch { return []; } })()
                    : [];
                  const calStatus = cls.calibration_status === "completed"
                    ? (cls.calibration_passed ? "CALIBRATED" : "FAILED")
                    : (cls.calibration_status?.toUpperCase() || "PENDING");
                  const calColor = cls.calibration_passed ? "#4cceac" : cls.calibration_status === "pending" ? "#6870fa" : "#f44336";
                  const totalPower = cls.total_expected_power || 0;
                  const totalCurrent = cls.total_expected_current || 0;

                  return (
                    <Box key={cls.id || idx} mb={3}>
                      {/* Classification Card Header */}
                      <Box
                        display="flex" justifyContent="space-between" alignItems="center"
                        p={2} sx={{ backgroundColor: colors.primary[500], borderRadius: "8px 8px 0 0", borderBottom: `3px solid ${calColor}` }}
                      >
                        <Box display="flex" alignItems="center" gap={2}>
                          <Box sx={{ width: 48, height: 48, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: `${calColor}22`, border: `2px solid ${calColor}` }}>
                            <HomeOutlined sx={{ color: calColor, fontSize: 24 }} />
                          </Box>
                          <Box>
                            <Typography variant="h6" fontWeight="bold" color={colors.grey[100]}>
                              {cls.classification_type || "Unclassified"}
                            </Typography>
                            <Typography variant="caption" color={colors.grey[400]}>
                              {cls.date_time ? formatDateTime(cls.date_time) : "---"}
                              {cls.technician_name ? ` | Technician: ${cls.technician_name}` : ""}
                            </Typography>
                          </Box>
                        </Box>
                        <Chip
                          label={calStatus}
                          sx={{ backgroundColor: `${calColor}22`, color: calColor, fontWeight: 700, fontSize: "0.75rem", px: 1, border: `1px solid ${calColor}44` }}
                        />
                      </Box>

                      {/* Power Metrics Cards */}
                      <Box sx={{ backgroundColor: colors.primary[500], p: 2, borderRadius: "0 0 0 0" }}>
                        <Grid container spacing={1.5}>
                          <Grid item xs={6} sm={3}>
                            <Box sx={{ backgroundColor: colors.primary[400], borderRadius: 2, p: 1.5, textAlign: "center", border: "1px solid rgba(129,140,248,0.2)" }}>
                              <Typography variant="caption" color={colors.grey[400]}>Expected Power</Typography>
                              <Typography variant="h5" fontWeight="bold" color="#818CF8">
                                {totalPower >= 1000 ? `${(totalPower / 1000).toFixed(1)}` : Number(totalPower).toFixed(0)}
                              </Typography>
                              <Typography variant="caption" color={colors.grey[400]}>{totalPower >= 1000 ? "kW" : "W"}</Typography>
                            </Box>
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <Box sx={{ backgroundColor: colors.primary[400], borderRadius: 2, p: 1.5, textAlign: "center", border: "1px solid rgba(76,206,172,0.2)" }}>
                              <Typography variant="caption" color={colors.grey[400]}>Expected Current</Typography>
                              <Typography variant="h5" fontWeight="bold" color="#4cceac">
                                {Number(totalCurrent).toFixed(1)}
                              </Typography>
                              <Typography variant="caption" color={colors.grey[400]}>A</Typography>
                            </Box>
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <Box sx={{ backgroundColor: colors.primary[400], borderRadius: 2, p: 1.5, textAlign: "center", border: `1px solid ${cls.measured_power != null ? "rgba(255,152,0,0.2)" : "rgba(255,255,255,0.05)"}` }}>
                              <Typography variant="caption" color={colors.grey[400]}>Measured Power</Typography>
                              <Typography variant="h5" fontWeight="bold" color={cls.measured_power != null ? "#ff9800" : colors.grey[600]}>
                                {cls.measured_power != null ? Number(cls.measured_power).toFixed(0) : "--"}
                              </Typography>
                              <Typography variant="caption" color={colors.grey[400]}>W</Typography>
                            </Box>
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <Box sx={{ backgroundColor: colors.primary[400], borderRadius: 2, p: 1.5, textAlign: "center", border: `1px solid ${cls.power_deviation != null ? (cls.power_deviation <= 30 ? "rgba(76,206,172,0.2)" : "rgba(244,67,54,0.2)") : "rgba(255,255,255,0.05)"}` }}>
                              <Typography variant="caption" color={colors.grey[400]}>Deviation</Typography>
                              <Typography variant="h5" fontWeight="bold" color={cls.power_deviation != null ? (cls.power_deviation <= 30 ? "#4cceac" : "#f44336") : colors.grey[600]}>
                                {cls.power_deviation != null ? `${Number(cls.power_deviation).toFixed(1)}%` : "--"}
                              </Typography>
                              <Typography variant="caption" color={colors.grey[400]}>{cls.power_deviation != null ? (cls.power_deviation <= 30 ? "Within range" : "Out of range") : ""}</Typography>
                            </Box>
                          </Grid>
                        </Grid>

                        {/* Additional metrics row */}
                        {(cls.measured_voltage != null || cls.measured_current != null) && (
                          <Box display="flex" gap={2} mt={1.5} flexWrap="wrap">
                            {cls.measured_voltage != null && (
                              <Chip label={`Voltage: ${Number(cls.measured_voltage).toFixed(1)} V`} size="small" variant="outlined" sx={{ color: colors.grey[300], borderColor: colors.grey[600] }} />
                            )}
                            {cls.measured_current != null && (
                              <Chip label={`Measured Current: ${Number(cls.measured_current).toFixed(3)} A`} size="small" variant="outlined" sx={{ color: colors.grey[300], borderColor: colors.grey[600] }} />
                            )}
                            {cls.tester_app_version && (
                              <Chip label={`App: ${cls.tester_app_version}`} size="small" variant="outlined" sx={{ color: colors.grey[300], borderColor: colors.grey[600] }} />
                            )}
                          </Box>
                        )}
                      </Box>

                      {/* Household Loads Table */}
                      {loads.length > 0 && (
                        <Box sx={{ backgroundColor: colors.primary[500], p: 2, borderRadius: "0 0 8px 8px", borderTop: `1px solid ${colors.primary[600]}` }}>
                          <Typography variant="subtitle2" color={colors.grey[300]} fontWeight={700} mb={1}>
                            HOUSEHOLD LOADS ({loads.length} appliances)
                          </Typography>
                          <TableContainer sx={{ maxHeight: 300 }}>
                            <Table size="small" stickyHeader>
                              <TableHead>
                                <TableRow>
                                  {["Appliance", "Power (W)", "Current (A)", "Category"].map((h, hi) => (
                                    <TableCell
                                      key={h}
                                      align={hi > 0 && hi < 3 ? "right" : "left"}
                                      sx={{
                                        backgroundColor: colors.primary[400],
                                        color: colors.greenAccent[500],
                                        fontSize: "0.72rem",
                                        fontWeight: 700,
                                        py: 0.8,
                                        borderBottom: `2px solid ${colors.greenAccent[700]}`,
                                      }}
                                    >
                                      {h}
                                    </TableCell>
                                  ))}
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {loads.map((load, li) => (
                                  <TableRow key={li} sx={{ "&:hover": { backgroundColor: "rgba(255,255,255,0.03)" } }}>
                                    <TableCell sx={{ color: colors.grey[100], fontSize: "0.78rem", fontWeight: 500, py: 0.6, borderBottom: `1px solid rgba(255,255,255,0.06)` }}>
                                      {load.name}
                                    </TableCell>
                                    <TableCell align="right" sx={{ color: "#818CF8", fontSize: "0.78rem", fontWeight: 600, py: 0.6, borderBottom: `1px solid rgba(255,255,255,0.06)` }}>
                                      {load.powerRating}
                                    </TableCell>
                                    <TableCell align="right" sx={{ color: colors.greenAccent[400], fontSize: "0.78rem", fontWeight: 600, py: 0.6, borderBottom: `1px solid rgba(255,255,255,0.06)` }}>
                                      {load.currentRating}
                                    </TableCell>
                                    <TableCell sx={{ color: colors.grey[400], fontSize: "0.72rem", py: 0.6, borderBottom: `1px solid rgba(255,255,255,0.06)` }}>
                                      <Chip label={load.category || "General"} size="small" sx={{ fontSize: "0.65rem", height: 20, backgroundColor: "rgba(129,140,248,0.1)", color: colors.grey[300] }} />
                                    </TableCell>
                                  </TableRow>
                                ))}
                                {/* Totals row */}
                                <TableRow>
                                  <TableCell sx={{ color: colors.grey[100], fontSize: "0.78rem", fontWeight: 700, py: 0.8, borderTop: `2px solid ${colors.primary[600]}` }}>
                                    Total ({loads.length})
                                  </TableCell>
                                  <TableCell align="right" sx={{ color: "#818CF8", fontSize: "0.78rem", fontWeight: 700, py: 0.8, borderTop: `2px solid ${colors.primary[600]}` }}>
                                    {loads.reduce((s, l) => s + (Number(l.powerRating) || 0), 0)}
                                  </TableCell>
                                  <TableCell align="right" sx={{ color: colors.greenAccent[400], fontSize: "0.78rem", fontWeight: 700, py: 0.8, borderTop: `2px solid ${colors.primary[600]}` }}>
                                    {loads.reduce((s, l) => s + (Number(l.currentRating) || 0), 0).toFixed(1)}
                                  </TableCell>
                                  <TableCell sx={{ py: 0.8, borderTop: `2px solid ${colors.primary[600]}` }} />
                                </TableRow>
                              </TableBody>
                            </Table>
                          </TableContainer>

                          {cls.notes && (
                            <Box mt={1.5} p={1.5} sx={{ backgroundColor: colors.primary[400], borderRadius: 1, borderLeft: `3px solid ${colors.grey[600]}` }}>
                              <Typography variant="caption" color={colors.grey[400]} fontWeight={600}>Notes</Typography>
                              <Typography variant="body2" color={colors.grey[200]} sx={{ fontStyle: "italic", mt: 0.3 }}>{cls.notes}</Typography>
                            </Box>
                          )}
                        </Box>
                      )}
                    </Box>
                  );
                })
              ) : (
                <Typography
                  color={colors.grey[500]}
                  sx={{ textAlign: "center", py: 4 }}
                >
                  No home classification records found for this meter. Use the
                  GRIDx Maintenance app to classify the home&apos;s electrical loads
                  and run a calibration.
                </Typography>
              )}
            </Box>
          </Box>
        </Box>
      )}

      {/* ================================================================ */}
      {/* TAB 5: Meter Health                                              */}
      {/* ================================================================ */}
      {tab === 5 && (
        <Box>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6" fontWeight="bold" color={colors.grey[100]}>Meter Health</Typography>
            <Button
              variant="contained"
              startIcon={healthLoading ? <CircularProgress size={16} color="inherit" /> : <FavoriteBorderOutlined />}
              disabled={healthLoading}
              onClick={async () => {
                setHealthLoading(true);
                try {
                  const [latest, history] = await Promise.allSettled([
                    meterHealthAPI.getLatest(drn),
                    meterHealthAPI.getHistory(drn, 72),
                  ]);
                  if (latest.status === "fulfilled") setHealthData(latest.value?.data || latest.value);
                  if (history.status === "fulfilled") setHealthHistory(history.value?.data || []);
                  setSnackbar({ open: true, message: healthData ? "Health data refreshed" : "No health data available yet", severity: healthData ? "success" : "info" });
                } catch (e) {
                  setSnackbar({ open: true, message: "Failed to fetch health data", severity: "error" });
                }
                setHealthLoading(false);
              }}
              sx={{
                textTransform: "none",
                backgroundColor: colors.greenAccent[700],
                "&:hover": { backgroundColor: colors.greenAccent[600] },
              }}
            >
              {healthLoading ? "Checking..." : "Run Health Check"}
            </Button>
          </Box>
          {healthLoading && <LinearProgress sx={{ mb: 2, "& .MuiLinearProgress-bar": { backgroundColor: "#e91e63" } }} />}
          {healthData ? (() => {
            const score = healthData.health_score ?? 0;
            const scoreColor = score >= 80 ? "#00e676" : score >= 50 ? "#ffab00" : "#ff1744";
            const scoreBg = score >= 80 ? "rgba(0,230,118,0.08)" : score >= 50 ? "rgba(255,171,0,0.08)" : "rgba(255,23,68,0.08)";
            const scoreLabel = score >= 80 ? "GOOD" : score >= 50 ? "WARNING" : "CRITICAL";
            // Color coding preserved, no glow effects
            return (
              <Box>
                {/* Header */}
                <Box display="flex" alignItems="center" flexWrap="wrap" gap={2} mb={3}>
                  <Box sx={{ width: 40, height: 40, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: scoreBg, border: `2px solid ${scoreColor}` }}>
                    <FavoriteBorderOutlined sx={{ color: scoreColor, fontSize: 22 }} />
                  </Box>
                  <Typography variant="h5" fontWeight="bold" color={colors.grey[100]}>Meter Health Report</Typography>
                  <Chip label={scoreLabel} size="small" sx={{ backgroundColor: scoreColor, color: "#000", fontWeight: 800, letterSpacing: 1, px: 1 }} />
                  {healthData.firmware && <Chip label={`FW: ${healthData.firmware}`} size="small" sx={{ backgroundColor: "rgba(104,112,250,0.15)", color: "#868dfb", border: "1px solid rgba(104,112,250,0.4)", fontWeight: 600 }} />}
                  {healthData.uptime_seconds && <Chip label={`Uptime: ${Math.floor(healthData.uptime_seconds / 3600)}h`} size="small" sx={{ backgroundColor: "rgba(33,150,243,0.15)", color: "#64b5f6", border: "1px solid rgba(33,150,243,0.4)", fontWeight: 600 }} />}
                </Box>

                <Grid container spacing={2.5}>
                  {/* Score gauge */}
                  <Grid item xs={12} md={4}>
                    <Box sx={{
                      background: `linear-gradient(145deg, ${colors.primary[400]} 0%, ${colors.primary[500]} 100%)`,
                      borderRadius: 3, p: 4, textAlign: "center",
                      border: `1px solid ${scoreColor}33`,
                      position: "relative", overflow: "hidden",
                    }}>
                      <Box sx={{ position: "relative", display: "inline-flex", mb: 2 }}>
                        {/* Track ring */}
                        <CircularProgress variant="determinate" value={100} size={160} thickness={5} sx={{ color: colors.primary[600], position: "absolute" }} />
                        {/* Score ring */}
                        <CircularProgress variant="determinate" value={score} size={160} thickness={5} sx={{ color: scoreColor, "& .MuiCircularProgress-circle": { strokeLinecap: "round" } }} />
                        <Box sx={{ position: "absolute", top: 0, left: 0, bottom: 0, right: 0, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
                          <Typography variant="h2" fontWeight="900" color={scoreColor} sx={{ lineHeight: 1 }}>{score}</Typography>
                          <Typography variant="caption" color={colors.grey[400]} fontWeight={600}>/ 100</Typography>
                        </Box>
                      </Box>
                      <Typography variant="subtitle1" color={colors.grey[100]} fontWeight={700} letterSpacing={1}>Health Score</Typography>
                      <Typography variant="caption" color={colors.grey[400]}>Overall meter condition</Typography>
                    </Box>

                    {/* Status indicators below gauge */}
                    <Box mt={2} display="flex" gap={1}>
                      {[
                        { label: "Mains", on: healthData.mains_state, icon: <PowerSettingsNewOutlined sx={{ fontSize: 16 }} /> },
                        { label: "Geyser", on: healthData.geyser_state, icon: <HotTub sx={{ fontSize: 16 }} /> },
                      ].map((s) => (
                        <Box key={s.label} sx={{
                          flex: 1, borderRadius: 2, p: 1.5, textAlign: "center",
                          backgroundColor: s.on ? "rgba(0,230,118,0.1)" : "rgba(255,23,68,0.1)",
                          border: `1px solid ${s.on ? "rgba(0,230,118,0.4)" : "rgba(255,23,68,0.4)"}`,
                        }}>
                          <Box display="flex" alignItems="center" justifyContent="center" gap={0.5}>
                            <Box sx={{ color: s.on ? "#00e676" : "#ff1744" }}>{s.icon}</Box>
                            <Typography variant="caption" color={colors.grey[300]} fontWeight={600}>{s.label}</Typography>
                          </Box>
                          <Typography variant="subtitle2" fontWeight="bold" color={s.on ? "#00e676" : "#ff1744"} mt={0.5}>{s.on ? "ON" : "OFF"}</Typography>
                        </Box>
                      ))}
                    </Box>
                  </Grid>

                  {/* Power readings + Error counters */}
                  <Grid item xs={12} md={8}>
                    <Typography variant="overline" color={colors.grey[400]} fontWeight={700} letterSpacing={2} mb={1} display="block">Live Readings</Typography>
                    <Grid container spacing={1.5}>
                      {[
                        { label: "Voltage", value: healthData.voltage, unit: "V", color: "#00e676", bg: "rgba(0,230,118,0.08)", icon: <BoltOutlined sx={{ fontSize: 20 }} /> },
                        { label: "Current", value: healthData.current_a, unit: "A", color: "#768fff", bg: "rgba(118,143,255,0.08)", icon: <ElectricalServicesOutlined sx={{ fontSize: 20 }} /> },
                        { label: "Power", value: healthData.active_power, unit: "W", color: "#ffab00", bg: "rgba(255,171,0,0.08)", icon: <PowerOutlined sx={{ fontSize: 20 }} /> },
                        { label: "Temperature", value: healthData.temperature, unit: "°C", color: "#ff6e40", bg: "rgba(255,110,64,0.08)", icon: <ThermostatOutlined sx={{ fontSize: 20 }} /> },
                        { label: "Frequency", value: healthData.frequency, unit: "Hz", color: "#40c4ff", bg: "rgba(64,196,255,0.08)", icon: <GraphicEqOutlined sx={{ fontSize: 20 }} /> },
                        { label: "Power Factor", value: healthData.power_factor, unit: "", color: "#ea80fc", bg: "rgba(234,128,252,0.08)", icon: <SpeedOutlined sx={{ fontSize: 20 }} /> },
                      ].map((stat) => (
                        <Grid item xs={6} sm={4} key={stat.label}>
                          <Box sx={{
                            background: `linear-gradient(135deg, ${stat.bg} 0%, ${colors.primary[500]} 100%)`,
                            borderRadius: 2, p: 2,
                            border: `1px solid ${stat.color}30`,
                            transition: "all 0.2s ease",
                            "&:hover": { border: `1px solid ${stat.color}60`, transform: "translateY(-2px)" },
                          }}>
                            <Box display="flex" alignItems="center" gap={1} mb={1}>
                              <Box sx={{ color: stat.color, opacity: 0.7 }}>{stat.icon}</Box>
                              <Typography variant="caption" color={colors.grey[400]} fontWeight={600}>{stat.label}</Typography>
                            </Box>
                            <Typography variant="h5" fontWeight="800" color={stat.color}>
                              {stat.value != null ? stat.value : "-"}
                              {stat.value != null && stat.unit && <Typography component="span" variant="body2" color={colors.grey[400]} ml={0.5}>{stat.unit}</Typography>}
                            </Typography>
                          </Box>
                        </Grid>
                      ))}
                    </Grid>

                    {/* Error counters */}
                    <Typography variant="overline" color={colors.grey[400]} fontWeight={700} letterSpacing={2} mt={2.5} mb={1} display="block">Diagnostics</Typography>
                    <Grid container spacing={1.5}>
                      {[
                        { label: "UART Errors", value: healthData.uart_errors, color: "#ff1744", bg: "rgba(255,23,68,0.06)" },
                        { label: "Relay Mismatches", value: healthData.relay_mismatches, color: "#ffab00", bg: "rgba(255,171,0,0.06)" },
                        { label: "Power Anomalies", value: healthData.power_anomalies, color: "#ea80fc", bg: "rgba(234,128,252,0.06)" },
                      ].map((err) => {
                        const hasError = (err.value ?? 0) > 0;
                        return (
                          <Grid item xs={4} key={err.label}>
                            <Box sx={{
                              background: hasError ? err.bg : colors.primary[500],
                              borderRadius: 2, p: 2, textAlign: "center",
                              border: `1px solid ${hasError ? `${err.color}50` : colors.primary[600]}`,
                              position: "relative", overflow: "hidden",
                            }}>
                              {hasError && <Box sx={{ position: "absolute", top: 0, left: 0, right: 0, height: 3, backgroundColor: err.color, opacity: 0.8 }} />}
                              <Typography variant="caption" color={colors.grey[400]} fontWeight={600}>{err.label}</Typography>
                              <Typography variant="h4" fontWeight="900" color={hasError ? err.color : colors.grey[500]}>{err.value ?? 0}</Typography>
                            </Box>
                          </Grid>
                        );
                      })}
                    </Grid>
                  </Grid>
                </Grid>

                {/* Health trend chart */}
                {healthHistory.length > 1 && (
                  <Box mt={3} sx={{
                    background: `linear-gradient(145deg, ${colors.primary[400]} 0%, ${colors.primary[500]} 100%)`,
                    borderRadius: 3, p: 3,
                    border: `1px solid ${colors.primary[600]}`,
                  }}>
                    <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
                      <Box display="flex" alignItems="center" gap={1}>
                        <BarChartOutlined sx={{ color: "#00e676", fontSize: 20 }} />
                        <Typography variant="subtitle1" color={colors.grey[100]} fontWeight={700}>Health Score Trend</Typography>
                      </Box>
                      <Chip label={`${healthHistory.length} readings`} size="small" sx={{ backgroundColor: "rgba(0,230,118,0.1)", color: "#00e676", fontWeight: 600, fontSize: 11 }} />
                    </Box>
                    <ResponsiveContainer width="100%" height={220}>
                      <AreaChart data={healthHistory.slice().reverse().map((h) => ({ time: new Date(h.created_at).toLocaleDateString("en-ZA", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }), score: h.health_score }))}>
                        <defs>
                          <linearGradient id="healthGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#00e676" stopOpacity={0.3} />
                            <stop offset="100%" stopColor="#00e676" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={colors.primary[600]} opacity={0.5} />
                        <XAxis dataKey="time" tick={{ fill: colors.grey[400], fontSize: 10 }} axisLine={{ stroke: colors.primary[600] }} />
                        <YAxis domain={[0, 100]} tick={{ fill: colors.grey[400], fontSize: 10 }} axisLine={{ stroke: colors.primary[600] }} />
                        <RechartsTooltip contentStyle={{ backgroundColor: colors.primary[400], border: `1px solid ${colors.primary[600]}`, borderRadius: 8, color: colors.grey[100] }} />
                        <Area type="monotone" dataKey="score" stroke="#00e676" strokeWidth={2.5} fill="url(#healthGradient)" dot={false} activeDot={{ r: 5, fill: "#00e676", stroke: colors.primary[400], strokeWidth: 2 }} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </Box>
                )}

                {healthData.created_at && (
                  <Box mt={2} display="flex" alignItems="center" gap={1}>
                    <Box sx={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: "#00e676" }} />
                    <Typography variant="caption" color={colors.grey[400]}>
                      Last updated: {new Date(healthData.created_at).toLocaleString("en-ZA")}
                    </Typography>
                  </Box>
                )}
              </Box>
            );
          })() : !healthLoading && (
            <Box sx={{ textAlign: "center", py: 8 }}>
              <FavoriteBorderOutlined sx={{ fontSize: 48, color: colors.grey[600], mb: 2 }} />
              <Typography color={colors.grey[400]}>
                No health data received yet. The meter sends health reports every hour via SIM800.
              </Typography>
            </Box>
          )}
        </Box>
      )}

      {/* ================================================================ */}
      {/* TAB 2: Relay Events                                              */}
      {/* ================================================================ */}
      {tab === 2 && (() => {
        const REASON_COLORS = ["#868dfb","#4cceac","#f44336","#ff9800","#2196f3","#ab47bc","#78909c","#e91e63","#ff5722"];
        const REASON_LABELS = ["Unknown","Manual Control","Credit Expired","Power Limit","Scheduled","Remote Command","System Startup","Tamper Detected","Overcurrent"];
        const fmtTime = (ts) => ts ? new Date(ts).toLocaleString("en-ZA", { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "-";

        // Pie chart data from summary (supports multiple API response formats)
        const pieData = relaySummary?.byReason ? relaySummary.byReason :
          (relaySummary?.reasons || relaySummary?.summary) ? (relaySummary.reasons || relaySummary.summary).map(s => ({
            name: s.reason_text || s.reason_name || REASON_LABELS[s.reason_code] || "Unknown",
            value: s.count || s.event_count || 0,
          })) : [];

        return (
          <Box>
            {/* Header */}
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2} flexWrap="wrap" gap={1}>
              <Box display="flex" alignItems="center" gap={1}>
                <SwapVertOutlined sx={{ color: "#4cceac", fontSize: 28 }} />
                <Typography variant="h5" fontWeight="bold" color={colors.grey[100]}>Relay Event Log</Typography>
                {relayTotal > 0 && <Chip label={`${relayTotal} events`} size="small" sx={{ backgroundColor: colors.primary[500], color: colors.grey[100] }} />}
              </Box>
              <Box display="flex" gap={1} flexWrap="wrap">
                <ToggleButtonGroup size="small" value={relayFilter} exclusive onChange={(_, v) => { setRelayFilter(v === null ? "" : v); setRelayPage(0); }}
                  sx={{ "& .MuiToggleButton-root": { color: colors.grey[300], borderColor: colors.primary[600], textTransform: "none", "&.Mui-selected": { backgroundColor: colors.primary[500], color: colors.greenAccent[500] } } }}>
                  <ToggleButton value="">All</ToggleButton>
                  <ToggleButton value="0"><PowerOutlined sx={{ fontSize: 14, mr: 0.5 }} />Mains</ToggleButton>
                  <ToggleButton value="1"><HotTub sx={{ fontSize: 14, mr: 0.5 }} />Geyser</ToggleButton>
                </ToggleButtonGroup>
                <ToggleButtonGroup size="small" value={relayTypeFilter} exclusive onChange={(_, v) => { setRelayTypeFilter(v === null ? "" : v); setRelayPage(0); }}
                  sx={{ "& .MuiToggleButton-root": { color: colors.grey[300], borderColor: colors.primary[600], textTransform: "none", "&.Mui-selected": { backgroundColor: colors.primary[500], color: colors.greenAccent[500] } } }}>
                  <ToggleButton value="">All</ToggleButton>
                  <ToggleButton value="0"><SwapVertOutlined sx={{ fontSize: 14, mr: 0.5 }} />State</ToggleButton>
                  <ToggleButton value="1"><TuneOutlined sx={{ fontSize: 14, mr: 0.5 }} />Control</ToggleButton>
                </ToggleButtonGroup>
              </Box>
            </Box>

            {relayLoading && <LinearProgress sx={{ mb: 1 }} />}

            {/* Engineering-style events table */}
            <TableContainer sx={{ backgroundColor: colors.primary[500], borderRadius: 1, border: `1px solid ${colors.primary[600]}`, "& .MuiTableCell-root": { fontFamily: "'Source Code Pro', 'Roboto Mono', monospace", py: 0.75, px: 1.5 } }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ backgroundColor: "rgba(0,0,0,0.3)" }}>
                    {["#", "TIMESTAMP", "RELAY", "EVENT", "STATE", "REASON CODE", "DESCRIPTION"].map((h) => (
                      <TableCell key={h} sx={{ color: colors.grey[400], fontWeight: 700, fontSize: 10, letterSpacing: "0.08em", borderBottom: `2px solid ${colors.primary[600]}`, textTransform: "uppercase" }}>{h}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {relayEvents.length === 0 && !relayLoading ? (
                    <TableRow><TableCell colSpan={7} align="center"><Typography color={colors.grey[500]} py={3} fontFamily="monospace" fontSize={12}>-- NO RELAY EVENTS RECORDED --</Typography></TableCell></TableRow>
                  ) : relayEvents.map((evt, i) => {
                    const isMains = Number(evt.relay_index) === 0;
                    const isState = Number(evt.entry_type) === 0;
                    const stateVal = isState ? Number(evt.state) : Number(evt.control);
                    const stateLabel = isState ? (stateVal ? "ON" : "OFF") : (stateVal ? "ENABLED" : "DISABLED");
                    const stateColor = stateVal ? "#4cceac" : "#f44336";
                    return (
                    <TableRow key={evt.id || i} sx={{
                      "&:hover": { backgroundColor: "rgba(76,206,172,0.06)" },
                      "& td": { borderBottom: `1px solid rgba(255,255,255,0.05)` },
                      borderLeft: `3px solid ${isMains ? "#4cceac" : "#f4a261"}`,
                    }}>
                      <TableCell sx={{ color: colors.grey[500], fontSize: 10, width: 30 }}>{evt.id || (relayPage * relayRowsPerPage + i + 1)}</TableCell>
                      <TableCell sx={{ color: colors.grey[200], fontSize: 11, whiteSpace: "nowrap" }}>{fmtTime(evt.meter_timestamp || evt.received_at)}</TableCell>
                      <TableCell sx={{ fontSize: 11, fontWeight: 600, color: isMains ? "#4cceac" : "#f4a261" }}>{isMains ? "MAINS" : "GEYSER"}</TableCell>
                      <TableCell sx={{ fontSize: 11, color: colors.grey[300] }}>{isState ? "STATE" : "CTRL"}</TableCell>
                      <TableCell>
                        <Box component="span" sx={{ color: stateColor, fontWeight: 700, fontSize: 11, display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                          <Box sx={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: stateColor, display: "inline-block" }} />
                          {stateLabel}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ color: colors.grey[400], fontSize: 11 }}>{evt.reason_name || REASON_LABELS[evt.reason_code] || `0x${(Number(evt.reason_code) || 0).toString(16).padStart(2, "0").toUpperCase()}`}</TableCell>
                      <TableCell sx={{ color: colors.grey[300], fontSize: 11, maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{evt.reason_text || "-"}</TableCell>
                    </TableRow>);
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            {relayTotal > 0 && (
              <TablePagination component="div" count={relayTotal} page={relayPage} onPageChange={(_, p) => setRelayPage(p)}
                rowsPerPage={relayRowsPerPage} onRowsPerPageChange={(e) => { setRelayRowsPerPage(parseInt(e.target.value, 10)); setRelayPage(0); }}
                rowsPerPageOptions={[10, 25, 50, 100]} sx={{ color: colors.grey[100] }} />
            )}
          </Box>
        );
      })()}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* TAB 11: Net Metering                                              */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {tab === 6 && <NetMeteringTab drn={drn} />}

      {/* ---- Confirmation Dialog ---- */}
      <Dialog
        open={confirmDialog.open}
        onClose={() =>
          setConfirmDialog({ open: false, type: "", action: "" })
        }
        PaperProps={{
          sx: {
            backgroundColor: colors.primary[400],
            color: colors.grey[100],
          },
        }}
      >
        <DialogTitle>
          {confirmDialog.type?.startsWith("config_")
            ? `Confirm ${confirmDialog.action === "reset_ble" ? "Reset BLE PIN" : confirmDialog.action === "clear_auth" ? "Clear Authorized Numbers" : confirmDialog.action === "calibrate_auto" ? "Auto-Calibration" : confirmDialog.action === "clear_tamper" ? "Clear Tamper" : "Restart Meter"}`
            : `Confirm ${confirmDialog.type?.replace("_state", "").replace("mains", "Mains").replace("heater", "Heater")} ${confirmDialog.action === "enable" ? "Enable" : confirmDialog.action === "disable" ? "Disable" : confirmDialog.action === "on" ? "Turn ON" : "Turn OFF"}`
          }
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[100] }}>
            {confirmDialog.type?.startsWith("config_") ? (
              <>
                Are you sure you want to{" "}
                <strong>
                  {confirmDialog.action === "reset_ble" ? "reset the BLE PIN to default"
                    : confirmDialog.action === "clear_auth" ? "clear all authorized numbers"
                    : confirmDialog.action === "restart_meter" ? "restart the meter"
                    : confirmDialog.action === "sleep_on" ? "put the meter into deep sleep mode"
                    : confirmDialog.action === "set_base_url" ? `update the base URL to "${configBaseUrl}"`
                    : confirmDialog.action === "calibrate_auto" ? "start auto-calibration on this meter"
                    : confirmDialog.action}
                </strong>{" "}
                for meter <strong>{drn}</strong>?
                {confirmDialog.action === "restart_meter" && (
                  <>
                    <br /><br />
                    This will cause the meter to reboot. It may be temporarily offline.
                  </>
                )}
                {confirmDialog.action === "sleep_on" && (
                  <>
                    <br /><br />
                    The meter will enter deep sleep mode. It will stop responding until a wake-up command is sent.
                  </>
                )}
                {confirmDialog.action === "set_base_url" && (
                  <>
                    <br /><br />
                    WARNING: Setting an incorrect URL will prevent the meter from communicating with the server.
                  </>
                )}
                {(confirmDialog.action === "reset_ble" || confirmDialog.action === "clear_auth" || confirmDialog.action === "restart_meter") && (
                  <FormControl fullWidth size="small" sx={{ mt: 2.5 }}>
                    <InputLabel sx={{ color: colors.grey[400] }}>Reason</InputLabel>
                    <Select
                      value={deviceActionReason}
                      onChange={(e) => setDeviceActionReason(e.target.value)}
                      label="Reason"
                    >
                      {DEVICE_ACTION_REASONS.map((r) => (
                        <MenuItem key={r} value={r}>
                          {r}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                )}
              </>
            ) : (
              <>
                Are you sure you want to{" "}
                <strong>
                  {confirmDialog.action === "enable" ? "enable" : confirmDialog.action === "disable" ? "disable" : confirmDialog.action === "on" ? "turn ON" : "turn OFF"}
                </strong>{" "}
                the{" "}
                <strong>
                  {confirmDialog.type?.includes("mains") ? "mains relay" : "heater relay"}
                </strong>{" "}
                for meter <strong>{drn}</strong>?
                <br />
                <br />
                Reason:{" "}
                <strong>
                  {confirmDialog.type?.includes("mains") ? mainsReason : heaterReason}
                </strong>
              </>
            )}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() =>
              setConfirmDialog({ open: false, type: "", action: "" })
            }
            sx={{ color: colors.grey[400], textTransform: "none" }}
          >
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (confirmDialog.type?.startsWith("config_")) {
                const action = confirmDialog.action;
                setConfirmDialog({ open: false, type: "", action: "" });
                if (action === "set_base_url") {
                  handleConfigAction(action, { url: configBaseUrl });
                } else if (action === "reset_ble" || action === "clear_auth" || action === "restart_meter") {
                  handleConfigAction(action, { reason: deviceActionReason });
                } else {
                  handleConfigAction(action);
                }
              } else {
                handleConfirmLoadControl();
              }
            }}
            variant="contained"
            sx={{
              backgroundColor:
                confirmDialog.action === "enable" || confirmDialog.action === "on" || confirmDialog.action === "reset_ble" || confirmDialog.action === "clear_auth" || confirmDialog.action?.startsWith("calibrate")
                  ? colors.greenAccent[700]
                  : "#db4f4a",
              "&:hover": {
                backgroundColor:
                  confirmDialog.action === "enable" || confirmDialog.action === "on" || confirmDialog.action === "reset_ble" || confirmDialog.action === "clear_auth"
                    ? colors.greenAccent[600]
                    : "#c0413c",
              },
              textTransform: "none",
            }}
          >
            Confirm
          </Button>
        </DialogActions>
      </Dialog>

      {/* ---- Snackbar ---- */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
          severity={snackbar.severity}
          variant="filled"
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
