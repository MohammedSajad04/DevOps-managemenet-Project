from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    ENV: str = "development"
    GEMINI_API_KEY: str = ""
    QDRANT_HOST: str = "qdrant"
    QDRANT_PORT: int = 6333
    QDRANT_URL: str = "http://qdrant:6333"
    BACKEND_URL: str = "http://backend:8000"

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()
