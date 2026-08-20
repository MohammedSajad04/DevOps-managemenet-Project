"use client";

import React from "react";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

export default function MetricChart({ data }) {
  // Format timestamps for display on x-axis
  const formattedData = [...data].reverse().map((d) => {
    const date = new Date(d.timestamp);
    return {
      ...d,
      timeLabel: date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      cpu: parseFloat(d.cpu_usage || d.cpu || 0).toFixed(1),
      memory: parseFloat(d.memory_usage || d.memory || 0).toFixed(1),
      network_rx_mb: ((d.network_rx || 0) / (1024 * 1024)).toFixed(2),
      network_tx_mb: ((d.network_tx || 0) / (1024 * 1024)).toFixed(2),
    };
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full">
      {/* CPU & Memory Chart */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex flex-col h-[320px]">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-300">CPU & Memory Utilization (%)</h3>
          <div className="flex space-x-4 text-xs">
            <span className="flex items-center text-emerald-400">
              <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full mr-1.5 inline-block"></span>
              CPU
            </span>
            <span className="flex items-center text-blue-400">
              <span className="w-2.5 h-2.5 bg-blue-500 rounded-full mr-1.5 inline-block"></span>
              Memory
            </span>
          </div>
        </div>
        
        <div className="flex-1 w-full text-xs">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={formattedData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorMem" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="timeLabel" stroke="#475569" tickLine={false} />
              <YAxis stroke="#475569" domain={[0, 100]} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", color: "#f8fafc" }}
                itemStyle={{ color: "#f8fafc" }}
              />
              <Area
                type="monotone"
                dataKey="cpu"
                name="CPU Usage (%)"
                stroke="#10b981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorCpu)"
              />
              <Area
                type="monotone"
                dataKey="memory"
                name="Memory Usage (%)"
                stroke="#3b82f6"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorMem)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Network Bandwidth Chart */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex flex-col h-[320px]">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-300">Network Bandwidth (MB/s)</h3>
          <div className="flex space-x-4 text-xs">
            <span className="flex items-center text-cyan-400">
              <span className="w-2.5 h-2.5 bg-cyan-500 rounded-full mr-1.5 inline-block"></span>
              Rx (Recv)
            </span>
            <span className="flex items-center text-violet-400">
              <span className="w-2.5 h-2.5 bg-violet-500 rounded-full mr-1.5 inline-block"></span>
              Tx (Sent)
            </span>
          </div>
        </div>

        <div className="flex-1 w-full text-xs">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={formattedData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
              <XAxis dataKey="timeLabel" stroke="#475569" tickLine={false} />
              <YAxis stroke="#475569" tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", color: "#f8fafc" }}
                itemStyle={{ color: "#f8fafc" }}
              />
              <Line
                type="monotone"
                dataKey="network_rx_mb"
                name="Rx Speed (MB/s)"
                stroke="#06b6d4"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="network_tx_mb"
                name="Tx Speed (MB/s)"
                stroke="#8b5cf6"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
