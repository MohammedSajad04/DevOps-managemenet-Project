from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    ENV: str = "development"
    DATABASE_URL: str = "postgresql://sparda_user:sparda_password@postgres:5432/sparda_db"
    REDIS_URL: str = "redis://redis:6379/0"
    CELERY_BROKER_URL: str = "redis://redis:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://redis:6379/0"
    JWT_SECRET_KEY: str = "sparda_super_secret_dev_key"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    AI_SERVICE_URL: str = "http://ai-service:8001"

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()
