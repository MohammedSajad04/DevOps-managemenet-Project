import json
import asyncio
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query, Depends
from sqlalchemy.orm import Session
import redis.asyncio as aioredis
from app.database import SessionLocal
from app.models import Server, Metric, LogEntry
from app.config import settings

router = APIRouter()

# Keep track of active connections
class ConnectionManager:
    def __init__(self):
        self.active_agents = {}  # server_id: websocket
        self.active_frontends = set()

    async def connect_agent(self, server_id: int, websocket: WebSocket):
        await websocket.accept()
        self.active_agents[server_id] = websocket

    def disconnect_agent(self, server_id: int):
        if server_id in self.active_agents:
            del self.active_agents[server_id]

    async def connect_frontend(self, websocket: WebSocket):
        await websocket.accept()
        self.active_frontends.add(websocket)

    def disconnect_frontend(self, websocket: WebSocket):
        if websocket in self.active_frontends:
            self.active_frontends.remove(websocket)

    async def send_to_agent(self, server_id: int, message: dict):
        if server_id in self.active_agents:
            await self.active_agents[server_id].send_json(message)

    async def broadcast_frontend(self, message: dict):
        disconnected = []
        for ws in self.active_frontends:
            try:
                await ws.send_json(message)
            except Exception:
                disconnected.append(ws)
        for ws in disconnected:
            self.active_frontends.remove(ws)

manager = ConnectionManager()

# Background task to listen to Redis pub/sub channel and broadcast to frontends
async def redis_pubsub_listener():
    pubsub = None
    while True:
        try:
            r = aioredis.from_url(settings.REDIS_URL)
            pubsub = r.pubsub()
            await pubsub.subscribe("sparda-events")
            print("Successfully subscribed to Redis channel: sparda-events")
            async for message in pubsub.listen():
                if message["type"] == "message":
                    data = json.loads(message["data"])
                    await manager.broadcast_frontend(data)
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"Redis PubSub Error: {e}. Reconnecting in 5s...")
            await asyncio.sleep(5)
        finally:
            if pubsub:
                try:
                    await pubsub.close()
                except Exception:
                    pass

# Helper to publish events to Redis
async def publish_event(event_type: str, payload: dict):
    try:
        r = aioredis.from_url(settings.REDIS_URL)
        event = {"type": event_type, "data": payload}
        await r.publish("sparda-events", json.dumps(event))
        await r.close()
    except Exception as e:
        print(f"Failed to publish event to Redis: {e}")

@router.websocket("/ws/agent")
async def agent_websocket(websocket: WebSocket, token: str = Query(...)):
    db = SessionLocal()
    try:
        # Validate agent token
        server = db.query(Server).filter(Server.agent_token == token).first()
        if not server:
            print(f"Agent connection rejected: Invalid token {token}")
            await websocket.close(code=4003)
            return

        server_id = server.id
        # Update server status to online
        server.status = "online"
        db.commit()

        await manager.connect_agent(server_id, websocket)
        print(f"Agent connected: Server {server.name} (ID: {server_id})")

        # Notify frontend
        await publish_event("server_status", {"server_id": server_id, "status": "online"})

        # Import celery task here to avoid circular imports
        from app.tasks import check_metrics_anomaly

        while True:
            # Expecting messages to be JSON
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "metrics":
                # Save to DB
                metric_entry = Metric(
                    server_id=server_id,
                    cpu_usage=data.get("cpu_usage", 0.0),
                    memory_usage=data.get("memory_usage", 0.0),
                    disk_usage=data.get("disk_usage", 0.0),
                    network_rx=data.get("network_rx", 0.0),
                    network_tx=data.get("network_tx", 0.0),
                    container_stats=data.get("container_stats", [])
                )
                db.add(metric_entry)
                db.commit()
                db.refresh(metric_entry)

                # Broadcast metrics to frontend
                await publish_event("metrics", {
                    "server_id": server_id,
                    "timestamp": metric_entry.timestamp.isoformat(),
                    "cpu_usage": metric_entry.cpu_usage,
                    "memory_usage": metric_entry.memory_usage,
                    "disk_usage": metric_entry.disk_usage,
                    "network_rx": metric_entry.network_rx,
                    "network_tx": metric_entry.network_tx,
                    "container_stats": metric_entry.container_stats
                })

                # Trigger anomaly detection task asynchronously via Celery
                check_metrics_anomaly.delay(metric_entry.id)

            elif msg_type == "logs":
                log_entries = data.get("entries", [])
                for entry in log_entries:
                    log_db = LogEntry(
                        server_id=server_id,
                        service_name=entry.get("service_name"),
                        level=entry.get("level", "INFO"),
                        message=entry.get("message", "")
                    )
                    db.add(log_db)
                db.commit()

                # Notify frontend about new logs
                await publish_event("logs", {
                    "server_id": server_id,
                    "count": len(log_entries)
                })

    except WebSocketDisconnect:
        print(f"Agent disconnected: Server ID {server_id}")
        manager.disconnect_agent(server_id)
        # Update server status to offline
        server = db.query(Server).filter(Server.id == server_id).first()
        if server:
            server.status = "offline"
            db.commit()
            await publish_event("server_status", {"server_id": server_id, "status": "offline"})
    except Exception as e:
        print(f"WebSocket error in agent connection: {e}")
    finally:
        db.close()

@router.websocket("/ws/frontend")
async def frontend_websocket(websocket: WebSocket):
    await manager.connect_frontend(websocket)
    print("Frontend client connected via WebSocket")
    try:
        while True:
            # Just keep the connection open, listen for optional commands from frontend
            data = await websocket.receive_text()
            # If the frontend approves a remediation action, execute it via the agent
            try:
                cmd_data = json.loads(data)
                if cmd_data.get("action") == "approve_remediation":
                    server_id = cmd_data.get("server_id")
                    command = cmd_data.get("command")
                    print(f"Sending approved remediation to Agent {server_id}: {command}")
                    await manager.send_to_agent(server_id, {
                        "type": "remediate",
                        "command": command,
                        "incident_id": cmd_data.get("incident_id")
                    })
            except Exception as ex:
                print(f"Error parsing frontend websocket message: {ex}")
    except WebSocketDisconnect:
        print("Frontend client disconnected")
        manager.disconnect_frontend(websocket)
    except Exception as e:
        print(f"WebSocket error in frontend connection: {e}")
        manager.disconnect_frontend(websocket)
