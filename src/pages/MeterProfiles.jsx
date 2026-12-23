import { useState, useEffect, useMemo } from "react";
import {
  Box,
  Typography,
  useTheme,
  Chip,
  IconButton,
  Tooltip,
  LinearProgress,
  Alert,
} from "@mui/material";
import { DataGrid, GridToolbar } from "@mui/x-data-grid";
import { tokens } from "../theme";
import {
  ElectricMeterOutlined,
  SignalCellularAlt,
  SignalCellularOff,
  ShieldOutlined,
  GppBadOutlined,
  BoltOutlined,
  Visibility,
  LocationOn,
  PersonOutlined,
  AccessTime,
  SecurityOutlined,
  CancelOutlined,
  AppRegistrationOutlined,
  PhoneAndroidOutlined,
  HowToRegOutlined,
  AssignmentTurnedInOutlined,
  RefreshOutlined,
} from "@mui/icons-material";
import { Link, useNavigate } from "react-router-dom";
import Header from "../components/Header";
import { meterConfigAPI } from "../services/api";

export default function MeterProfiles() {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const navigate = useNavigate();

  const [meters, setMeters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchMeters = async () => {
      try {
        const res = await meterConfigAPI.getMeterProfiles();
        if (res?.data) {
          setMeters(res.data);
        }
      } catch (err) {
        setError("Failed to load meter profiles: " + err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchMeters();
  }, []);

  const stats = useMemo(() => {
    const total = meters.length;
    const online = meters.filter((m) => m.status === "Online").length;
    const offline = total - online;
    const tampered = meters.filter((m) => m.security === "Tampered").length;
    const secure = total - tampered;
    const totalKwh = meters.reduce((sum, m) => sum + parseFloat(m.kWh || 0), 0);
    const commissioned = meters.filter((m) => m.commissioned === 1).length;
    const appUsers = meters.filter((m) => m.hasAppUser === 1).length;
    return { total, online, offline, tampered, secure, totalKwh, commissioned, appUsers };
  }, [meters]);

  const fmt = (n) => Number(n || 0).toLocaleString();

  const columns = [
    {
      field: "drn",
      headerName: "DRN",
      flex: 0.14,
      minWidth: 140,
      renderCell: ({ value }) => (
        <Box
          component={Link}
          to={`/meter/${value}`}
          sx={{
            textDecoration: "none",
            color: colors.greenAccent[400],
            fontWeight: 700,
            fontFamily: "'Source Sans 3', monospace",
            fontSize: "13px",
            letterSpacing: "0.5px",
            display: "flex",
            alignItems: "center",
            gap: 1,
            py: "4px",
            px: "6px",
            borderRadius: "4px",
            transition: "all 0.2s",
            "&:hover": {
              backgroundColor: colors.greenAccent[900],
              color: colors.greenAccent[300],
            },
          }}
        >
          <ElectricMeterOutlined sx={{ fontSize: 16, opacity: 0.7 }} />
          {value}
        </Box>
      ),
    },
    {
      field: "meterClass",
      headerName: "Type",
      flex: 0.1,
      minWidth: 120,
      renderCell: ({ value, row }) => {
        const split = value === "SPLIT";
        return (
          <Tooltip title={split ? `Split meter: Indoor + Outdoor unit linked by PLC${row.provisioned === false ? " (reporting, not commissioned)" : ""}` : "Standard meter"}>
            <Chip
              label={split ? (row.provisioned === false ? "SPLIT · NEW" : "SPLIT METER") : "STANDARD"}
              size="small"
              sx={{
                fontWeight: 700,
                fontSize: "11px",
                letterSpacing: "0.5px",
                backgroundColor: split ? "#e08a2e22" : "transparent",
                color: split ? "#e08a2e" : colors.grey[300],
                border: `1px solid ${split ? "#e08a2e" : colors.grey[600]}66`,
              }}
            />
          </Tooltip>
        );
      },
    },
    {
      field: "customerName",
      headerName: "Customer",
      flex: 0.14,
      minWidth: 130,
      renderCell: ({ value }) => (
        <Box display="flex" alignItems="center" gap={1}>
          <PersonOutlined sx={{ color: colors.blueAccent[400], fontSize: 16 }} />
          <Typography variant="body2" fontWeight={500} color={colors.grey[100]}>
            {value}
          </Typography>
        </Box>
      ),
    },
    {
      field: "location",
      headerName: "Location",
      flex: 0.18,
      minWidth: 160,
      renderCell: ({ value }) => (
        <Box display="flex" alignItems="center" gap={1}>
          <LocationOn sx={{ color: colors.blueAccent[400], fontSize: 16 }} />
          <Typography variant="body2" color={colors.grey[200]} noWrap>
            {value}
          </Typography>
        </Box>
      ),
    },
    {
      field: "status",
      headerName: "Status",
      flex: 0.09,
      minWidth: 100,
      renderCell: ({ value }) => {
        const isOnline = value === "Online";
        // split meters report finer, telemetry-based states (see splitMeterService.connectivity)
        const warn = ["PLC Disconnected", "GSM Disconnected", "Cloud Connection Lost"].includes(value);
        const unknown = value === "No Recent Telemetry";
        const tone = isOnline ? colors.greenAccent[500] : warn ? "#f2b705" : unknown ? colors.grey[400] : colors.redAccent[500];
        const text = isOnline ? colors.greenAccent[400] : warn ? "#d39e00" : unknown ? colors.grey[300] : colors.redAccent[400];
        return (
          <Chip
            icon={isOnline ? <SignalCellularAlt /> : <SignalCellularOff />}
            label={value}
            size="small"
            sx={{
              backgroundColor: `${tone}22`,
              color: text,
              border: `1px solid ${tone}44`,
              fontWeight: 600,
              fontSize: "12px",
              "& .MuiChip-icon": {
                color: "inherit",
                fontSize: 14,
              },
            }}
          />
        );
      },
    },
    {
      field: "security",
      headerName: "Security",
      flex: 0.1,
      minWidth: 110,
      renderCell: ({ value }) => {
        const isSecure = value === "Secure";
        return (
          <Chip
            icon={isSecure ? <ShieldOutlined /> : <GppBadOutlined />}
            label={value}
            size="small"
            sx={{
              backgroundColor: isSecure
                ? `${colors.greenAccent[500]}18`
                : `${colors.redAccent[500]}30`,
              color: isSecure ? colors.greenAccent[400] : colors.redAccent[300],
              border: `1px solid ${isSecure ? colors.greenAccent[600] : colors.redAccent[400]}55`,
              fontWeight: 600,
              fontSize: "12px",
              "& .MuiChip-icon": {
                color: "inherit",
                fontSize: 14,
              },
            }}
          />
        );
      },
    },
    {
      field: "commissioned",
      headerName: "Commissioned",
      flex: 0.09,
      minWidth: 100,
      renderCell: ({ row }) => {
        const done = row.commissioned === 1;
        const label = done ? row.commissionStatus : "No";
        const isPass = row.commissionStatus === "Passed";
        return (
          <Chip
            icon={done ? <AssignmentTurnedInOutlined /> : <CancelOutlined />}
            label={label}
            size="small"
            sx={{
              backgroundColor: done
                ? isPass ? `${colors.greenAccent[500]}22` : `${colors.redAccent[500]}22`
                : `${colors.grey[600]}22`,
              color: done
                ? isPass ? colors.greenAccent[400] : colors.redAccent[400]
                : colors.grey[500],
              border: `1px solid ${done ? (isPass ? colors.greenAccent[500] : colors.redAccent[500]) : colors.grey[600]}44`,
              fontWeight: 600,
              fontSize: "12px",
              "& .MuiChip-icon": { color: "inherit", fontSize: 14 },
            }}
          />
        );
      },
    },
    {
      field: "selfRegistered",
      headerName: "Self-Registered",
      flex: 0.09,
      minWidth: 110,
      renderCell: ({ row }) => {
        const status = (row.registrationStatus || "unregistered").toLowerCase();
        const isActive = status === "active";
        const isPending = status === "pending";
        const isRegistered = isActive || isPending;
        const label = isActive ? "Active" : isPending ? "Pending" : "No";
        return (
          <Chip
            icon={isRegistered ? <AppRegistrationOutlined /> : <CancelOutlined />}
            label={label}
            size="small"
            sx={{
              backgroundColor: isActive
                ? `${colors.greenAccent[500]}22`
                : isPending ? `${colors.blueAccent[500]}22` : `${colors.grey[600]}22`,
              color: isActive
                ? colors.greenAccent[400]
                : isPending ? colors.blueAccent[400] : colors.grey[500],
              border: `1px solid ${isActive ? colors.greenAccent[500] : isPending ? colors.blueAccent[500] : colors.grey[600]}44`,
              fontWeight: 600,
              fontSize: "12px",
              "& .MuiChip-icon": { color: "inherit", fontSize: 14 },
            }}
          />
        );
      },
    },
    {
      field: "hasAppUser",
      headerName: "App User",
      flex: 0.09,
      minWidth: 100,
      renderCell: ({ row }) => {
        const has = row.hasAppUser === 1;
        return (
          <Chip
            icon={has ? <PhoneAndroidOutlined /> : <CancelOutlined />}
            label={has ? row.appUserName || "Yes" : "No"}
            size="small"
            sx={{
              backgroundColor: has ? `${colors.blueAccent[500]}22` : `${colors.grey[600]}22`,
              color: has ? colors.blueAccent[400] : colors.grey[500],
              border: `1px solid ${has ? colors.blueAccent[500] : colors.grey[600]}44`,
              fontWeight: 600,
              fontSize: "12px",
              "& .MuiChip-icon": { color: "inherit", fontSize: 14 },
            }}
          />
        );
      },
    },
    {
      field: "registrationComplete",
      headerName: "Reg. Complete",
      flex: 0.09,
      minWidth: 100,
      renderCell: ({ value }) => {
        const done = value === true;
        return (
          <Chip
            icon={done ? <HowToRegOutlined /> : <CancelOutlined />}
            label={done ? "Complete" : "Incomplete"}
            size="small"
            sx={{
              backgroundColor: done ? `${colors.greenAccent[500]}22` : `${colors.grey[600]}22`,
              color: done ? colors.greenAccent[400] : colors.grey[500],
              border: `1px solid ${done ? colors.greenAccent[500] : colors.grey[600]}44`,
              fontWeight: 600,
              fontSize: "12px",
              "& .MuiChip-icon": { color: "inherit", fontSize: 14 },
            }}
          />
        );
      },
    },
    {
      field: "kWh",
      headerName: "Units (kWh)",
      flex: 0.1,
      minWidth: 110,
      renderCell: ({ value }) => {
        const kwh = parseFloat(value || 0);
        return (
          <Box display="flex" alignItems="center" gap={1}>
            <BoltOutlined
              sx={{
                fontSize: 16,
                color: kwh > 0 ? colors.greenAccent[400] : colors.grey[600],
              }}
            />
            <Typography
              variant="body2"
              fontWeight={600}
              sx={{
                fontFamily: "'Source Sans 3', monospace",
                color: kwh > 0 ? colors.grey[100] : colors.grey[500],
              }}
            >
              {fmt(kwh)}
            </Typography>
          </Box>
        );
      },
    },
    {
      field: "lastEnergyUpdate",
      headerName: "Last Update",
      flex: 0.13,
      minWidth: 130,
      renderCell: ({ value }) => {
        if (!value) {
          return (
            <Typography variant="body2" color={colors.grey[600]}>
              Never
            </Typography>
          );
        }
        const date = new Date(value);
        const now = new Date();
        const diffHrs = (now - date) / (1000 * 60 * 60);
        const isRecent = diffHrs < 24;
        return (
          <Box display="flex" alignItems="center" gap={0.5}>
            <AccessTime
              sx={{
                fontSize: 14,
                color: isRecent ? colors.greenAccent[400] : colors.grey[500],
              }}
            />
            <Box>
              <Typography variant="body2" fontWeight={500} color={colors.grey[200]} lineHeight={1.2}>
                {date.toLocaleDateString()}
              </Typography>
              <Typography variant="caption" color={colors.grey[500]} lineHeight={1}>
                {date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </Typography>
            </Box>
          </Box>
        );
      },
    },
    {
      field: "actions",
      headerName: "Actions",
      flex: 0.08,
      minWidth: 80,
      sortable: false,
      renderCell: ({ row }) => (
        <Tooltip title="View Meter Profile">
          <IconButton
            size="small"
            onClick={() => navigate(`/meter/${row.drn}`)}
            sx={{
              color: colors.blueAccent[400],
              border: `1px solid ${colors.blueAccent[500]}44`,
              borderRadius: "6px",
              p: "6px",
              transition: "all 0.2s",
              "&:hover": {
                backgroundColor: colors.blueAccent[500],
                color: "#fff",
                borderColor: colors.blueAccent[500],
              },
            }}
          >
            <Visibility fontSize="small" />
          </IconButton>
        </Tooltip>
      ),
    },
  ];

  const fetchMetersRefresh = async () => {
    setLoading(true);
    try {
      const res = await meterConfigAPI.getMeterProfiles();
      if (res?.data) setMeters(res.data);
    } catch (err) {
      setError("Failed to load meter profiles: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box m="20px">
      <Box sx={{ position: "relative" }}>
        <Header title="METER PROFILES" subtitle="Registered meters overview and status monitoring" />
        <Box sx={{ position: "absolute", right: 0, top: "44px" }}>
          <IconButton onClick={fetchMetersRefresh} sx={{ color: colors.grey[300] }}>
            <RefreshOutlined />
          </IconButton>
        </Box>
      </Box>

      {/* KPI Cards */}
      {!loading && !error && (
        <>
        <Box display="grid" gridTemplateColumns="repeat(12, 1fr)" gridAutoRows="140px" gap="5px" mb="12px">
          <Box gridColumn="span 3" backgroundColor={colors.primary[400]} display="flex" alignItems="center" justifyContent="center" borderRadius="4px">
            <Box textAlign="center">
              <ElectricMeterOutlined sx={{ color: colors.greenAccent[500], fontSize: 28, mb: 0.5 }} />
              <Typography variant="body2" color={colors.greenAccent[500]} fontWeight="600">Total Meters</Typography>
              <Typography variant="h4" color={colors.grey[100]} fontWeight="bold">{fmt(stats.total)}</Typography>
              <Typography variant="caption" color={colors.grey[400]} display="block" mt="2px">{stats.online} online</Typography>
            </Box>
          </Box>
          <Box gridColumn="span 3" backgroundColor={colors.primary[400]} display="flex" alignItems="center" justifyContent="center" borderRadius="4px">
            <Box textAlign="center">
              <SignalCellularAlt sx={{ color: colors.blueAccent[500], fontSize: 28, mb: 0.5 }} />
              <Typography variant="body2" color={colors.greenAccent[500]} fontWeight="600">Online</Typography>
              <Typography variant="h4" color={colors.grey[100]} fontWeight="bold">{fmt(stats.online)}</Typography>
              <Typography variant="caption" color={colors.grey[400]} display="block" mt="2px">
                {stats.total > 0 ? `${((stats.online / stats.total) * 100).toFixed(0)}%` : "0%"} of fleet
              </Typography>
            </Box>
          </Box>
          <Box gridColumn="span 3" backgroundColor={colors.primary[400]} display="flex" alignItems="center" justifyContent="center" borderRadius="4px">
            <Box textAlign="center">
              <SecurityOutlined sx={{ color: stats.tampered > 0 ? colors.redAccent[400] : colors.greenAccent[500], fontSize: 28, mb: 0.5 }} />
              <Typography variant="body2" color={colors.greenAccent[500]} fontWeight="600">Security</Typography>
              <Typography variant="h4" color={colors.grey[100]} fontWeight="bold">{fmt(stats.secure)}</Typography>
              <Typography variant="caption" color={stats.tampered > 0 ? colors.redAccent[400] : colors.grey[400]} display="block" mt="2px">
                {stats.tampered > 0 ? `${stats.tampered} tampered` : "All clear"}
              </Typography>
            </Box>
          </Box>
          <Box gridColumn="span 3" backgroundColor={colors.primary[400]} display="flex" alignItems="center" justifyContent="center" borderRadius="4px">
            <Box textAlign="center">
              <BoltOutlined sx={{ color: colors.greenAccent[500], fontSize: 28, mb: 0.5 }} />
              <Typography variant="body2" color={colors.greenAccent[500]} fontWeight="600">Total Energy</Typography>
              <Typography variant="h4" color={colors.grey[100]} fontWeight="bold">{fmt(stats.totalKwh)}</Typography>
              <Typography variant="caption" color={colors.grey[400]} display="block" mt="2px">Cumulative kWh</Typography>
            </Box>
          </Box>
        </Box>

        <Box display="grid" gridTemplateColumns="repeat(4, 1fr)" gap="12px" mb="20px">
          {[
            { label: "Commissioned", value: fmt(stats.commissioned), sub: `of ${fmt(stats.total)} meters`, color: colors.greenAccent[500] },
            { label: "Self-Registered", value: fmt(meters.filter(m => (m.registrationStatus || "").toLowerCase() === "active").length), sub: "Active registrations", color: colors.blueAccent[500] },
            { label: "App Users", value: fmt(stats.appUsers), sub: "Mobile app linked", color: colors.yellowAccent[500] },
            { label: "Offline", value: fmt(stats.offline), sub: stats.total > 0 ? `${((stats.offline / stats.total) * 100).toFixed(0)}% of fleet` : "0%", color: stats.offline > 0 ? colors.redAccent[400] : colors.grey[500] },
          ].map((c) => (
            <Box
              key={c.label}
              backgroundColor={colors.primary[400]}
              borderRadius="8px"
              p="16px"
              sx={{ borderLeft: `4px solid ${c.color}` }}
            >
              <Typography variant="body2" color={colors.grey[400]} fontSize="0.75rem">{c.label}</Typography>
              <Typography variant="h5" color={colors.grey[100]} fontWeight="bold">{c.value}</Typography>
              <Typography variant="caption" color={colors.grey[500]}>{c.sub}</Typography>
            </Box>
          ))}
        </Box>
        </>
      )}

      {/* Data Table */}
      <Box
        gridColumn="span 12"
        backgroundColor={colors.primary[400]}
        p="20px"
        position="relative"
      >
        {loading && (
          <Box
            sx={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              backgroundColor: "rgba(0, 0, 0, 0.8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 999,
            }}
          >
            <Box textAlign="center">
              <Typography variant="h5" color={colors.greenAccent[400]} mb={2}>
                Loading Meter Profiles...
              </Typography>
              <LinearProgress
                sx={{
                  width: 300,
                  height: 8,
                  backgroundColor: colors.grey[700],
                  "& .MuiLinearProgress-bar": {
                    backgroundColor: colors.greenAccent[500],
                  },
                }}
              />
            </Box>
          </Box>
        )}

        {error && !loading && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {!loading && !error && (
          <>
            <Box
              display="flex"
              justifyContent="space-between"
              alignItems="center"
              mb={2}
            >
              <Typography
                variant="h5"
                fontWeight="bold"
                color={colors.grey[100]}
              >
                Registered Meters ({meters.length})
              </Typography>
            </Box>

            <Box height="600px">
              <DataGrid
                rows={meters}
                columns={columns}
                initialState={{
                  pagination: { paginationModel: { pageSize: 25 } },
                }}
                pageSizeOptions={[10, 25, 50, 100]}
                checkboxSelection
                disableRowSelectionOnClick
                sx={{
                  backgroundColor: colors.primary[400],
                  color: colors.primary[100],
                  border: `1px solid ${colors.grey[600]}`,
                  "& .MuiDataGrid-cell": {
                    borderBottom: `1px solid ${colors.grey[700]}`,
                    fontSize: "0.875rem",
                    py: 1,
                  },
                  "& .MuiDataGrid-columnHeaders": {
                    backgroundColor: colors.grey[800],
                    borderBottom: `2px solid ${colors.blueAccent[500]}`,
                    fontSize: "0.9rem",
                    fontWeight: "bold",
                  },
                  "& .MuiDataGrid-virtualScroller": {
                    backgroundColor: colors.primary[400],
                  },
                  "& .MuiDataGrid-footerContainer": {
                    borderTop: `2px solid ${colors.grey[700]}`,
                    backgroundColor: colors.grey[800],
                  },
                  "& .MuiCheckbox-root": {
                    color: `${colors.greenAccent[300]} !important`,
                  },
                  "& .MuiButton-root": {
                    color: colors.primary[100],
                  },
                  "& .MuiDataGrid-row:hover": {
                    backgroundColor: colors.grey[800],
                  },
                }}
                slots={{ toolbar: GridToolbar }}
                slotProps={{
                  toolbar: {
                    showQuickFilter: true,
                    quickFilterProps: { debounceMs: 500 },
                  },
                }}
              />
            </Box>
          </>
        )}
      </Box>
    </Box>
  );
}
