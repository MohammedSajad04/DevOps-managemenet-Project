"use client";

import React from "react";
import { AlertTriangle, CheckCircle, ShieldAlert, Clock } from "lucide-react";

export default function IncidentList({ incidents, selectedIncidentId, onSelectIncident }) {
  
  const getSeverityColor = (severity) => {
    switch (severity?.toLowerCase()) {
      case "critical":
        return "bg-rose-500/10 text-rose-400 border border-rose-500/20";
      case "high":
        return "bg-orange-500/10 text-orange-400 border border-orange-500/20";
      case "medium":
        return "bg-amber-500/10 text-amber-400 border border-amber-500/20";
      default:
        return "bg-slate-500/10 text-slate-400 border border-slate-500/20";
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case "Resolved":
        return <CheckCircle className="w-4 h-4 text-emerald-400" />;
      case "Investigating":
        return <Clock className="w-4 h-4 text-amber-400 animate-spin" />;
      default:
        return <AlertTriangle className="w-4 h-4 text-rose-400" />;
    }
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex flex-col h-full space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <h3 className="text-sm font-bold text-slate-200">Incident Feed Logs</h3>
        <span className="bg-slate-800 text-slate-300 text-xs px-2 py-0.5 rounded-full font-semibold">
          {incidents.length} total
        </span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pr-1">
        {incidents.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center text-slate-500">
            <CheckCircle className="w-8 h-8 text-slate-700 mb-2" />
            <p className="text-xs font-semibold">No incidents detected. System is running healthy.</p>
          </div>
        ) : (
          incidents.map((incident) => {
            const isSelected = selectedIncidentId === incident.id;
            
            return (
              <button
                key={incident.id}
                onClick={() => onSelectIncident(incident)}
                className={`w-full text-left p-3.5 rounded-lg border transition-all flex flex-col space-y-2 relative overflow-hidden ${
                  isSelected 
                    ? "bg-slate-800/40 border-slate-600 shadow-md ring-1 ring-slate-700/30" 
                    : "bg-slate-900/40 border-slate-800/80 hover:bg-slate-800/20 hover:border-slate-750"
                }`}
              >
                {/* Visual marker bar for selected state */}
                {isSelected && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-500" />
                )}

                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center space-x-2">
                    {getStatusIcon(incident.status)}
                    <h4 className="text-sm font-semibold text-slate-200 line-clamp-1">
                      {incident.title}
                    </h4>
                  </div>
                  <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded ${getSeverityColor(incident.severity)}`}>
                    {incident.severity || "medium"}
                  </span>
                </div>

                <p className="text-xs text-slate-400 line-clamp-2 pl-6">
                  {incident.description}
                </p>

                <div className="flex items-center justify-between text-[10px] text-slate-500 pl-6 pt-1">
                  <span>ID: #{incident.id}</span>
                  <span>{new Date(incident.detected_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
