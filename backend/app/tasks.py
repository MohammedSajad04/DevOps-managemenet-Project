import json
import requests
import redis
from celery import shared_task
from sqlalchemy.orm import Session
from app.database import SessionLocal
from app.models import Metric, Incident, Server, LogEntry
from app.config import settings

def publish_event_sync(event_type: str, payload: dict):
    """Synchronous helper for Celery workers to broadcast updates via Redis PubSub."""
    try:
        r = redis.Redis.from_url(settings.REDIS_URL)
        event = {"type": event_type, "data": payload}
        r.publish("sparda-events", json.dumps(event))
    except Exception as e:
        print(f"Failed to publish event sync to Redis: {e}")

@shared_task(name="app.tasks.check_metrics_anomaly")
def check_metrics_anomaly(metric_id: int):
    db = SessionLocal()
    try:
        metric = db.query(Metric).filter(Metric.id == metric_id).first()
        if not metric:
            return

        server = db.query(Server).filter(Server.id == metric.server_id).first()
        if not server:
            return

        # Simple threshold evaluations
        is_anomaly = False
        reasons = []

        if metric.cpu_usage > 85.0:
            is_anomaly = True
            reasons.append(f"High CPU utilization: {metric.cpu_usage:.1f}%")
        
        if metric.memory_usage > 85.0:
            is_anomaly = True
            reasons.append(f"High Memory utilization: {metric.memory_usage:.1f}%")

        if metric.disk_usage > 90.0:
            is_anomaly = True
            reasons.append(f"High Disk utilization: {metric.disk_usage:.1f}%")

        # Check for container health anomalies (if container exited or restarted frequently)
        if metric.container_stats:
            for container in metric.container_stats:
                status = container.get("status", "").lower()
                if "exit" in status or "dead" in status or container.get("restarts", 0) > 3:
                    is_anomaly = True
                    reasons.append(f"Container anomaly in '{container.get('name')}': status is '{status}'")

        if is_anomaly:
            # Check if there's already an active (unresolved) incident for this server
            active_incident = db.query(Incident).filter(
                Incident.server_id == server.id,
                Incident.status.in_(["Investigating", "Open"])
            ).first()

            if not active_incident:
                # Create new incident
                title = f"System Anomaly on {server.name}"
                description = "; ".join(reasons)
                
                incident = Incident(
                    server_id=server.id,
                    title=title,
                    description=description,
                    status="Investigating",
                    severity="high" if len(reasons) > 1 else "medium"
                )
                db.add(incident)
                db.commit()
                db.refresh(incident)

                print(f"Anomaly detected! Created Incident ID {incident.id} for server {server.name}")

                # Notify frontend about the new incident
                publish_event_sync("incident_detected", {
                    "id": incident.id,
                    "server_id": server.id,
                    "server_name": server.name,
                    "title": incident.title,
                    "description": incident.description,
                    "status": incident.status,
                    "detected_at": incident.detected_at.isoformat()
                })

                # Trigger the Agentic AI orchestrator task
                trigger_ai_investigation.delay(incident.id)

    except Exception as e:
        print(f"Error in anomaly detection task: {e}")
    finally:
        db.close()

@shared_task(name="app.tasks.trigger_ai_investigation")
def trigger_ai_investigation(incident_id: int):
    db = SessionLocal()
    try:
        incident = db.query(Incident).filter(Incident.id == incident_id).first()
        if not incident:
            return

        server = db.query(Server).filter(Server.id == incident.server_id).first()
        if not server:
            return

        # Gather context (last 5 metrics and last 20 logs) to send to the AI service
        recent_metrics = db.query(Metric).filter(Metric.server_id == server.id)\
                           .order_by(Metric.timestamp.desc()).limit(5).all()
        recent_logs = db.query(LogEntry).filter(LogEntry.server_id == server.id)\
                        .order_by(LogEntry.timestamp.desc()).limit(20).all()

        metrics_data = [{
            "timestamp": m.timestamp.isoformat(),
            "cpu": m.cpu_usage,
            "memory": m.memory_usage,
            "disk": m.disk_usage,
            "network_rx": m.network_rx,
            "network_tx": m.network_tx,
            "containers": m.container_stats
        } for m in recent_metrics]

        logs_data = [{
            "timestamp": l.timestamp.isoformat(),
            "service": l.service_name,
            "level": l.level,
            "message": l.message
        } for l in recent_logs]

        # Prepare AI orchestration payload
        payload = {
            "incident_id": incident.id,
            "server_id": server.id,
            "server_name": server.name,
            "anomaly_description": incident.description,
            "metrics": metrics_data,
            "logs": logs_data
        }

        # Send request to AI microservice
        print(f"Calling AI service for Incident ID {incident.id} analysis...")
        response = requests.post(
            f"{settings.AI_SERVICE_URL}/api/v1/analyze",
            json=payload,
            timeout=60.0 # AI reasoning with multiple agents can take some time
        )

        if response.status_code == 200:
            result = response.json()
            
            # Update incident with AI findings
            incident.status = "Open"  # Transition from Investigating to Open
            incident.ai_analysis = result.get("analysis")
            incident.recommendation = result.get("recommendation")
            incident.severity = result.get("severity", incident.severity)
            db.commit()

            print(f"AI analysis completed for Incident ID {incident.id}")

            # Notify frontend that the investigation is finished
            publish_event_sync("incident_updated", {
                "id": incident.id,
                "server_id": server.id,
                "server_name": server.name,
                "title": incident.title,
                "description": incident.description,
                "status": incident.status,
                "severity": incident.severity,
                "ai_analysis": incident.ai_analysis,
                "recommendation": incident.recommendation,
                "detected_at": incident.detected_at.isoformat(),
                "approval_status": incident.approval_status
            })
        else:
            print(f"AI Service error for Incident ID {incident.id}: {response.text}")
            incident.status = "Open"
            incident.recommendation = "AI Analysis service was unavailable. Please manually check the server logs."
            db.commit()

            publish_event_sync("incident_updated", {
                "id": incident.id,
                "server_id": server.id,
                "server_name": server.name,
                "title": incident.title,
                "description": incident.description,
                "status": incident.status,
                "severity": incident.severity,
                "recommendation": incident.recommendation,
                "detected_at": incident.detected_at.isoformat(),
                "approval_status": incident.approval_status
            })

    except Exception as e:
        print(f"Error in Celery AI investigation task: {e}")
        incident.status = "Open"
        incident.recommendation = f"Failed to perform AI analysis: {str(e)}"
        db.commit()
    finally:
        db.close()
