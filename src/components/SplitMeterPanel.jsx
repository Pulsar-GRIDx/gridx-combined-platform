import { useEffect, useState, useCallback } from "react";
import { Box, Typography, Chip, useTheme, IconButton, Tooltip, Button, Divider } from "@mui/material";
import {
  HomeOutlined, ElectricMeterOutlined, SettingsInputAntennaOutlined, SignalCellularAlt,
  SignalCellularOff, RefreshOutlined, VerifiedUserOutlined, GppMaybeOutlined, BoltOutlined, ListAltOutlined,
} from "@mui/icons-material";
import { tokens } from "../theme";
import { splitMeterAPI } from "../services/api";

/*
 * Split meter: Indoor Unit (display, keypad, certified STS decoder, SIM800C GSM)
 * + Outdoor Unit (metering, credit register, mains relay), linked by
 * authenticated PLC. Data: GET /cb/split-meter/:drn (reported by the Indoor
 * Unit over GPRS). Renders nothing for meters without a split-meter record.
 */
const ago = (s) => {
  if (s === null || s === undefined) return "never";
  if (s < 90) return `${s} s ago`;
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 172800) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};
const fmtTime = (t) => (t ? new Date(t).toLocaleString() : "—");
const val = (v, unit = "") => (v === null || v === undefined || v === "" ? "—" : `${v}${unit}`);

export default function SplitMeterPanel({ drn }) {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const [data, setData] = useState(null);
  const [events, setEvents] = useState([]);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const load = useCallback(async () => {
    try {
      const r = await splitMeterAPI.get(drn);
      setData(r?.data || null);
      setMissing(!r?.data);
      const e = await splitMeterAPI.events(drn, 15).catch(() => null);
      setEvents(e?.data || []);
      setErr(null);
    } catch (e) {
      if (/no split-meter record/i.test(String(e.message || ""))) setMissing(true);
      else setErr(e.message);
    }
  }, [drn]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const classify = async (meterClass) => {
    setBusy(true);
    try { await splitMeterAPI.classify(drn, meterClass); await load(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  if (missing || (!data && !err)) return null;
  if (!data) return <Typography color={colors.redAccent[400]} mb={2}>Split-meter status unavailable: {err}</Typography>;

  const ok = colors.greenAccent[400], bad = colors.redAccent[400], warn = colors.yellowAccent ? colors.yellowAccent[400] : "#e0a030";
  const pill = (label, good, title) => (
    <Tooltip title={title || ""}>
      <Chip size="small" label={label} sx={{
        fontWeight: 700, fontSize: "11px", color: good === null ? colors.grey[300] : good ? ok : bad,
        border: `1px solid ${good === null ? colors.grey[500] : good ? ok : bad}66`, backgroundColor: "transparent",
      }} />
    </Tooltip>
  );
  const row = (k, v) => (
    <Box display="flex" justifyContent="space-between" gap={2} py="3px" key={k}>
      <Typography variant="body2" color={colors.grey[400]}>{k}</Typography>
      <Typography variant="body2" color={colors.grey[100]} fontFamily="monospace" textAlign="right">{v}</Typography>
    </Box>
  );
  const card = (icon, title, status, rows) => (
    <Box backgroundColor={colors.primary[400]} borderRadius="6px" p={2} flex="1 1 260px" minWidth="260px">
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
        <Box display="flex" alignItems="center" gap={1}>{icon}<Typography variant="h6" fontWeight={700} color={colors.grey[100]}>{title}</Typography></Box>
        {status}
      </Box>
      <Divider sx={{ mb: 1, borderColor: colors.grey[700] }} />
      {rows}
    </Box>
  );

  const { indoor, outdoor, plc, gsm, credit, metering } = data;
  const isSplit = data.meterClass === "SPLIT";

  return (
    <Box mb={3} p={2} borderRadius="8px" sx={{ border: `2px solid ${isSplit ? "#e08a2e" : colors.grey[600]}` }}>
      <Box display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1} mb={2}>
        <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
          <Chip label={isSplit ? "SPLIT METER" : "STANDARD METER"} sx={{ fontWeight: 800, letterSpacing: "1px",
            backgroundColor: isSplit ? "#e08a2e" : colors.grey[700], color: "#fff" }} />
          <Chip size="small" icon={data.identityVerified ? <VerifiedUserOutlined /> : <GppMaybeOutlined />}
            label={data.identityVerified ? "identity verified" : "identity NOT verified"}
            sx={{ color: data.identityVerified ? ok : warn, "& .MuiChip-icon": { color: "inherit" } }} variant="outlined" />
          {data.provisioned === false && <Chip size="small" label="not commissioned" sx={{ color: warn }} variant="outlined" />}
          {data.connectivity && (
            <Tooltip title={`${data.connectivity.reason}. Heartbeat timeout ${Math.round(data.connectivity.heartbeatTimeoutS / 60)} min.`}>
              <Chip size="small" label={data.connectivity.label.toUpperCase()} sx={{ fontWeight: 800,
                color: "#fff", backgroundColor: data.connectivity.status === "ONLINE" ? ok
                  : ["PLC_DISCONNECTED", "GSM_DISCONNECTED", "CLOUD_CONNECTION_LOST"].includes(data.connectivity.status) ? "#d39e00"
                  : data.connectivity.status === "UNKNOWN" ? colors.grey[500] : bad }} />
            </Tooltip>
          )}
          <Typography variant="body2" color={colors.grey[300]}>
            Last communication: <b>{ago(data.lastCommunicationAgeS)}</b> ({fmtTime(data.lastCommunication)}) · {data.reportCount} reports
          </Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1}>
          <Button size="small" disabled={busy} onClick={() => classify(isSplit ? "STANDARD" : "SPLIT")} sx={{ color: colors.grey[300], textTransform: "none" }}>
            Classify as {isSplit ? "standard" : "split"}
          </Button>
          <Tooltip title="Refresh"><IconButton onClick={load} size="small"><RefreshOutlined /></IconButton></Tooltip>
        </Box>
      </Box>
      {data.classifiedBy && <Typography variant="caption" color={colors.grey[400]} display="block" mb={1}>Classified by {data.classifiedBy} on {fmtTime(data.classifiedAt)}</Typography>}
      {!data.identityVerified && (
        <Typography variant="caption" color={warn} display="block" mb={1}>
          The meter reports without a verified meter token. Register it in the Maintenance app (opens the key-pinning window) to verify its identity.
        </Typography>
      )}

      <Box display="flex" gap={2} flexWrap="wrap" mb={2}>
        {card(<HomeOutlined sx={{ color: colors.blueAccent[400] }} />, "Indoor Unit", pill(indoor.online ? "ONLINE" : "OFFLINE", indoor.online, "Reports over GPRS every 10 minutes"), [
          row("Serial", val(indoor.serial)), row("Device ID", val(indoor.deviceId)), row("Firmware", val(indoor.firmware)),
          row("Hardware", val(indoor.hardware)), row("Uptime", indoor.uptimeS != null ? ago(indoor.uptimeS).replace(" ago", "") : "—"),
          row("Last seen", fmtTime(indoor.lastSeen)),
        ])}
        {card(<ElectricMeterOutlined sx={{ color: colors.greenAccent[400] }} />, "Outdoor Unit", pill(outdoor.online ? "LINKED" : "NO LINK", outdoor.online, "Reached through the Indoor Unit over PLC"), [
          row("Serial", val(outdoor.serial)), row("Device ID", val(outdoor.deviceId)), row("Firmware", val(outdoor.firmware)),
          row("Hardware", val(outdoor.hardware)), row("Data source", val(outdoor.dataSource)),
          row("Last data", outdoor.lastReport ? `${ago(outdoor.lastReportAgeS)}` : "—"),
        ])}
        {card(<SettingsInputAntennaOutlined sx={{ color: "#e08a2e" }} />, "PLC link", pill(plc.sessionUp ? "SESSION UP" : "DOWN", plc.sessionUp, "Authenticated, encrypted Indoor-Outdoor session"), [
          row("State", val(plc.state)), row("Paired", plc.paired == null ? "—" : plc.paired ? `yes (pair ${val(plc.pairId)})` : "NO"),
          row("Mains PLC TX", plc.mainsTxEnabled == null ? "—" : plc.mainsTxEnabled ? "enabled" : "DISABLED"),
          row("Sessions / losses", `${val(plc.sessions)} / ${val(plc.losses)}`),
          row("Last PLC frame", plc.lastRxS == null || plc.lastRxS < 0 ? "—" : `${plc.lastRxS} s before report`),
        ])}
        {card(gsm.registered ? <SignalCellularAlt sx={{ color: ok }} /> : <SignalCellularOff sx={{ color: bad }} />, "GSM / SIM", pill(gsm.registered ? (gsm.roaming ? "ROAMING" : "REGISTERED") : "NOT REGISTERED", gsm.registered), [
          row("Modem state", val(gsm.state)), row("SIM", val(gsm.simState)), row("Operator", val(gsm.operator)),
          row("Signal", gsm.csq == null ? "—" : `CSQ ${gsm.csq}${gsm.signalDbm != null ? ` (${gsm.signalDbm} dBm)` : ""}`),
          row("GPRS", gsm.gprs == null ? "—" : gsm.gprs ? "attached" : "no"), row("ICCID", val(gsm.iccid)), row("IMEI", val(gsm.imei)),
          row("SIM number", val(gsm.simPhone)),
        ])}
        {card(<BoltOutlined sx={{ color: colors.greenAccent[400] }} />, "Credit & status", pill(credit.valid ? "VALID" : "UNKNOWN", credit.valid ? true : null, "Credit register of the Outdoor Unit"), [
          row("Credit", credit.kwh == null ? "—" : `${credit.kwh.toFixed(3)} kWh`), row("Credit age", credit.ageS == null || credit.ageS < 0 ? "—" : ago(credit.ageS)),
          row("Mains relay", metering.loadOn == null ? "—" : metering.loadOn ? "CONNECTED" : "DISCONNECTED"),
          row("Meter state", val(metering.meterState)), row("Prepaid state", val(metering.prepaidState)),
          row("Voltage / current", `${val(metering.voltage, " V")} / ${val(metering.currentA, " A")}`), row("Power", val(metering.powerW, " W")),
          row("Energy register", val(metering.energyKwh, " kWh")),
          row("Last token", data.lastToken ? `${data.lastToken.result} (${data.lastToken.channel || "?"})` : "—"),
        ])}
      </Box>

      <Box backgroundColor={colors.primary[400]} borderRadius="6px" p={2}>
        <Box display="flex" alignItems="center" gap={1} mb={1}>
          <ListAltOutlined sx={{ color: colors.grey[300] }} />
          <Typography variant="h6" fontWeight={700} color={colors.grey[100]}>Communication log</Typography>
        </Box>
        {events.length === 0 && <Typography variant="body2" color={colors.grey[400]}>No events yet.</Typography>}
        {events.map((e) => (
          <Box key={e.id} display="flex" gap={2} py="2px">
            <Typography variant="body2" color={colors.grey[400]} minWidth="170px" fontFamily="monospace">{fmtTime(e.at)}</Typography>
            <Typography variant="body2" color="#e08a2e" minWidth="110px" fontFamily="monospace">{e.type}</Typography>
            <Typography variant="body2" color={colors.grey[100]}>{e.detail}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
