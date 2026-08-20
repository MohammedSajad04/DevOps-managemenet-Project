from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams
from app.config import settings

def get_qdrant_client() -> QdrantClient:
    return QdrantClient(host=settings.QDRANT_HOST, port=settings.QDRANT_PORT)

def init_vector_store():
    """Initializes the Qdrant database collection for storing resolved incidents."""
    try:
        client = get_qdrant_client()
        collection_name = "sparda-incidents"
        
        # Check if collection exists
        collections = client.get_collections().collections
        exists = any(c.name == collection_name for c in collections)
        
        if not exists:
            # Gemini text-embedding-004 has 768 dimensions
            client.create_collection(
                collection_name=collection_name,
                vectors_config=VectorParams(size=768, distance=Distance.COSINE),
            )
            print(f"Created Qdrant collection: {collection_name}")
        else:
            print(f"Qdrant collection '{collection_name}' already exists.")
    except Exception as e:
        print(f"Failed to connect or initialize Qdrant: {e}")
