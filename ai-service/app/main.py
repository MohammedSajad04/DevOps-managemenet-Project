from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Dict, Any, Optional

from app.vector_store import init_vector_store
from app.RAG import store_incident_memory, search_incident_memory
from app.agents.orchestrator import AgenticOrchestrator

app = FastAPI(
    title="Sparda (Sentinel AI) AI Service",
    version="1.0.0",
    docs_url="/docs"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup_event():
    # Setup Qdrant collection
    init_vector_store()

# --- Request Schemas ---

class MetricPayload(BaseModel):
    timestamp: str
    cpu: float
    memory: float
    disk: float
    network_rx: float
    network_tx: float
    containers: Optional[List[Dict[str, Any]]] = None

class LogPayload(BaseModel):
    timestamp: str
    service: Optional[str] = None
    level: str
    message: str

class IncidentAnalyzePayload(BaseModel):
    incident_id: int
    server_id: int
    server_name: str
    anomaly_description: str
    metrics: List[MetricPayload]
    logs: List[LogPayload]

class MemoryStorePayload(BaseModel):
    incident_id: int
    title: str
    description: str
    ai_analysis: Optional[Dict[str, Any]] = None
    resolution: str

# --- Endpoints ---

@app.get("/api/v1/health")
def health_check():
    return {"status": "healthy", "service": "ai-service"}

@app.post("/api/v1/analyze")
def analyze_incident(payload: IncidentAnalyzePayload):
    try:
        orchestrator = AgenticOrchestrator()
        result = orchestrator.analyze_incident(payload.dict())
        return result
    except Exception as e:
        print(f"Exception during incident analysis: {e}")
        raise HTTPException(status_code=500, detail=f"AI Service error: {str(e)}")

@app.post("/api/v1/memory/store")
def store_memory(payload: MemoryStorePayload):
    try:
        store_incident_memory(
            incident_id=payload.incident_id,
            title=payload.title,
            description=payload.description,
            ai_analysis=payload.ai_analysis,
            resolution=payload.resolution
        )
        return {"status": "success", "message": "Incident memory indexed successfully."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/v1/memory/query")
def query_memory(query: str, limit: int = 3):
    try:
        results = search_incident_memory(query, limit=limit)
        return {"query": query, "results": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
