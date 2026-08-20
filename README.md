# Sparda (Sentinel AI) - Autonomous DevOps Monitoring & Intelligence Platform

Sparda is an agentic AI-driven observability platform designed to continuously monitor system infrastructure, analyze metrics and log feeds, automatically run incident diagnostics using multiple specialized AI agents, and execute approved remediation procedures.

## Architecture

The platform is structured into five microservices:
1. **Frontend**: Next.js (App Router) + Tailwind CSS + Recharts interactive dashboard.
2. **Backend**: FastAPI REST + WebSocket application connected to PostgreSQL and Redis.
3. **AI Service**: Python service orchestrating the 7 agent loops (using Google Gemini API) and Qdrant vector database.
4. **Celery Worker**: Asynchronous engine evaluating threshold anomalies and managing background task flow.
5. **Monitoring Agent**: Python daemon deployed on target hosts utilizing `psutil` and the `Docker SDK` to stream performance data.

---

## Setup and Quick Start

### 1. Requirements
- Docker and Docker Compose
- Google Gemini API Key (obtained from [Google AI Studio](https://aistudio.google.com/))

### 2. Configuration
Copy the template configuration and supply your Gemini API key:
```bash
cp .env.example .env
```
Edit the `.env` file and replace `YOUR_GEMINI_API_KEY_HERE` with your key:
```env
GEMINI_API_KEY=AIzaSy...
```

### 3. Run the Platform
Start all containers via Docker Compose:
```bash
docker compose up --build
```
Once everything is built and running:
- **Frontend Dashboard**: [http://localhost:3001](http://localhost:3001)
- **Backend API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **AI Service Docs**: [http://localhost:8001/docs](http://localhost:8001/docs)
- **Qdrant Vector DB Dashboard**: [http://localhost:6333/dashboard](http://localhost:6333/dashboard)
