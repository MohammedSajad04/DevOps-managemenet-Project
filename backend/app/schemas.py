from pydantic import BaseModel, EmailStr
from typing import Optional, Dict, Any, List
from datetime import datetime

# --- Token Schemas ---
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    email: Optional[str] = None

# --- User Schemas ---
class UserBase(BaseModel):
    email: EmailStr
    role: str = "engineer"

class UserCreate(UserBase):
    password: str

class UserRegister(BaseModel):
    email: EmailStr
    password: str
    organization_name: str

class UserResponse(UserBase):
    id: int
    is_active: bool
    organization_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True

# --- Server Schemas ---
class ServerBase(BaseModel):
    name: str
    ip_address: Optional[str] = None
    project_id: Optional[int] = None

class ServerCreate(ServerBase):
    pass

class ServerResponse(ServerBase):
    id: int
    status: str
    agent_token: str
    created_at: datetime

    class Config:
        from_attributes = True

# --- Metric Schemas ---
class MetricBase(BaseModel):
    cpu_usage: float
    memory_usage: float
    disk_usage: float
    network_rx: float
    network_tx: float
    container_stats: Optional[List[Dict[str, Any]]] = None

class MetricCreate(MetricBase):
    pass

class MetricResponse(MetricBase):
    id: int
    server_id: int
    timestamp: datetime

    class Config:
        from_attributes = True

# --- Log Entry Schemas ---
class LogEntryCreate(BaseModel):
    service_name: Optional[str] = None
    level: str = "INFO"
    message: str
    timestamp: Optional[datetime] = None

class LogEntryResponse(LogEntryCreate):
    id: int
    server_id: int
    timestamp: datetime

    class Config:
        from_attributes = True

# --- Incident Schemas ---
class IncidentBase(BaseModel):
    server_id: int
    title: str
    description: Optional[str] = None
    severity: str = "medium"

class IncidentUpdate(BaseModel):
    status: Optional[str] = None
    ai_analysis: Optional[Dict[str, Any]] = None
    recommendation: Optional[str] = None
    approval_status: Optional[str] = None

class IncidentResponse(IncidentBase):
    id: int
    status: str
    detected_at: datetime
    resolved_at: Optional[datetime] = None
    ai_analysis: Optional[Dict[str, Any]] = None
    recommendation: Optional[str] = None
    approval_status: str

    class Config:
        from_attributes = True

# --- Revision 1: Subscriptions, Notifications & Admin Schemas ---

class SubscriptionResponse(BaseModel):
    id: int
    user_id: int
    tier: str
    status: str
    expires_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True

class NotificationResponse(BaseModel):
    id: int
    user_id: Optional[int] = None
    title: str
    message: str
    is_read: bool
    created_at: datetime

    class Config:
        from_attributes = True

class AdminBroadcastRequest(BaseModel):
    title: str
    message: str

class TopUserStats(BaseModel):
    email: str
    activity_count: int

class UserSubscriptionStats(BaseModel):
    email: str
    tier: str
    status: str

class AdminStatsResponse(BaseModel):
    total_users: int
    total_projects: int
    active_subscriptions: int
    top_active_users: List[TopUserStats]
    all_subscriptions: List[UserSubscriptionStats]
