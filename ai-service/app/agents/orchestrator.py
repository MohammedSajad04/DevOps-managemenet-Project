import json
from google import genai
from app.config import settings
from app.RAG import search_incident_memory

class AgenticOrchestrator:
    def __init__(self):
        self.api_key = settings.GEMINI_API_KEY
        if self.api_key:
            self.client = genai.Client(api_key=self.api_key)
            self.model = "gemini-1.5-flash"
        else:
            self.client = None
            print("WARNING: GEMINI_API_KEY not configured. Running in local simulation mode.")

    def run_agent_prompt(self, system_instruction: str, prompt: str) -> str:
        """Helper to invoke Gemini API with a specific system instruction and prompt."""
        if not self.client:
            # Simulation response fallback will be handled by the caller
            return ""
        
        try:
            response = self.client.models.generate_content(
                model=self.model,
                contents=prompt,
                config={
                    "system_instruction": system_instruction,
                    "temperature": 0.2
                }
            )
            return response.text.strip()
        except Exception as e:
            print(f"Gemini API execution error: {e}")
            return f"Agent reasoning error: {str(e)}"

    def analyze_incident(self, incident_payload: dict) -> dict:
        server_name = incident_payload.get("server_name")
        anomaly = incident_payload.get("anomaly_description", "")
        metrics = incident_payload.get("metrics", [])
        logs = incident_payload.get("logs", [])

        # Step 1: Memory Agent (RAG)
        # Search Qdrant for similar incidents
        print("AI Orchestrator: Invoking Memory Agent (RAG)")
        past_incidents = search_incident_memory(anomaly, limit=2)
        past_incidents_text = ""
        if past_incidents:
            for idx, pi in enumerate(past_incidents):
                past_incidents_text += f"\nIncident {idx+1}: {pi['title']}\nDescription: {pi['description']}\nResolution: {pi['resolution']}\nRoot Cause: {pi['root_cause']}\n"
        else:
            past_incidents_text = "No similar past incidents found in memory store."

        # If API key is not present, return simulated analysis
        if not self.client:
            return self._generate_simulation_response(server_name, anomaly, metrics, logs, past_incidents_text)

        # Step 2: Monitoring Agent
        print("AI Orchestrator: Invoking Monitoring Agent")
        monitoring_system = "You are a DevOps Monitoring Agent. Analyze the metric logs and flag abnormalities."
        monitoring_prompt = f"Server Name: {server_name}\nAnomaly Alert: {anomaly}\nRecent Metrics Logs:\n{json.dumps(metrics, indent=2)}\n\nSummarize the metric health anomalies concisely."
        monitoring_summary = self.run_agent_prompt(monitoring_system, monitoring_prompt)

        # Step 3: Log Analysis Agent
        print("AI Orchestrator: Invoking Log Analysis Agent")
        log_system = "You are a Log Analysis Agent. Scan application logs for errors, core exceptions, and warnings."
        log_prompt = f"Server Name: {server_name}\nRecent System and Application Logs:\n{json.dumps(logs, indent=2)}\n\nIdentify and list the key errors or traceback exceptions in these logs."
        log_summary = self.run_agent_prompt(log_system, log_prompt)

        # Step 4: Deployment Agent
        print("AI Orchestrator: Invoking Deployment Agent")
        # We simulate GitHub deployment metadata checking since we run locally
        deployment_system = "You are a Deployment Agent. Assess recent git deployments and match with current server errors."
        deployment_prompt = f"Server Name: {server_name}\nIncident Alert: {anomaly}\nLogs Summary: {log_summary}\nWe detected a mock production deployment v1.0.4 representing Git commit 'cf84da2: update database connection pool configuration' 10 minutes ago.\n\nAssess if this recent deployment could be related to the server anomaly."
        deployment_summary = self.run_agent_prompt(deployment_system, deployment_prompt)

        # Step 5: Root Cause Agent
        print("AI Orchestrator: Invoking Root Cause Agent")
        rc_system = "You are a DevOps Root Cause Analysis Agent. Correlate metrics, log warnings, recent deployments, and historical resolutions to isolate the exact root cause of the incident."
        rc_prompt = f"""
Server Name: {server_name}
Anomaly Alert: {anomaly}

[Agent Reports]
- Monitoring Agent Metrics Analysis: {monitoring_summary}
- Log Analysis Agent findings: {log_summary}
- Deployment Agent findings: {deployment_summary}
- Memory Agent (RAG Similar Cases): {past_incidents_text}

Analyze the data and summarize:
1. What is the root cause?
2. How do the log exceptions correlate with the metrics?
"""
        root_cause = self.run_agent_prompt(rc_system, rc_prompt)

        # Step 6: Prediction Agent
        print("AI Orchestrator: Invoking Prediction Agent")
        pred_system = "You are a Failure Prediction Agent. Analyze the current system status and forecast escalation risks."
        pred_prompt = f"Server Name: {server_name}\nAnomaly: {anomaly}\nRoot Cause: {root_cause}\nMetrics: {monitoring_summary}\n\nPredict the failure escalation risk level (low/medium/high/critical) and outline what will happen if no action is taken."
        prediction = self.run_agent_prompt(pred_system, pred_prompt)

        # Step 7: Recommendation Agent
        print("AI Orchestrator: Invoking Recommendation Agent")
        rec_system = "You are a Remediation and Recommendation Agent. Generate concrete resolution steps."
        rec_prompt = f"""
Server Name: {server_name}
Root Cause: {root_cause}
Failure Prediction: {prediction}

Based on the root cause and prediction:
1. Provide a single line recommendation of what action should be taken (e.g. 'Rollback the last deployment' or 'Restart the web application service container').
2. Provide a detailed bulleted list of recovery steps.
"""
        recommendation_report = self.run_agent_prompt(rec_system, rec_prompt)

        # Parse final severity
        severity = "medium"
        if "critical" in prediction.lower() or "critical" in anomaly.lower():
            severity = "critical"
        elif "high" in prediction.lower() or "high" in anomaly.lower():
            severity = "high"

        # Construct final analysis payload
        analysis = {
            "monitoring_agent": monitoring_summary,
            "log_analysis_agent": log_summary,
            "deployment_agent": deployment_summary,
            "memory_agent": past_incidents_text,
            "root_cause": root_cause,
            "prediction": prediction,
            "recommendation_steps": recommendation_report
        }

        # Extracted simple action statement (e.g., first line of recommendation)
        recommendation_lines = recommendation_report.split("\n")
        simple_recommendation = recommendation_lines[0].replace("Recommendation:", "").strip() if recommendation_lines else "Manually investigate and restart container."

        return {
            "analysis": analysis,
            "recommendation": simple_recommendation or recommendation_report,
            "severity": severity
        }

    def _generate_simulation_response(self, server_name: str, anomaly: str, metrics: list, logs: list, past_incidents: str) -> dict:
        """Generates a high-quality mock response analyzing logs/metrics heuristically."""
        print("AI Orchestrator: Running in simulation mode (No Gemini API Key)")
        
        # Analyze metrics heuristically
        cpu = metrics[0].get("cpu", 0.0) if metrics else 0.0
        memory = metrics[0].get("memory", 0.0) if metrics else 0.0
        
        monitoring_summary = f"Detected anomaly on server {server_name}. CPU usage is elevated at {cpu}%, Memory usage is at {memory}%."
        
        # Analyze logs heuristically
        log_errors = []
        for log in logs:
            if log.get("level") in ["ERROR", "CRITICAL"] or "error" in log.get("message", "").lower():
                log_errors.append(f"[{log.get('service')}] {log.get('message')}")
        
        if log_errors:
            log_summary = "Critical exceptions identified in log feed:\n" + "\n".join(log_errors[:3])
        else:
            log_summary = "No obvious ERROR level logs detected in the recent logs stream."

        # Deployment analysis
        deployment_summary = "Recent deployment 'v1.0.4' (Git hash cf84da2: update database connection pool) was deployed 10 minutes ago, closely correlating with the onset of DB connection logs."

        # Root cause
        if "connection" in log_summary.lower() or "database" in log_summary.lower():
            root_cause = "Database Connection Timeout/Loss. The application container is unable to connect to PostgreSQL. This matches the recent deployment 'v1.0.4' which modified the database connection pools, likely setting an invalid address, credentials, or pool size."
            prediction = "High Risk. The web application container will continue to reject API requests (HTTP 500 errors). Cascading failures will occur as worker processes exhaust retries."
            recommendation = "Rollback the last deployment (v1.0.4) to restore the previous stable database configuration."
            rec_steps = "1. Revert Git commit cf84da2\n2. Trigger rollback deployment via Docker Compose\n3. Verify database connectivity"
        else:
            root_cause = "Resource depletion. Host server is experiencing CPU/Memory resource constraints."
            prediction = "Medium Risk. Application response latency will degrade. Server may trigger OOM (Out Of Memory) killer on vital docker processes."
            recommendation = "Restart the web application service container to free up leaked memory allocations."
            rec_steps = "1. Execute 'docker restart sparda-monitoring-agent'\n2. Monitor RAM metrics to confirm degradation is resolved."

        analysis = {
            "monitoring_agent": monitoring_summary,
            "log_analysis_agent": log_summary,
            "deployment_agent": deployment_summary,
            "memory_agent": past_incidents,
            "root_cause": root_cause,
            "prediction": prediction,
            "recommendation_steps": rec_steps
        }

        return {
            "analysis": analysis,
            "recommendation": recommendation,
            "severity": "high" if "high" in prediction.lower() else "medium"
        }
