"use client";

import React, { useState } from "react";
import { Server, Shield, Copy, Check, Loader2, ArrowRight } from "lucide-react";

export default function ServerRegister({ servers, onRegister, registerLoading }) {
  const [name, setName] = useState("");
  const [ipAddress, setIpAddress] = useState("");
  const [newServer, setNewServer] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.strip && !name) return;
    
    const result = await onRegister({ name, ip_address: ipAddress || "127.0.0.1" });
    if (result) {
      setNewServer(result);
      setName("");
      setIpAddress("");
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 w-full">
      {/* List Registered Servers */}
      <div className="xl:col-span-1 bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex flex-col space-y-4">
        <h3 className="text-sm font-bold text-slate-200 border-b border-slate-800 pb-3 flex items-center space-x-2">
          <Server className="w-4 h-4 text-emerald-400" />
          <span>Registered Hosts ({servers.length})</span>
        </h3>

        <div className="flex-1 overflow-y-auto space-y-3 max-h-[420px] pr-1">
          {servers.map((srv) => (
            <div key={srv.id} className="bg-slate-950/40 border border-slate-800/80 rounded-lg p-3.5 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <span className="relative flex h-2.5 w-2.5">
                  {srv.status === "online" && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  )}
                  <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    srv.status === "online" ? "bg-emerald-500" : "bg-slate-600"
                  }`}></span>
                </span>
                <div>
                  <h4 className="text-sm font-semibold text-slate-200">{srv.name}</h4>
                  <p className="text-xs text-slate-500">{srv.ip_address || "Local Node"}</p>
                </div>
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded font-semibold border ${
                srv.status === "online" 
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" 
                  : "bg-slate-800 text-slate-400 border-slate-700/50"
              }`}>
                {srv.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Add New Server */}
      <div className="xl:col-span-2 bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex flex-col space-y-5">
        <h3 className="text-sm font-bold text-slate-200 border-b border-slate-800 pb-3 flex items-center space-x-2">
          <Shield className="w-4 h-4 text-emerald-400" />
          <span>Register New Infrastructure Host</span>
        </h3>

        {!newServer ? (
          <form onSubmit={handleSubmit} className="space-y-4 max-w-lg">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-400">Server Node Label</label>
              <input
                type="text"
                required
                placeholder="e.g. Production Web Host A"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2 px-3 text-sm text-slate-200 focus:outline-none focus:border-emerald-500 transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-400">IP Address (Optional)</label>
              <input
                type="text"
                placeholder="e.g. 192.168.1.50"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2 px-3 text-sm text-slate-200 focus:outline-none focus:border-emerald-500 transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={registerLoading}
              className="bg-emerald-600 hover:bg-emerald-500 text-emerald-950 text-xs font-bold py-2.5 px-4 rounded-lg flex items-center space-x-2 transition-colors disabled:opacity-50"
            >
              {registerLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Generate Agent Credentials</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-lg p-4 space-y-2">
              <h4 className="text-sm font-semibold text-emerald-400">Host Registered Successfully!</h4>
              <p className="text-xs text-slate-400">Sentinel Monitoring Agent credentials generated. Please configure the monitoring agent on your production machine using the token below.</p>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                <span className="text-xs font-semibold text-slate-400">Agent Configuration Token</span>
                <button
                  onClick={() => copyToClipboard(newServer.agent_token)}
                  className="text-slate-400 hover:text-slate-200 flex items-center space-x-1 text-xs"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span className={copied ? "text-emerald-400 font-semibold" : ""}>{copied ? "Copied!" : "Copy"}</span>
                </button>
              </div>
              <div className="text-xs font-mono text-emerald-400 break-all select-all bg-slate-900 p-2.5 rounded border border-slate-800/50">
                {newServer.agent_token}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Quick Start Setup Command</h4>
              <p className="text-xs text-slate-500">Run the prebuilt Docker container on your host target, passing the WebSocket URI and credentials:</p>
              <div className="bg-slate-950/80 border border-slate-850 rounded-lg p-3 font-mono text-xs text-slate-300 relative">
                <button
                  onClick={() => copyToClipboard(`docker run -d --name sparda-agent \\\n  -e BACKEND_WS_URL=ws://localhost:8000/api/v1/ws/agent \\\n  -e AGENT_TOKEN=${newServer.agent_token} \\\n  -v /var/run/docker.sock:/var/run/docker.sock \\\n  sparda-monitoring-agent:latest`)}
                  className="absolute right-3 top-3 text-slate-500 hover:text-slate-300"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <pre className="whitespace-pre-wrap leading-relaxed select-all">
{`docker run -d --name sparda-agent \\
  -e BACKEND_WS_URL=ws://localhost:8000/api/v1/ws/agent \\
  -e AGENT_TOKEN=${newServer.agent_token} \\
  -v /var/run/docker.sock:/var/run/docker.sock \\
  sparda-monitoring-agent:latest`}
                </pre>
              </div>
            </div>

            <button
              onClick={() => setNewServer(null)}
              className="text-xs text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700 py-1.5 px-3 rounded-lg transition-colors"
            >
              Register Another Server
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
