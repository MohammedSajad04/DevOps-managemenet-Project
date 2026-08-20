from google import genai
from qdrant_client.models import PointStruct
from app.config import settings
from app.vector_store import get_qdrant_client
import uuid
import json

def get_gemini_client() -> genai.Client:
    return genai.Client(api_key=settings.GEMINI_API_KEY)

def get_embedding(text: str) -> list:
    """Generate dense text embeddings using Gemini text-embedding-004."""
    if not settings.GEMINI_API_KEY:
        print("WARNING: GEMINI_API_KEY is not configured. Returning mock embedding vector.")
        # Return dummy vector of 768 dimensions
        return [0.0] * 768

    try:
        client = get_gemini_client()
        response = client.models.embed_content(
            model="text-embedding-004",
            contents=text
        )
        return response.embeddings[0].values
    except Exception as e:
        print(f"Error generating embedding from Gemini: {e}")
        return [0.0] * 768

def store_incident_memory(incident_id: int, title: str, description: str, ai_analysis: dict, resolution: str):
    """Store resolved incident metadata and vector inside Qdrant."""
    try:
        client = get_qdrant_client()
        
        # Build document text representing the incident summary
        document_text = f"Incident Title: {title}\nDescription: {description}\nResolution: {resolution}"
        if ai_analysis and "root_cause" in ai_analysis:
            document_text += f"\nRoot Cause Analysis: {ai_analysis['root_cause']}"
            
        vector = get_embedding(document_text)
        point_id = str(uuid.uuid4())
        
        payload = {
            "incident_id": incident_id,
            "title": title,
            "description": description,
            "ai_analysis": ai_analysis,
            "resolution": resolution,
            "document": document_text
        }
        
        client.upsert(
            collection_name="sparda-incidents",
            points=[
                PointStruct(
                    id=point_id,
                    vector=vector,
                    payload=payload
                )
            ]
        )
        print(f"Saved incident {incident_id} into Qdrant memory.")
    except Exception as e:
        print(f"Failed to store incident memory in Qdrant: {e}")

def search_incident_memory(query_text: str, limit: int = 3) -> list:
    """Retrieve similar past incidents using Vector Similarity Search."""
    try:
        client = get_qdrant_client()
        vector = get_embedding(query_text)
        
        results = client.search(
            collection_name="sparda-incidents",
            query_vector=vector,
            limit=limit
        )
        
        memories = []
        for hit in results:
            memories.append({
                "score": hit.score,
                "incident_id": hit.payload.get("incident_id"),
                "title": hit.payload.get("title"),
                "description": hit.payload.get("description"),
                "resolution": hit.payload.get("resolution"),
                "root_cause": hit.payload.get("ai_analysis", {}).get("root_cause", "N/A")
            })
        return memories
    except Exception as e:
        print(f"Failed to search Qdrant memory: {e}")
        return []
