"use client";

import React, { useState, useEffect, useRef } from "react";
import { 
  Activity, 
  AlertTriangle, 
  Server, 
  Terminal, 
  Plus, 
  RefreshCw, 
  Play,
  Settings,
  Grid,
  CheckCircle2,
  Database,
  Loader2,
  Lock,
  Unlock,
  Shield,
  CreditCard,
  Bell,
  LogOut,
  Users,
  Send,
  Sliders,
  Sparkles,
  ArrowLeft,
  Info,
  Check
} from "lucide-react";

import MetricChart from "../components/MetricChart";
import IncidentList from "../components/IncidentList";
import AIInvestigation from "../components/AIInvestigation";
import ServerRegister from "../components/ServerRegister";

export default function Home() {
  // Navigation & Session states
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [authTab, setAuthTab] = useState("login"); // login | register
  
  // Data lists
  const [servers, setServers] = useState([]);
  const [selectedServer, setSelectedServer] = useState(null);
  const [metrics, setMetrics] = useState([]);
  const [logs, setLogs] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [notifications, setNotifications] = useState([]);
  
  // Auth Form Inputs
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [orgInput, setOrgInput] = useState("");
  const [authError, setAuthError] = useState("");

  // UI Interactive States
  const [showNotifications, setShowNotifications] = useState(false);
  const [selectedAgentDetail, setSelectedAgentDetail] = useState(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedPaymentTier, setSelectedPaymentTier] = useState(null);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [gatedAlert, setGatedAlert] = useState(null); // stores message when action is gated

  // Payment Form Inputs
  const [cardName, setCardName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");

  // Admin Dashboard stats state
  const [adminStats, setAdminStats] = useState(null);
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastSuccess, setBroadcastSuccess] = useState(false);

  // Loading States
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [registerLoading, setRegisterLoading] = useState(false);
  const [simulating, setSimulating] = useState(false);

  const socketRef = useRef(null);

  // Endpoints configuration
  const API_BASE = "http://localhost:8000/api/v1";
  const WS_URL = "ws://localhost:8000/api/v1/ws/frontend";

  // Check saved token on mount
  useEffect(() => {
    const savedToken = localStorage.getItem("sparda_token");
    if (savedToken) {
      setToken(savedToken);
      fetchProfile(savedToken);
    }
  }, []);

  // Fetch telemetry feeds once authenticated
  useEffect(() => {
    if (!token) return;
    fetchData();
  }, [token]);

  // Fetch metrics & logs when selected server changes
  useEffect(() => {
    if (!selectedServer || !token) return;

    const fetchServerDetails = async () => {
      try {
        const headers = { "Authorization": `Bearer ${token}` };
        const resMetrics = await fetch(`${API_BASE}/servers/${selectedServer.id}/metrics`, { headers });
        if (resMetrics.ok) {
          const dataMetrics = await resMetrics.json();
          setMetrics(dataMetrics);
        }

        const resLogs = await fetch(`${API_BASE}/servers/${selectedServer.id}/logs`, { headers });
        if (resLogs.ok) {
          const dataLogs = await resLogs.json();
          setLogs(dataLogs);
        }
      } catch (e) {
        console.error("Failed to load server stats:", e);
      }
    };

    fetchServerDetails();
    const interval = setInterval(fetchServerDetails, 15000);
    return () => clearInterval(interval);
  }, [selectedServer, token]);

  // Fetch admin stats when admin tab is opened
  useEffect(() => {
    if (activeTab === "admin" && user?.role === "admin" && token) {
      fetchAdminStats();
    }
  }, [activeTab, user, token]);

  // WebSocket event listeners sync
  useEffect(() => {
    if (!token) return;

    const connectWebSocket = () => {
      console.log("Connecting to WebSocket event broker...");
      const ws = new WebSocket(WS_URL);
      socketRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          const { type, data } = payload;
          console.log("WebSocket event parsed:", type, data);

          if (type === "server_status") {
            setServers((prev) =>
              prev.map((s) => (s.id === data.server_id ? { ...s, status: data.status } : s))
            );
          } else if (type === "metrics") {
            if (selectedServer && selectedServer.id === data.server_id) {
              setMetrics((prev) => [data, ...prev.slice(0, 19)]);
            }
          } else if (type === "logs") {
            if (selectedServer && selectedServer.id === data.server_id) {
              const headers = { "Authorization": `Bearer ${token}` };
              fetch(`${API_BASE}/servers/${selectedServer.id}/logs`, { headers })
                .then((r) => r.json())
                .then((d) => setLogs(d));
            }
          } else if (type === "incident_detected") {
            setIncidents((prev) => [data, ...prev]);
            setSelectedIncident(data);
            setActiveTab("incidents");
            
            // Append system notification
            setNotifications(prev => [{
              id: Date.now(),
              title: "CRITICAL: Incident Detected",
              message: `${data.title} - ${data.description}`,
              is_read: false,
              created_at: new Date().toISOString()
            }, ...prev]);
          } else if (type === "incident_updated") {
            setIncidents((prev) =>
              prev.map((inc) => (inc.id === data.id ? { ...inc, ...data } : inc))
            );
            if (selectedIncident && selectedIncident.id === data.id) {
              setSelectedIncident((prev) => ({ ...prev, ...data }));
            }
          } else if (type === "admin_broadcast") {
            setNotifications(prev => [data, ...prev]);
            // Flash a dynamic alert popup
            setGatedAlert({
              title: `SYSTEM ANNOUNCEMENT: ${data.title}`,
              desc: data.message
            });
          }
        } catch (ex) {
          console.error("WebSocket message parsing error:", ex);
        }
      };

      ws.onclose = () => {
        console.log("WebSocket closed. Retrying in 5 seconds...");
        setTimeout(connectWebSocket, 5000);
      };
    };

    connectWebSocket();
    return () => {
      if (socketRef.current) socketRef.current.close();
    };
  }, [selectedServer, selectedIncident, token]);

  // REST telemetries fetching
  const fetchData = async () => {
    try {
      setLoading(true);
      const headers = { "Authorization": `Bearer ${token}` };
      
      const resServers = await fetch(`${API_BASE}/servers`, { headers });
      if (resServers.ok) {
        const dataServers = await resServers.json();
        setServers(dataServers);
        if (dataServers.length > 0) setSelectedServer(dataServers[0]);
      }

      const resIncidents = await fetch(`${API_BASE}/incidents`, { headers });
      if (resIncidents.ok) {
        const dataIncidents = await resIncidents.json();
        setIncidents(dataIncidents);
        if (dataIncidents.length > 0) setSelectedIncident(dataIncidents[0]);
      }

      const resNotif = await fetch(`${API_BASE}/notifications`, { headers });
      if (resNotif.ok) {
        const dataNotif = await resNotif.json();
        setNotifications(dataNotif);
      }

      setLoading(false);
    } catch (e) {
      console.error("Initial metrics ingest fail:", e);
      setLoading(false);
    }
  };

  const fetchProfile = async (authToken) => {
    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { "Authorization": `Bearer ${authToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data);
      } else {
        handleLogout();
      }
    } catch (e) {
      handleLogout();
    }
  };

  const fetchAdminStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/admin/stats`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAdminStats(data);
      }
    } catch (e) {
      console.error("Failed to load admin stats:", e);
    }
  };

  // Auth operations

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError("");
    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailInput,
          password: passwordInput,
          organization_name: orgInput
        })
      });
      if (res.ok) {
        // Automatically sign in after register
        handleLogin(e);
      } else {
        const data = await res.json();
        setAuthError(data.detail || "Registration failed.");
      }
    } catch (e) {
      setAuthError("Network error. Please try again.");
    }
  };

  const handleLogin = async (e) => {
    if (e) e.preventDefault();
    setAuthError("");
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailInput, password: passwordInput })
      });
      if (res.ok) {
        const data = await res.json();
        localStorage.setItem("sparda_token", data.access_token);
        setToken(data.access_token);
        fetchProfile(data.access_token);
        
        // Reset forms
        setEmailInput("");
        setPasswordInput("");
        setOrgInput("");
      } else {
        const data = await res.json();
        setAuthError(data.detail || "Incorrect login credentials.");
      }
    } catch (e) {
      setAuthError("Network error. Please try again.");
    }
  };

  const handleLogout = async () => {
    try {
      if (token) {
        await fetch(`${API_BASE}/auth/logout`, {
          method: "POST",
          headers: { "Authorization": `Bearer ${token}` }
        });
      }
    } catch (e) {}
    localStorage.removeItem("sparda_token");
    setToken(null);
    setUser(null);
    setServers([]);
    setIncidents([]);
    setSelectedServer(null);
    setSelectedIncident(null);
    setNotifications([]);
    setActiveTab("dashboard");
  };

  // Server Registration Gate

  const handleRegisterServer = async (payload) => {
    try {
      setRegisterLoading(true);
      const res = await fetch(`${API_BASE}/servers`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(payload),
      });
      
      if (res.status === 403) {
        const data = await res.json();
        setGatedAlert({
          title: "Subscription Upgrades Required",
          desc: data.detail || "You need to subscribe to a paid plan to register servers."
        });
        setRegisterLoading(false);
        return null;
      }

      const data = await res.json();
      setServers((prev) => [...prev, data]);
      setSelectedServer(data);
      setRegisterLoading(false);
      return data;
    } catch (e) {
      console.error("Failed to register server:", e);
      setRegisterLoading(false);
      return null;
    }
  };

  // Pricing checkout simulator

  const handleOpenSubscribe = (tier) => {
    setSelectedPaymentTier(tier);
    setShowPaymentModal(true);
  };

  const handleCompleteSubscription = async (e) => {
    e.preventDefault();
    setPaymentLoading(true);
    try {
      const res = await fetch(`${API_BASE}/subscription/subscribe`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ tier: selectedPaymentTier })
      });
      if (res.ok) {
        await fetchProfile(token); // Update active subscription
        setShowPaymentModal(false);
        setCardName("");
        setCardNumber("");
        setCardExpiry("");
        setCardCvv("");
        fetchData(); // Reload stats
        
        setGatedAlert({
          title: "Subscription Activated",
          desc: `Congratulations! Your account is now upgraded to the ${selectedPaymentTier.toUpperCase()} plan.`
        });
      }
    } catch (e) {
      console.error("Checkout transaction error:", e);
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (!confirm("Are you sure you want to cancel your subscription and downgrade to the free tier?")) return;
    try {
      const res = await fetch(`${API_BASE}/subscription/cancel`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) {
        await fetchProfile(token);
        fetchData();
        setGatedAlert({
          title: "Plan Downgraded",
          desc: "Your subscription has been canceled. Your account is reverted to the Free tier."
        });
      }
    } catch (e) {
      console.error("Downgrade transaction error:", e);
    }
  };

  // Incident Operations

  const handleApproveRemediation = async (incidentId) => {
    try {
      setActionLoading(true);
      const res = await fetch(`${API_BASE}/incidents/${incidentId}/approve`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      const updated = await res.json();
      setIncidents((prev) => prev.map((inc) => (inc.id === incidentId ? updated : inc)));
      setSelectedIncident(updated);
      setActionLoading(false);
    } catch (e) {
      console.error(e);
      setActionLoading(false);
    }
  };

  const handleResolveIncident = async (incidentId) => {
    try {
      setActionLoading(true);
      const res = await fetch(`${API_BASE}/incidents/${incidentId}/resolve`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      const updated = await res.json();
      setIncidents((prev) => prev.map((inc) => (inc.id === incidentId ? updated : inc)));
      setSelectedIncident(updated);
      setActionLoading(false);
    } catch (e) {
      console.error(e);
      setActionLoading(false);
    }
  };

  const handleTriggerMockAnomaly = async () => {
    if (!selectedServer) return;
    try {
      setSimulating(true);
      await fetch(`${API_BASE}/mock-anomaly?server_id=${selectedServer.id}`, {
        method: "POST",
      });
      setTimeout(() => {
        setSimulating(false);
      }, 2000);
    } catch (e) {
      console.error(e);
      setSimulating(false);
    }
  };

  // Notification actions

  const handleMarkNotifRead = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/notifications/${id}/read`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) {
        setNotifications(prev =>
          prev.map(n => n.id === id ? { ...n, is_read: true } : n)
        );
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Admin Broadcast actions

  const handleSendBroadcast = async (e) => {
    e.preventDefault();
    if (!broadcastTitle || !broadcastMessage) return;
    try {
      const res = await fetch(`${API_BASE}/admin/broadcast`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ title: broadcastTitle, message: broadcastMessage })
      });
      if (res.ok) {
        setBroadcastTitle("");
        setBroadcastMessage("");
        setBroadcastSuccess(true);
        fetchAdminStats(); // Refresh
        setTimeout(() => setBroadcastSuccess(false), 3000);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Agent catalog configuration
  const agentDirectory = [
    {
      key: "monitoring_agent",
      name: "Monitoring Agent",
      role: "Infrastructure Observability",
      description: "Continuously tracks CPU, Memory, Disk, and Network speeds at 5-second intervals, reporting abnormal usage patterns immediately.",
      workings: "Queries the host OS APIs via the custom Python psutil package and reads Docker daemon container stats, streaming payload formats as JSON vectors over WebSockets.",
      icon: CpuIcon
    },
    {
      key: "log_analysis_agent",
      name: "Log Analysis Agent",
      role: "Syslog & Stdout Diagnostic",
      description: "Scans microservices docker syslog records to flag warnings, exception trace dumps, or connection dropouts.",
      workings: "Hooks to target systemd and container outputs, running pattern evaluation matching critical tags (ERROR, CRITICAL, FATAL) to capture failure strings.",
      icon: TerminalIcon
    },
    {
      key: "deployment_agent",
      name: "Deployment Agent",
      role: "Repository & CI/CD Correlation",
      description: "Monitors GitHub repository hooks and release events to flag whether a recent code push matches a production failure.",
      workings: "Reviews deployment histories, commits, and tags, correlating the timestamps of recent system shutdowns with the deployment timestamps.",
      icon: GitBranchIcon
    },
    {
      key: "memory_agent",
      name: "Memory Agent (RAG)",
      role: "Vector Experience Search",
      description: "Queries historical incident data to discover if this anomaly was resolved in the past and fetches recovery procedures.",
      workings: "Converts current warning feeds to a dense vector (Gemini text-embedding-004) and runs a similarity lookup inside the Qdrant DB.",
      icon: DatabaseIcon
    },
    {
      key: "root_cause",
      name: "Root Cause Agent",
      role: "Correlation Engine",
      description: "Gathers findings from monitoring, logs, code versions, and memory to generate a single explanation of the bug.",
      workings: "Runs context-stuffed prompt chains via Gemini 1.5 Flash to synthesize multiple agent reports, returning structured diagnostic explanations.",
      icon: SearchIcon
    },
    {
      key: "prediction",
      name: "Prediction Agent",
      role: "Outage Forecasting",
      description: "Assesses resource consumption velocity to forecast system exhaustion deadlines (e.g. Disk filling, OOM killer crashes).",
      workings: "Uses Gemini's time-series interpretation capabilities to assess metric vectors, calculating the time remaining until hardware failure.",
      icon: ShieldIcon
    },
    {
      key: "recommendation_steps",
      name: "Recommendation Agent",
      role: "Remediation Planner",
      description: "Builds targeted command-line operations (e.g. Rollbacks, resource scaling, socket resets) to restore stability.",
      workings: "Translates diagnostic outputs into actionable scripts, creating safe shell execution parameters (like docker rollbacks) subject to admin checkouts.",
      icon: CheckCircle2Icon
    }
  ];

  // 1. Gated view if user is not signed in
  if (!token) {
    return (
      <div className="min-h-screen bg-[#060a12] text-slate-100 flex items-center justify-center p-6 relative overflow-hidden font-sans">
        {/* Background glow effects */}
        <div className="absolute top-1/4 left-1/4 w-80 h-80 rounded-full bg-emerald-500/10 blur-[100px] pointer-events-none"></div>
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full bg-blue-500/10 blur-[100px] pointer-events-none"></div>

        <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 bg-slate-900/40 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl backdrop-blur-md relative z-10">
          {/* Left panel - branding info */}
          <div className="p-10 bg-slate-950/60 flex flex-col justify-between border-r border-slate-850">
            <div className="flex items-center space-x-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center font-bold text-slate-950 text-lg shadow-lg shadow-emerald-500/20 animate-pulse">
                S
              </div>
              <div>
                <span className="font-extrabold text-slate-100 text-base tracking-wide block">Sparda Platform</span>
                <span className="text-[10px] text-slate-500 uppercase tracking-widest block -mt-0.5">Autonomous Observability</span>
              </div>
            </div>

            <div className="space-y-4 my-8">
              <h2 className="text-xl font-bold text-slate-200">AI-Driven Incident Detection & Resolution</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Sentinel AI automatically correlates hardware metrics, system console output logs, and Git deployments to isolate errors, forecasting outage risks and generating code recovery playbooks.
              </p>
              
              <ul className="space-y-2 text-xs text-slate-400">
                <li className="flex items-center space-x-2">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Real-time Host Observability Stream</span>
                </li>
                <li className="flex items-center space-x-2">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>7 Core Agents Diagnostic Orchestration</span>
                </li>
                <li className="flex items-center space-x-2">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>RAG Incident Memory (Qdrant)</span>
                </li>
                <li className="flex items-center space-x-2">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>One-Click Action Authorization</span>
                </li>
              </ul>
            </div>

            <div className="text-[10px] text-slate-600">
              © 2026 Sparda Sentinel AI Corp. All rights reserved.
            </div>
          </div>

          {/* Right panel - form */}
          <div className="p-10 flex flex-col justify-center">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-6">
              <button 
                onClick={() => { setAuthTab("login"); setAuthError(""); }}
                className={`text-sm font-bold pb-2 transition-all ${authTab === "login" ? "text-emerald-400 border-b-2 border-emerald-500" : "text-slate-500 hover:text-slate-300"}`}
              >
                Sign In
              </button>
              <button 
                onClick={() => { setAuthTab("register"); setAuthError(""); }}
                className={`text-sm font-bold pb-2 transition-all ${authTab === "register" ? "text-emerald-400 border-b-2 border-emerald-500" : "text-slate-500 hover:text-slate-300"}`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={authTab === "login" ? handleLogin : handleRegister} className="space-y-4">
              {authError && (
                <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs p-3 rounded-lg font-medium">
                  {authError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-400">Email Address</label>
                <input 
                  type="email" 
                  required
                  placeholder="e.g. engineer@sparda.ai"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2 px-3 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-400">Password</label>
                <input 
                  type="password" 
                  required
                  placeholder="••••••••"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2 px-3 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              {authTab === "register" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-400">Organization Name</label>
                  <input 
                    type="text" 
                    required
                    placeholder="e.g. Acme Technologies"
                    value={orgInput}
                    onChange={(e) => setOrgInput(e.target.value)}
                    className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2 px-3 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 transition-colors"
                  />
                </div>
              )}

              <button
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-emerald-950 text-xs font-bold py-2.5 rounded-lg transition-colors mt-2"
              >
                {authTab === "login" ? "Sign In to Dashboard" : "Register Workspace"}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // 2. Authenticated Dashboard view
  return (
    <div className="flex h-screen bg-[#080c14] text-slate-100 overflow-hidden font-sans">
      
      {/* Sidebar navigation */}
      <aside className="w-64 bg-slate-950/70 border-r border-slate-900 flex flex-col justify-between z-20">
        <div className="flex flex-col flex-1 p-5 space-y-6 overflow-y-auto">
          {/* Brand Logo */}
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center font-bold text-slate-950 text-base shadow-lg shadow-emerald-500/20">
              S
            </div>
            <div>
              <span className="font-bold text-slate-200 text-sm tracking-wide block">Sparda</span>
              <span className="text-[10px] text-slate-500 uppercase tracking-widest block -mt-0.5">Sentinel AI</span>
            </div>
          </div>

          {/* Navigation Items */}
          <div className="space-y-1">
            <h4 className="text-[10px] font-bold text-slate-600 uppercase tracking-wider px-2 mb-2">Telemetry</h4>
            
            <button
              onClick={() => { setActiveTab("dashboard"); setSelectedAgentDetail(null); }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "dashboard" && !selectedAgentDetail
                  ? "bg-slate-900 text-emerald-400 border border-slate-800"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Metrics Dashboard</span>
            </button>

            <button
              onClick={() => { setActiveTab("incidents"); setSelectedAgentDetail(null); }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold transition-all relative ${
                activeTab === "incidents"
                  ? "bg-slate-900 text-emerald-400 border border-slate-800"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Incidents Center</span>
              {incidents.filter(i => i.status !== "Resolved").length > 0 && (
                <span className="absolute right-3 top-2.5 w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
              )}
            </button>

            <button
              onClick={() => { setActiveTab("servers"); setSelectedAgentDetail(null); }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "servers"
                  ? "bg-slate-900 text-emerald-400 border border-slate-800"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Server className="w-4 h-4" />
              <span>Server Registry</span>
            </button>

            <h4 className="text-[10px] font-bold text-slate-600 uppercase tracking-wider px-2 pt-4 mb-2">Agentic Systems</h4>

            <button
              onClick={() => { setActiveTab("agents"); }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "agents" || selectedAgentDetail
                  ? "bg-slate-900 text-emerald-400 border border-slate-800"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>DevOps AI Agents</span>
            </button>

            <button
              onClick={() => { setActiveTab("subscribe_plans"); setSelectedAgentDetail(null); }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "subscribe_plans"
                  ? "bg-slate-900 text-emerald-400 border border-slate-800"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>Subscription Plans</span>
            </button>

            {/* Admin navigation items (Only for Admin users) */}
            {user?.role === "admin" && (
              <>
                <h4 className="text-[10px] font-bold text-slate-600 uppercase tracking-wider px-2 pt-4 mb-2">Management</h4>
                <button
                  onClick={() => { setActiveTab("admin"); setSelectedAgentDetail(null); }}
                  className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
                    activeTab === "admin"
                      ? "bg-slate-900 text-emerald-400 border border-slate-800"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Admin Dashboard</span>
                </button>
              </>
            )}
          </div>

          {/* Active Server telemetry hook */}
          {servers.length > 0 && activeTab !== "subscribe_plans" && activeTab !== "admin" && (
            <div className="space-y-2 border-t border-slate-900 pt-4">
              <h4 className="text-[10px] font-bold text-slate-600 uppercase tracking-wider px-2">Active Server</h4>
              <div className="relative">
                <select
                  value={selectedServer ? selectedServer.id : ""}
                  onChange={(e) => {
                    const s = servers.find((srv) => srv.id === parseInt(e.target.value));
                    setSelectedServer(s);
                  }}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg text-xs py-2 px-3 text-slate-350 focus:outline-none appearance-none cursor-pointer"
                >
                  {servers.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.name} ({srv.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* User profile footer details */}
        <div className="p-4 border-t border-slate-900 flex flex-col space-y-2 bg-slate-950/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-slate-300">
                {user?.email?.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-bold text-slate-300 block truncate w-32">{user?.email}</span>
                <span className="text-[9px] text-slate-500 uppercase font-semibold tracking-wider block">
                  Plan: <span className="text-emerald-400">{user?.subscription?.tier}</span>
                </span>
              </div>
            </div>
            <button 
              onClick={handleLogout}
              className="text-slate-500 hover:text-slate-300 p-1 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Work Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        
        {/* Header Bar */}
        <header className="h-16 border-b border-slate-900 bg-slate-950/45 px-6 flex items-center justify-between z-10">
          <div className="flex items-center space-x-3">
            <h1 className="text-base font-bold text-slate-200 capitalize">
              {activeTab === "dashboard" ? "System Observability" : activeTab === "incidents" ? "Incident Center" : activeTab === "agents" ? "DevOps AI Agents" : activeTab === "subscribe_plans" ? "Platform Subscriptions" : "Admin Panel"}
            </h1>
          </div>

          <div className="flex items-center space-x-4">
            {/* Simulation trigger */}
            {selectedServer && activeTab === "dashboard" && (
              <button
                onClick={handleTriggerMockAnomaly}
                disabled={simulating}
                className="bg-rose-950/30 hover:bg-rose-900/30 border border-rose-900 text-rose-400 text-xs font-bold py-1.5 px-3 rounded-lg flex items-center space-x-1.5 transition-all disabled:opacity-50"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{simulating ? "Triggering..." : "Simulate Anomaly"}</span>
              </button>
            )}

            {/* Notification bell and counter */}
            <div className="relative">
              <button 
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2 bg-slate-900/60 border border-slate-800 hover:border-slate-700 text-slate-300 rounded-lg transition-colors relative"
              >
                <Bell className="w-4 h-4" />
                {notifications.filter(n => !n.is_read).length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full text-[9px] font-bold text-slate-950 flex items-center justify-center">
                    {notifications.filter(n => !n.is_read).length}
                  </span>
                )}
              </button>

              {/* Notification feed overlay dropdown */}
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl p-4 space-y-3 z-55">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold text-slate-200">Alert Notification Feed</span>
                    <span className="text-[10px] text-slate-500">{notifications.length} entries</span>
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1">
                    {notifications.length === 0 ? (
                      <div className="text-xs text-slate-500 italic text-center py-4">No recent notification feeds.</div>
                    ) : (
                      notifications.map(n => (
                        <div key={n.id} className={`p-2.5 rounded-lg border text-xs space-y-1 relative ${
                          n.is_read ? "bg-slate-950/20 border-slate-850" : "bg-emerald-500/5 border-emerald-500/10"
                        }`}>
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-slate-200">{n.title}</span>
                            {!n.is_read && (
                              <button 
                                onClick={() => handleMarkNotifRead(n.id)}
                                className="text-[9px] text-emerald-400 hover:underline"
                              >
                                Mark Read
                              </button>
                            )}
                          </div>
                          <p className="text-slate-400 leading-relaxed text-[11px]">{n.message}</p>
                          <span className="text-[8px] text-slate-600 block">{new Date(n.created_at).toLocaleString()}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Workspace views */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#060a12]/30">
          
          {loading ? (
            <div className="flex flex-col items-center justify-center h-64 space-y-3">
              <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
              <p className="text-sm text-slate-500 font-medium">Connecting telemetry telemetry networks...</p>
            </div>
          ) : (
            <>
              {/* Tab 1: Observability dashboard */}
              {activeTab === "dashboard" && !selectedAgentDetail && (
                <div className="space-y-6">
                  {metrics.length > 0 ? (
                    <MetricChart data={metrics} />
                  ) : (
                    <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-8 flex flex-col items-center justify-center text-center h-48 text-slate-500">
                      <Activity className="w-8 h-8 text-slate-700 mb-2 animate-pulse" />
                      <p className="text-xs font-semibold">No metrics streaming. Deploy the monitoring agent from the Server Registry tab.</p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Container Stats */}
                    <div className="lg:col-span-2 bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex flex-col space-y-4">
                      <h3 className="text-sm font-bold text-slate-350 flex items-center space-x-2">
                        <Grid className="w-4 h-4 text-emerald-400" />
                        <span>Container Microservices</span>
                      </h3>
                      
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead>
                            <tr className="border-b border-slate-800 text-slate-500">
                              <th className="pb-3.5 font-semibold">Name</th>
                              <th className="pb-3.5 font-semibold">Status</th>
                              <th className="pb-3.5 font-semibold">Restarts</th>
                              <th className="pb-3.5 font-semibold text-right">CPU</th>
                              <th className="pb-3.5 font-semibold text-right">RAM</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-850/60 text-slate-300">
                            {metrics.length > 0 && metrics[0].container_stats ? (
                              metrics[0].container_stats.map((c, i) => (
                                <tr key={i} className="hover:bg-slate-950/20">
                                  <td className="py-3 font-semibold text-slate-200">{c.name}</td>
                                  <td className="py-3">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                      c.status.includes("running") 
                                        ? "bg-emerald-500/10 text-emerald-400" 
                                        : "bg-rose-500/10 text-rose-400"
                                    }`}>
                                      {c.status}
                                    </span>
                                  </td>
                                  <td className="py-3">{c.restarts || 0}</td>
                                  <td className="py-3 text-right">{c.cpu}%</td>
                                  <td className="py-3 text-right">{c.ram}%</td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan="5" className="py-4 text-center text-slate-500">
                                  No container details reported.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Logging stream console */}
                    <div className="lg:col-span-1 bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex flex-col space-y-4 h-[320px]">
                      <h3 className="text-sm font-bold text-slate-350 flex items-center space-x-2">
                        <Terminal className="w-4 h-4 text-emerald-400" />
                        <span>System Stream Console</span>
                      </h3>
                      
                      <div className="flex-1 bg-slate-950 border border-slate-900 rounded-lg p-3 font-mono text-[10px] text-slate-300 overflow-y-auto space-y-2 leading-relaxed">
                        {logs.length > 0 ? (
                          logs.map((log, index) => (
                            <div key={index} className="flex flex-col border-b border-slate-900/40 pb-1.5">
                              <div className="flex items-center justify-between text-[8px] text-slate-500 mb-0.5">
                                <span>{log.service_name || "system"}</span>
                                <span className={log.level === "ERROR" || log.level === "CRITICAL" ? "text-rose-400 font-bold" : "text-slate-500"}>
                                  {log.level}
                                </span>
                              </div>
                              <span className="break-all text-slate-200">{log.message}</span>
                            </div>
                          ))
                        ) : (
                          <div className="text-slate-600 italic">Console streams empty. Waiting for logs...</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Incidents Feed logs */}
              {activeTab === "incidents" && !selectedAgentDetail && (
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 h-[calc(100vh-12rem)] min-h-[500px]">
                  <div className="xl:col-span-1 h-full">
                    <IncidentList
                      incidents={incidents}
                      selectedIncidentId={selectedIncident ? selectedIncident.id : null}
                      onSelectIncident={setSelectedIncident}
                    />
                  </div>
                  
                  <div className="xl:col-span-2 h-full">
                    <AIInvestigation
                      incident={selectedIncident}
                      onApprove={handleApproveRemediation}
                      onResolve={handleResolveIncident}
                      actionLoading={actionLoading}
                    />
                  </div>
                </div>
              )}

              {/* Tab 3: Server registration */}
              {activeTab === "servers" && !selectedAgentDetail && (
                <ServerRegister
                  servers={servers}
                  onRegister={handleRegisterServer}
                  registerLoading={registerLoading}
                />
              )}

              {/* Tab 4: Subscription plans */}
              {activeTab === "subscribe_plans" && !selectedAgentDetail && (
                <div className="space-y-6 max-w-5xl mx-auto">
                  <div className="text-center space-y-2 mb-8">
                    <h2 className="text-2xl font-bold text-slate-200">Select Platform Plan</h2>
                    <p className="text-sm text-slate-500">Enable real-time agentic DevOps diagnostics and RAG indexing capabilities.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Plan 1: Free */}
                    <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-6 relative overflow-hidden">
                      <div className="space-y-4">
                        <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-bold uppercase tracking-wider">SANDBOX</span>
                        <h3 className="text-lg font-bold text-slate-200">Free Tier</h3>
                        <div className="text-2xl font-extrabold text-slate-100">$0<span className="text-xs text-slate-500 font-semibold">/month</span></div>
                        <p className="text-xs text-slate-400 leading-relaxed">Read-only platform metrics visualization. Test anomalies with preconfigured hosts.</p>
                        
                        <ul className="space-y-2 text-xs text-slate-400 pt-2 border-t border-slate-850">
                          <li className="flex items-center space-x-2">
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>1 Default Host Server</span>
                          </li>
                          <li className="flex items-center space-x-2">
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Dashboard graphs (CPU, RAM)</span>
                          </li>
                        </ul>
                      </div>

                      <button 
                        disabled={user?.subscription?.tier === "free"}
                        className="w-full bg-slate-800 text-slate-350 text-xs font-bold py-2 rounded-lg disabled:opacity-50"
                      >
                        {user?.subscription?.tier === "free" ? "Current Plan" : "Downgrade (Automatic)"}
                      </button>
                    </div>

                    {/* Plan 2: Pro */}
                    <div className="bg-slate-900/50 border border-emerald-600/30 rounded-xl p-6 flex flex-col justify-between space-y-6 relative overflow-hidden shadow-emerald-500/5 shadow-lg">
                      <div className="absolute top-0 right-0 bg-emerald-600 text-emerald-950 font-bold text-[9px] uppercase tracking-wider px-3 py-1 rounded-bl-lg">
                        RECOMMENDED
                      </div>

                      <div className="space-y-4">
                        <span className="text-xs bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded font-bold uppercase tracking-wider border border-emerald-500/20">GROWTH</span>
                        <h3 className="text-lg font-bold text-slate-200">Pro Plan</h3>
                        <div className="text-2xl font-extrabold text-slate-100">$49<span className="text-xs text-slate-500 font-semibold">/month</span></div>
                        <p className="text-xs text-slate-400 leading-relaxed">Continuous diagnostic loops with Gemini RAG memory pipelines for teams.</p>
                        
                        <ul className="space-y-2 text-xs text-slate-400 pt-2 border-t border-slate-850">
                          <li className="flex items-center space-x-2">
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Up to 5 Custom Host Servers</span>
                          </li>
                          <li className="flex items-center space-x-2">
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Gemini AI agent orchestrator loops</span>
                          </li>
                          <li className="flex items-center space-x-2">
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Qdrant vector incident memory database</span>
                          </li>
                        </ul>
                      </div>

                      <button 
                        onClick={() => handleOpenSubscribe("pro")}
                        className="w-full bg-emerald-600 hover:bg-emerald-500 text-emerald-950 text-xs font-bold py-2 rounded-lg transition-colors"
                      >
                        {user?.subscription?.tier === "pro" ? "Active (Upgrade)" : "Upgrade to Pro"}
                      </button>
                    </div>

                    {/* Plan 3: Enterprise */}
                    <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-6 relative overflow-hidden">
                      <div className="space-y-4">
                        <span className="text-xs bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded font-bold uppercase tracking-wider border border-blue-500/20">SCALE</span>
                        <h3 className="text-lg font-bold text-slate-200">Enterprise Plan</h3>
                        <div className="text-2xl font-extrabold text-slate-100">$199<span className="text-xs text-slate-500 font-semibold">/month</span></div>
                        <p className="text-xs text-slate-400 leading-relaxed">Dedicated orchestrator nodes with SLA compliance and pager system integrations.</p>
                        
                        <ul className="space-y-2 text-xs text-slate-400 pt-2 border-t border-slate-850">
                          <li className="flex items-center space-x-2">
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Unlimited hosts and project workspaces</span>
                          </li>
                          <li className="flex items-center space-x-2">
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Advanced Kubernetes orchestration recovery</span>
                          </li>
                          <li className="flex items-center space-x-2">
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>24/7 SMTP alerts and PagerDuty hooks</span>
                          </li>
                        </ul>
                      </div>

                      <button 
                        onClick={() => handleOpenSubscribe("enterprise")}
                        className="w-full bg-blue-650 hover:bg-blue-500 text-blue-950 text-xs font-bold py-2 rounded-lg transition-colors"
                      >
                        {user?.subscription?.tier === "enterprise" ? "Active (Downgrade)" : "Upgrade to Enterprise"}
                      </button>
                    </div>
                  </div>

                  {user?.subscription?.tier !== "free" && (
                    <div className="pt-6 border-t border-slate-900 flex justify-end">
                      <button 
                        onClick={handleCancelSubscription}
                        className="text-xs text-rose-450 hover:text-rose-400 hover:underline"
                      >
                        Cancel Active Paid Subscription
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 5: AI Agent catalog */}
              {activeTab === "agents" && !selectedAgentDetail && (
                <div className="space-y-6">
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-200">Sentinel AI Core Agents Directory</h2>
                    <p className="text-xs text-slate-500">Sparda utilizes 7 specialized AI agents coordinating under an Orchestrator model to identify and remediate server bugs.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {agentDirectory.map((agent) => {
                      const Icon = agent.icon;
                      return (
                        <button
                          key={agent.key}
                          onClick={() => setSelectedAgentDetail(agent)}
                          className="bg-slate-900/40 border border-slate-800 hover:border-slate-700 rounded-xl p-5 text-left flex flex-col justify-between space-y-4 hover:scale-[1.02] transition-all cursor-pointer"
                        >
                          <div className="space-y-3">
                            <div className="p-2 rounded-lg bg-emerald-500/10 w-fit text-emerald-400">
                              <Icon className="w-5 h-5" />
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-slate-200">{agent.name}</h3>
                              <span className="text-[10px] text-slate-500 font-semibold">{agent.role}</span>
                            </div>
                            <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed">{agent.description}</p>
                          </div>
                          <span className="text-[10px] text-emerald-400 font-bold flex items-center space-x-1">
                            <span>Diagnostic flow details</span>
                            <ArrowLeft className="w-3 h-3 rotate-180" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Gated Agent Detail Sub-View */}
              {selectedAgentDetail && (
                <div className="space-y-6 max-w-3xl bg-slate-900/40 border border-slate-800 rounded-xl p-6 relative overflow-hidden min-h-[400px]">
                  
                  {/* Gate Overlay: Lock for Free Tier users */}
                  {user?.subscription?.tier === "free" && (
                    <div className="absolute inset-0 bg-[#080c14]/90 backdrop-blur-md flex flex-col items-center justify-center text-center p-6 space-y-4 z-40">
                      <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-full text-rose-400">
                        <Lock className="w-6 h-6" />
                      </div>
                      <h3 className="text-base font-bold text-slate-200">Observability Gated Systems</h3>
                      <p className="text-xs text-slate-400 max-w-md leading-relaxed">
                        To view active diagnostic telemetry, deploy monitoring configurations, or toggle core agent operations for your projects, you must upgrade your workspace subscription.
                      </p>
                      <button 
                        onClick={() => { setActiveTab("subscribe_plans"); setSelectedAgentDetail(null); }}
                        className="bg-emerald-600 hover:bg-emerald-500 text-emerald-950 text-xs font-bold py-2 px-4 rounded-lg transition-all"
                      >
                        Upgrade Subscription Tier
                      </button>
                    </div>
                  )}

                  {/* Header and back button */}
                  <button 
                    onClick={() => setSelectedAgentDetail(null)}
                    className="text-xs text-slate-400 hover:text-slate-200 flex items-center space-x-1.5 mb-2 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Agent Directory</span>
                  </button>

                  <div className="flex items-center space-x-4 border-b border-slate-850 pb-4">
                    <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400">
                      <selectedAgentDetail.icon className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-200">{selectedAgentDetail.name}</h2>
                      <p className="text-xs text-slate-500">{selectedAgentDetail.role}</p>
                    </div>
                  </div>

                  <div className="space-y-4 pt-2 text-xs">
                    <div className="space-y-1">
                      <h4 className="font-bold text-slate-400">Functional Purpose</h4>
                      <p className="text-slate-300 leading-relaxed">{selectedAgentDetail.description}</p>
                    </div>

                    <div className="space-y-1">
                      <h4 className="font-bold text-slate-400">Integration Architecture</h4>
                      <p className="text-slate-300 leading-relaxed">{selectedAgentDetail.workings}</p>
                    </div>

                    {/* Runtime Config Toggles (Only rendered for Pro/Enterprise) */}
                    <div className="border-t border-slate-850 pt-4 mt-6">
                      <div className="flex items-center justify-between bg-slate-950/60 p-4 border border-slate-850 rounded-xl">
                        <div className="space-y-1">
                          <span className="text-xs font-bold text-slate-200">Activate Diagnostic Loops</span>
                          <p className="text-[10px] text-slate-500">Run this agent on your organization's registered servers to process alerts.</p>
                        </div>
                        
                        {/* Simulation Toggle Switch */}
                        <div className="flex items-center space-x-3">
                          <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                            ACTIVE
                          </span>
                          <div className="w-10 h-6 bg-emerald-600 rounded-full p-1 cursor-pointer flex items-center justify-end">
                            <div className="w-4 h-4 bg-emerald-950 rounded-full shadow-md"></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 6: Admin View */}
              {activeTab === "admin" && user?.role === "admin" && (
                <div className="space-y-6">
                  {/* Admin cards stats */}
                  {adminStats && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex items-center space-x-4">
                        <div className="p-3 bg-emerald-500/10 rounded-xl text-emerald-400">
                          <Users className="w-6 h-6" />
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Total Accounts</span>
                          <h4 className="text-xl font-bold text-slate-200 mt-0.5">{adminStats.total_users} Users</h4>
                        </div>
                      </div>

                      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex items-center space-x-4">
                        <div className="p-3 bg-blue-500/10 rounded-xl text-blue-400">
                          <Grid className="w-6 h-6" />
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Active Projects</span>
                          <h4 className="text-xl font-bold text-slate-200 mt-0.5">{adminStats.total_projects} Clusters</h4>
                        </div>
                      </div>

                      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex items-center space-x-4">
                        <div className="p-3 bg-purple-500/10 rounded-xl text-purple-400">
                          <CreditCard className="w-6 h-6" />
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Paid Subscriptions</span>
                          <h4 className="text-xl font-bold text-slate-200 mt-0.5">{adminStats.active_subscriptions} Active Plans</h4>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                    {/* Left: Broadcast form and User list */}
                    <div className="xl:col-span-2 space-y-6">
                      {/* Broadcast Alert */}
                      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex flex-col space-y-4">
                        <h3 className="text-sm font-bold text-slate-300 flex items-center space-x-2">
                          <Send className="w-4 h-4 text-emerald-400" />
                          <span>Push System Global Broadcast</span>
                        </h3>

                        <form onSubmit={handleSendBroadcast} className="space-y-4">
                          {broadcastSuccess && (
                            <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs p-3 rounded-lg font-medium">
                              Alert broadcast successfully pushed to active user dashboards!
                            </div>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div className="md:col-span-1 space-y-1.5">
                              <label className="text-xs font-semibold text-slate-400">Alert Title</label>
                              <input 
                                type="text"
                                required
                                placeholder="e.g. Server Maintenance"
                                value={broadcastTitle}
                                onChange={(e) => setBroadcastTitle(e.target.value)}
                                className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2 px-3 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 transition-colors"
                              />
                            </div>
                            <div className="md:col-span-3 space-y-1.5">
                              <label className="text-xs font-semibold text-slate-400">Alert Message</label>
                              <input 
                                type="text"
                                required
                                placeholder="Write the announcement description..."
                                value={broadcastMessage}
                                onChange={(e) => setBroadcastMessage(e.target.value)}
                                className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2 px-3 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 transition-colors"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              className="bg-emerald-600 hover:bg-emerald-500 text-emerald-950 text-xs font-bold py-2 px-4 rounded-lg transition-colors flex items-center space-x-1.5"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Publish Alert Event</span>
                            </button>
                          </div>
                        </form>
                      </div>

                      {/* User subscriptions list */}
                      {adminStats && (
                        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex flex-col space-y-4">
                          <h3 className="text-sm font-bold text-slate-350 flex items-center space-x-2">
                            <Users className="w-4 h-4 text-emerald-400" />
                            <span>User Subscription Directory</span>
                          </h3>

                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                              <thead>
                                <tr className="border-b border-slate-800 text-slate-500">
                                  <th className="pb-3.5 font-semibold">User Email</th>
                                  <th className="pb-3.5 font-semibold">Plan Level</th>
                                  <th className="pb-3.5 font-semibold">Billing Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-850/60 text-slate-300">
                                {adminStats.all_subscriptions.map((sub, i) => (
                                  <tr key={i} className="hover:bg-slate-950/20">
                                    <td className="py-3 font-semibold text-slate-200">{sub.email}</td>
                                    <td className="py-3">
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                        sub.tier === "enterprise"
                                          ? "bg-blue-500/10 text-blue-400 border-blue-500/25"
                                          : sub.tier === "pro"
                                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                                          : "bg-slate-800 text-slate-400 border-slate-700/50"
                                      }`}>
                                        {sub.tier}
                                      </span>
                                    </td>
                                    <td className="py-3 capitalize text-slate-400">{sub.status}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right: Activity Rank logs */}
                    {adminStats && (
                      <div className="xl:col-span-1 bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex flex-col space-y-4">
                        <h3 className="text-sm font-bold text-slate-350 flex items-center space-x-2">
                          <Sliders className="w-4 h-4 text-emerald-400" />
                          <span>Activity Usage Ranking</span>
                        </h3>

                        <div className="space-y-3">
                          {adminStats.top_active_users.map((item, idx) => (
                            <div key={idx} className="bg-slate-950/40 border border-slate-800/80 rounded-lg p-3 flex items-center justify-between text-xs">
                              <div className="min-w-0">
                                <span className="text-[10px] font-bold text-slate-500">RANK #{idx+1}</span>
                                <h4 className="font-semibold text-slate-200 truncate w-36">{item.email}</h4>
                              </div>
                              <div className="text-right">
                                <span className="font-extrabold text-emerald-400">{item.activity_count}</span>
                                <span className="text-[9px] text-slate-500 block">requests logged</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Checkout Simulator Modal Pop */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-60">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-5 shadow-2xl relative">
            
            <div className="flex items-center justify-between border-b border-slate-850 pb-3">
              <div className="flex items-center space-x-2">
                <CreditCard className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-bold text-slate-200">Checkout Payment Simulator</h3>
              </div>
              <button 
                onClick={() => setShowPaymentModal(false)}
                className="text-slate-400 hover:text-slate-250 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>

            <div className="bg-slate-950 border border-slate-850 rounded-lg p-3 flex justify-between text-xs items-center">
              <div>
                <span className="text-[10px] text-slate-500 font-bold uppercase">SELECTED UPGRADE</span>
                <h4 className="font-bold text-slate-200 capitalize">{selectedPaymentTier} Plan</h4>
              </div>
              <span className="font-extrabold text-emerald-400 text-sm">
                {selectedPaymentTier === "pro" ? "$49.00" : "$199.00"}/mo
              </span>
            </div>

            <form onSubmit={handleCompleteSubscription} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-400">Cardholder Name</label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. John Doe"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-400">Card Number</label>
                <input 
                  type="text"
                  required
                  placeholder="1234 5678 1234 5678"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-400">Expiry (MM/YY)</label>
                  <input 
                    type="text"
                    required
                    placeholder="12/28"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-400">CVV</label>
                  <input 
                    type="password"
                    required
                    maxLength="3"
                    placeholder="***"
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={paymentLoading}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-emerald-950 font-bold py-2.5 rounded-lg transition-colors flex items-center justify-center space-x-1.5 disabled:opacity-50 mt-4"
              >
                {paymentLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-950" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>Authorize Simulated Payment</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Global alert / Announcement Pop-up notification modal */}
      {gatedAlert && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-70">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm p-6 text-center space-y-4 shadow-2xl relative">
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-emerald-400 w-fit mx-auto">
              <Info className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-200">{gatedAlert.title}</h3>
            <p className="text-xs text-slate-400 leading-relaxed">{gatedAlert.desc}</p>
            <button 
              onClick={() => setGatedAlert(null)}
              className="bg-emerald-600 hover:bg-emerald-500 text-emerald-950 text-xs font-bold py-2 px-6 rounded-lg transition-colors w-full"
            >
              Acknowledge
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Icons definitions components for the agents grid

function CpuIcon(props) {
  return <Cpu {...props} />;
}
function TerminalIcon(props) {
  return <Terminal {...props} />;
}
function GitBranchIcon(props) {
  return <GitBranch {...props} />;
}
function DatabaseIcon(props) {
  return <Database {...props} />;
}
function SearchIcon(props) {
  return <Search {...props} />;
}
function ShieldIcon(props) {
  return <Shield {...props} />;
}
function Cpu(props) {
  return (
    <svg className={props.className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect>
      <rect x="9" y="9" width="6" height="6"></rect>
      <line x1="9" y1="1" x2="9" y2="4"></line>
      <line x1="15" y1="1" x2="15" y2="4"></line>
      <line x1="9" y1="20" x2="9" y2="23"></line>
      <line x1="15" y1="20" x2="15" y2="23"></line>
      <line x1="20" y1="9" x2="23" y2="9"></line>
      <line x1="20" y1="15" x2="23" y2="15"></line>
      <line x1="1" y1="9" x2="4" y2="9"></line>
      <line x1="1" y1="15" x2="4" y2="15"></line>
    </svg>
  );
}

function GitBranch(props) {
  return (
    <svg className={props.className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <line x1="6" y1="3" x2="6" y2="15"></line>
      <circle cx="18" cy="6" r="3"></circle>
      <circle cx="6" cy="18" r="3"></circle>
      <path d="M18 9a9 9 0 0 1-9 9"></path>
    </svg>
  );
}

function Search(props) {
  return (
    <svg className={props.className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <circle cx="11" cy="11" r="8"></circle>
      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>
  );
}
function CheckCircle2Icon(props) {
  return (
    <svg className={props.className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
      <polyline points="22 4 12 14.01 9 11.01"></polyline>
    </svg>
  );
}
