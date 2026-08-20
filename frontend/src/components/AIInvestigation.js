"use client";

import React, { useState } from "react";
import { 
  Cpu, 
  Terminal, 
  GitBranch, 
  Database, 
  Search, 
  Activity, 
  ShieldAlert, 
  Play, 
  CheckCircle, 
  Loader2,
  ChevronDown,
  ChevronUp
} from "lucide-react";

export default function AIInvestigation({ incident, onApprove, onResolve, actionLoading }) {
  const [expandedAgent, setExpandedAgent] = useState("root_cause");

  if (!incident) {
    return (
      <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-8 flex flex-col items-center justify-center text-center h-full">
        <Activity className="w-12 h-12 text-slate-600 mb-3 animate-pulse" />
        <p className="text-slate-400 font-medium">Select an incident from the history panel to view the AI Agent investigation trajectory.</p>
      </div>
    );
  }

  const analysis = incident.ai_analysis || {};

  // List of agents, their keys in ai_analysis, names, icons, and description
  const agents = [
    {
      key: "memory_agent",
      name: "Memory Agent (RAG)",
      icon: Database,
      color: "text-cyan-400",
      bg: "bg-cyan-500/10",
      desc: "Queries Qdrant for similar past incidents and resolutions."
    },
    {
      key: "monitoring_agent",
      name: "Monitoring Agent",
      icon: Cpu,
      color: "text-emerald-400",
      bg: "bg-emerald-500/10",
      desc: "Analyzes system CPU, Memory, Disk, and container load thresholds."
    },
    {
      key: "log_analysis_agent",
      name: "Log Analysis Agent",
      icon: Terminal,
      color: "text-amber-400",
      bg: "bg-amber-500/10",
      desc: "Scans service and docker daemon log feeds for stack traces."
    },
    {
      key: "deployment_agent",
      name: "Deployment Agent",
      icon: GitBranch,
      color: "text-indigo-400",
      bg: "bg-indigo-500/10",
      desc: "Correlates issues with repository pushes, tags, and commits."
    },
    {
      key: "root_cause",
      name: "Root Cause Agent",
      icon: Search,
      color: "text-rose-400",
      bg: "bg-rose-500/10",
      desc: "Synthesizes agent data feeds to diagnose the core failure point."
    },
    {
      key: "prediction",
      name: "Prediction Agent",
      icon: ShieldAlert,
      color: "text-purple-400",
      bg: "bg-purple-500/10",
      desc: "Forecasts incident escalation risks if left unchecked."
    },
    {
      key: "recommendation_steps",
      name: "Recommendation Agent",
      icon: CheckCircle,
      color: "text-sky-400",
      bg: "bg-sky-500/10",
      desc: "Compiles targeted, step-by-step remediation procedures."
    }
  ];

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6 flex flex-col h-full space-y-6">
      
      {/* Header */}
      <div className="border-b border-slate-800 pb-4">
        <div className="flex items-center justify-between">
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider ${
            incident.status === "Resolved" 
              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
              : incident.status === "Investigating"
              ? "bg-amber-500/10 text-amber-400 border border-amber-500/20 animate-pulse"
              : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
          }`}>
            {incident.status}
          </span>
          <span className="text-xs text-slate-500">
            Detected: {new Date(incident.detected_at).toLocaleString()}
          </span>
        </div>
        <h2 className="text-lg font-bold text-slate-200 mt-2">{incident.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{incident.description}</p>
      </div>

      {/* Trajectory Timeline of Agents */}
      <div className="flex-1 overflow-y-auto space-y-3 pr-2">
        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">AI Agent Investigation Trajectory</h3>
        
        {incident.status === "Investigating" ? (
          <div className="flex flex-col items-center justify-center p-8 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
            <p className="text-sm text-slate-400">Agentic Orchestrator is running diagnostics. Ingesting logs, executing memory query (RAG), and compiling root cause...</p>
          </div>
        ) : (
          agents.map((agent) => {
            const AgentIcon = agent.icon;
            const content = analysis[agent.key] || (agent.key === "root_cause" ? incident.root_cause : null) || "No diagnostic log recorded by this agent.";
            const isExpanded = expandedAgent === agent.key;

            return (
              <div 
                key={agent.key} 
                className={`border rounded-lg transition-all ${
                  isExpanded ? "border-slate-700 bg-slate-800/40" : "border-slate-800 bg-slate-900/40 hover:border-slate-700"
                }`}
              >
                <button
                  onClick={() => setExpandedAgent(isExpanded ? "" : agent.key)}
                  className="w-full flex items-center justify-between p-3.5 text-left"
                >
                  <div className="flex items-center space-x-3">
                    <div className={`p-2 rounded-lg ${agent.bg}`}>
                      <AgentIcon className={`w-4 h-4 ${agent.color}`} />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-slate-200">{agent.name}</h4>
                      <p className="text-xs text-slate-500">{agent.desc}</p>
                    </div>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>
                
                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-slate-800/60">
                    <pre className="text-xs text-slate-300 font-mono whitespace-pre-wrap leading-relaxed bg-slate-950/80 p-3 rounded-md border border-slate-900">
                      {content}
                    </pre>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Recommendation and Remediation action card */}
      {incident.status !== "Investigating" && (
        <div className="border-t border-slate-800 pt-4 mt-auto">
          <div className="bg-slate-950/80 border border-slate-850 rounded-xl p-4 space-y-4">
            <div>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">AI Proposed Action</h4>
              <p className="text-sm font-semibold text-slate-200 mt-1">{incident.recommendation || "Pending recommendation..."}</p>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="text-xs text-slate-500">
                Approval: <span className={`font-semibold ${
                  incident.approval_status === "Approved" ? "text-emerald-400" : "text-amber-400"
                }`}>{incident.approval_status}</span>
              </div>
              
              <div className="flex items-center space-x-3">
                {incident.status !== "Resolved" && (
                  <>
                    {incident.approval_status === "Pending" && (
                      <button
                        onClick={() => onApprove(incident.id)}
                        disabled={actionLoading}
                        className="bg-emerald-600 hover:bg-emerald-500 text-emerald-950 text-xs font-bold py-2 px-4 rounded-lg flex items-center space-x-1.5 transition-colors disabled:opacity-50"
                      >
                        {actionLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                        <span>Approve & Run</span>
                      </button>
                    )}
                    <button
                      onClick={() => onResolve(incident.id)}
                      disabled={actionLoading}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold py-2 px-4 rounded-lg flex items-center space-x-1.5 transition-colors disabled:opacity-50"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Clear Incident</span>
                    </button>
                  </>
                )}
                {incident.status === "Resolved" && (
                  <div className="text-xs text-emerald-400 flex items-center space-x-1 font-semibold">
                    <CheckCircle className="w-4 h-4" />
                    <span>Incident Resolved & Memory Vectorized</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
