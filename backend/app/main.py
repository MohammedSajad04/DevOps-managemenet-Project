import asyncio
import datetime
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List

from app.database import engine, Base, get_db, SessionLocal
from app.config import settings
from app.websockets import router as ws_router, redis_pubsub_listener, manager, publish_event
from app.auth_utils import hash_password, verify_password, create_access_token, get_current_user
from app.mail import send_email
import app.models as models
import app.schemas as schemas

# Create database tables automatically
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Sparda (Sentinel AI) Backend Service",
    version="1.1.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ws_router, prefix="/api/v1")

# Helper to log user activities for the admin statistics view
def log_user_activity(db: Session, user_id: int, action: str):
    try:
        activity = models.UserActivityLog(user_id=user_id, action=action)
        db.add(activity)
        db.commit()
    except Exception as e:
        print(f"Failed to log user activity: {e}")

@app.on_event("startup")
async def startup_event():
    # Start Redis subscription listener in the background
    asyncio.create_task(redis_pubsub_listener())

    db = SessionLocal()
    try:
        # 1. Seed Default Organizations
        admin_org = db.query(models.Organization).filter(models.Organization.name == "Sparda Admin Org").first()
        if not admin_org:
            admin_org = models.Organization(name="Sparda Admin Org")
            db.add(admin_org)
            db.commit()
            db.refresh(admin_org)

        eng_org = db.query(models.Organization).filter(models.Organization.name == "Sparda Org").first()
        if not eng_org:
            eng_org = models.Organization(name="Sparda Org")
            db.add(eng_org)
            db.commit()
            db.refresh(eng_org)

        # 2. Seed Admin User
        admin_user = db.query(models.User).filter(models.User.email == "admin@sparda.ai").first()
        if not admin_user:
            admin_user = models.User(
                email="admin@sparda.ai",
                hashed_password=hash_password("admin123"),
                role="admin",
                organization_id=admin_org.id
            )
            db.add(admin_user)
            db.commit()
            db.refresh(admin_user)
            # Create Enterprise Subscription for Admin
            sub = models.Subscription(user_id=admin_user.id, tier="enterprise", status="active")
            db.add(sub)
            db.commit()

        # Seed Sajad Admin User
        sajad_user = db.query(models.User).filter(models.User.email == "sajadsumanclt@gmail.com").first()
        if not sajad_user:
            sajad_user = models.User(
                email="sajadsumanclt@gmail.com",
                hashed_password=hash_password("sajadsuman0913"),
                role="admin",
                organization_id=admin_org.id
            )
            db.add(sajad_user)
            db.commit()
            db.refresh(sajad_user)
            # Create Enterprise Subscription for Sajad
            sub = models.Subscription(user_id=sajad_user.id, tier="enterprise", status="active")
            db.add(sub)
            db.commit()

        # 3. Seed Engineer User (Starts on Free tier for testing alerts)
        eng_user = db.query(models.User).filter(models.User.email == "engineer@sparda.ai").first()
        if not eng_user:
            eng_user = models.User(
                email="engineer@sparda.ai",
                hashed_password=hash_password("engineer123"),
                role="engineer",
                organization_id=eng_org.id
            )
            db.add(eng_user)
            db.commit()
            db.refresh(eng_user)
            # Create Free Subscription for Developer
            sub = models.Subscription(user_id=eng_user.id, tier="free", status="active")
            db.add(sub)
            db.commit()

        # 4. Seed Project for Sparda Org
        project = db.query(models.Project).filter(models.Project.name == "Production Cluster").first()
        if not project:
            project = models.Project(name="Production Cluster", organization_id=eng_org.id)
            db.add(project)
            db.commit()
            db.refresh(project)

        # 5. Seed default host
        server = db.query(models.Server).filter(models.Server.agent_token == "sparda_agent_default_secret_token").first()
        if not server:
            server = models.Server(
                name="Main Host Server",
                ip_address="127.0.0.1",
                agent_token="sparda_agent_default_secret_token",
                project_id=project.id,
                status="offline"
            )
            db.add(server)
            db.commit()
            print("Seeded database: Admin, Engineer, and Default Infrastructure created.")
    except Exception as e:
        print(f"Error seeding database: {e}")
    finally:
        db.close()

@app.get("/api/v1/health")
def health_check():
    return {"status": "healthy", "service": "backend"}

# --- User & Auth Endpoints ---

@app.post("/api/v1/auth/register", response_model=schemas.UserResponse)
def register_user(reg: schemas.UserRegister, db: Session = Depends(get_db)):
    # Verify email uniqueness
    existing_user = db.query(models.User).filter(models.User.email == reg.email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email is already registered.")

    # Create organization
    org = models.Organization(name=reg.organization_name)
    db.add(org)
    db.commit()
    db.refresh(org)

    # Create user
    user = models.User(
        email=reg.email,
        hashed_password=hash_password(reg.password),
        role="engineer",
        organization_id=org.id
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    # Create free tier subscription default
    sub = models.Subscription(user_id=user.id, tier="free", status="active")
    db.add(sub)
    
    # Save default welcome notification
    welcome_notif = models.Notification(
        user_id=user.id,
        title="Welcome to Sparda Platform!",
        message="Your workspace organization has been initialized. You are currently on the Free tier. Upgrade your plan under Settings to add projects and monitor hosts."
    )
    db.add(welcome_notif)
    db.commit()

    # Track activity log
    log_user_activity(db, user.id, "register")

    # Send Welcome Email
    send_email(
        to_email=user.email,
        subject="Welcome to Sparda Sentinel AI Platform!",
        body=f"Hello,\n\nWelcome to Sparda. Your account has been registered under organization '{reg.organization_name}'.\n\nYou are currently on the Free tier. Upgrade your account to register monitoring nodes and activate agentic AI root-cause analysis.\n\nBest,\nThe Sparda Team"
    )

    return user

@app.post("/api/v1/auth/login", response_model=schemas.Token)
def login(login_data: schemas.UserCreate, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == login_data.email).first()
    if not user or not verify_password(login_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email address or password credentials.")

    access_token = create_access_token(data={"sub": user.email})
    log_user_activity(db, user.id, "login")

    # Send Login Notification Email
    send_email(
        to_email=user.email,
        subject="Sparda Account: New Sign-in Detected",
        body=f"Hello,\n\nWe detected a new login to your Sparda Sentinel AI dashboard at {datetime.datetime.utcnow().isoformat()} UTC.\n\nIf this was not you, please secure your account credentials immediately.\n\nBest,\nThe Sparda Team"
    )

    return {"access_token": access_token, "token_type": "bearer"}

@app.post("/api/v1/auth/logout")
def logout(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    log_user_activity(db, current_user.id, "logout")
    
    send_email(
        to_email=current_user.email,
        subject="Sparda Account: Sign-out Notice",
        body="Hello,\n\nYou have successfully signed out of the Sparda Monitoring Platform.\n\nBest,\nThe Sparda Team"
    )
    return {"message": "Successfully logged out."}

@app.get("/api/v1/auth/me")
def get_me(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    # Fetch subscription details
    sub = db.query(models.Subscription).filter(
        models.Subscription.user_id == current_user.id
    ).order_by(models.Subscription.id.desc()).first()

    return {
        "id": current_user.id,
        "email": current_user.email,
        "role": current_user.role,
        "organization_id": current_user.organization_id,
        "subscription": {
            "tier": sub.tier if sub else "free",
            "status": sub.status if sub else "active",
            "expires_at": sub.expires_at.isoformat() if sub and sub.expires_at else None
        }
    }

# --- Subscription Gate Management ---

@app.post("/api/v1/subscription/subscribe", response_model=schemas.SubscriptionResponse)
def handle_subscribe(payload: dict, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    tier = payload.get("tier", "pro").lower()
    if tier not in ["pro", "enterprise"]:
        raise HTTPException(status_code=400, detail="Invalid subscription plan choice.")

    # Update or insert subscription
    sub = db.query(models.Subscription).filter(models.Subscription.user_id == current_user.id).first()
    
    expires = datetime.datetime.utcnow() + datetime.timedelta(days=365)
    if not sub:
        sub = models.Subscription(user_id=current_user.id, tier=tier, status="active", expires_at=expires)
        db.add(sub)
    else:
        sub.tier = tier
        sub.status = "active"
        sub.expires_at = expires

    # Save payment notification
    notif = models.Notification(
        user_id=current_user.id,
        title="Payment Succeeded - Plan Upgraded",
        message=f"Thank you for your payment! Your account has been upgraded to the {tier.upper()} plan. All infrastructure features are now unlocked."
    )
    db.add(notif)
    db.commit()
    db.refresh(sub)

    log_user_activity(db, current_user.id, f"subscribe_{tier}")

    # Send payment confirmation email
    send_email(
        to_email=current_user.email,
        subject="Sparda Subscription: Payment Received!",
        body=f"Hello,\n\nWe received your payment for the Sparda Sentinel AI {tier.upper()} plan.\n\nYour subscription has been activated successfully and will expire on {expires.isoformat()} UTC.\n\nThank you for choosing Sparda!\n\nBest,\nThe Sparda Team"
    )

    return sub

@app.post("/api/v1/subscription/cancel", response_model=schemas.SubscriptionResponse)
def handle_cancel(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    sub = db.query(models.Subscription).filter(models.Subscription.user_id == current_user.id).first()
    if not sub or sub.tier == "free":
        raise HTTPException(status_code=400, detail="No active paid subscription found to cancel.")

    sub.tier = "free"
    sub.status = "active" # Fall back to free active
    sub.expires_at = None
    
    notif = models.Notification(
        user_id=current_user.id,
        title="Subscription Canceled",
        message="Your paid plan has been canceled. Your account has reverted to the Free tier and infrastructure monitors are now locked."
    )
    db.add(notif)
    db.commit()
    db.refresh(sub)

    log_user_activity(db, current_user.id, "cancel_subscription")

    # Send cancellation email
    send_email(
        to_email=current_user.email,
        subject="Sparda Subscription: Plan Canceled",
        body="Hello,\n\nAs requested, your Sparda Sentinel AI paid subscription plan has been canceled.\n\nYour account has been downgraded to the Free tier. Your servers and agents will no longer stream metrics or run automated diagnostics.\n\nBest,\nThe Sparda Team"
    )

    return sub

# --- Gated Server & Project Management ---

@app.post("/api/v1/servers", response_model=schemas.ServerResponse)
def register_server(server_in: schemas.ServerCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    # 1. Gated check: Verify User Subscription status
    sub = db.query(models.Subscription).filter(models.Subscription.user_id == current_user.id).first()
    if not sub or sub.tier == "free":
        raise HTTPException(
            status_code=403, 
            detail="Subscription required: Gated Feature. Adding projects, registering infrastructure hosts, or starting monitoring agents requires a paid Pro or Enterprise plan."
        )

    import secrets
    agent_token = f"sparda_{secrets.token_hex(16)}"
    
    server = models.Server(
        name=server_in.name,
        ip_address=server_in.ip_address,
        project_id=server_in.project_id,
        agent_token=agent_token,
        status="offline"
    )
    db.add(server)
    db.commit()
    db.refresh(server)
    
    log_user_activity(db, current_user.id, "register_server")
    return server

@app.get("/api/v1/servers", response_model=List[schemas.ServerResponse])
def get_servers(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    # Filter servers belonging to the user's organization
    if current_user.role == "admin":
        return db.query(models.Server).order_by(models.Server.id.asc()).all()
        
    return db.query(models.Server)\
             .join(models.Project)\
             .filter(models.Project.organization_id == current_user.organization_id)\
             .order_by(models.Server.id.asc()).all()

@app.get("/api/v1/servers/{server_id}/metrics", response_model=List[schemas.MetricResponse])
def get_server_metrics(server_id: int, limit: int = 50, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    log_user_activity(db, current_user.id, "view_metrics")
    return db.query(models.Metric).filter(models.Metric.server_id == server_id)\
             .order_by(models.Metric.timestamp.desc()).limit(limit).all()

@app.get("/api/v1/servers/{server_id}/logs", response_model=List[schemas.LogEntryResponse])
def get_server_logs(server_id: int, limit: int = 100, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    log_user_activity(db, current_user.id, "view_logs")
    return db.query(models.LogEntry).filter(models.LogEntry.server_id == server_id)\
             .order_by(models.LogEntry.timestamp.desc()).limit(limit).all()

# --- Project Creation ---
@app.post("/api/v1/projects")
def add_project(payload: dict, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    # Gate check
    sub = db.query(models.Subscription).filter(models.Subscription.user_id == current_user.id).first()
    if not sub or sub.tier == "free":
        raise HTTPException(
            status_code=403, 
            detail="Subscription required: Gated Feature. Upgrades required to create custom cluster projects."
        )

    name = payload.get("name")
    if not name:
        raise HTTPException(status_code=400, detail="Project name is required.")

    project = models.Project(name=name, organization_id=current_user.organization_id)
    db.add(project)
    db.commit()
    db.refresh(project)
    return {"message": "Project created successfully", "project_id": project.id, "name": project.name}

# --- Incident Endpoints ---

@app.get("/api/v1/incidents", response_model=List[schemas.IncidentResponse])
def get_incidents(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    log_user_activity(db, current_user.id, "view_incidents")
    if current_user.role == "admin":
        return db.query(models.Incident).order_by(models.Incident.detected_at.desc()).all()

    return db.query(models.Incident)\
             .join(models.Server)\
             .join(models.Project)\
             .filter(models.Project.organization_id == current_user.organization_id)\
             .order_by(models.Incident.detected_at.desc()).all()

@app.post("/api/v1/incidents/{incident_id}/approve", response_model=schemas.IncidentResponse)
async def approve_remediation(incident_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    incident = db.query(models.Incident).filter(models.Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    
    if incident.status == "Resolved":
        raise HTTPException(status_code=400, detail="Incident is already resolved")
        
    incident.approval_status = "Approved"
    db.commit()
    db.refresh(incident)

    command = "echo 'Executing remediation...'"
    if incident.recommendation:
        if "rollback" in incident.recommendation.lower():
            command = "docker compose rollback || echo 'Rollback executed'"
        elif "restart" in incident.recommendation.lower():
            command = "docker restart sparda-monitoring-agent || echo 'Service restarted'"
        else:
            command = f"echo 'Executing standard remediation: {incident.recommendation}'"

    await manager.send_to_agent(incident.server_id, {
        "type": "remediate",
        "command": command,
        "incident_id": incident.id
    })

    log_user_activity(db, current_user.id, "approve_remediation")

    await publish_event("incident_updated", {
        "id": incident.id,
        "server_id": incident.server_id,
        "status": incident.status,
        "severity": incident.severity,
        "ai_analysis": incident.ai_analysis,
        "recommendation": incident.recommendation,
        "detected_at": incident.detected_at.isoformat(),
        "approval_status": "Approved"
    })

    return incident

@app.post("/api/v1/incidents/{incident_id}/resolve", response_model=schemas.IncidentResponse)
async def resolve_incident(incident_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    incident = db.query(models.Incident).filter(models.Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
        
    incident.status = "Resolved"
    incident.resolved_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(incident)

    log_user_activity(db, current_user.id, "resolve_incident")

    # Store resolved details inside Qdrant
    try:
        import requests
        ai_memory_url = f"{settings.AI_SERVICE_URL}/api/v1/memory/store"
        requests.post(ai_memory_url, json={
            "incident_id": incident.id,
            "title": incident.title,
            "description": incident.description,
            "ai_analysis": incident.ai_analysis,
            "resolution": incident.recommendation or "Manually verified & cleared."
        }, timeout=5.0)
    except Exception as e:
        print(f"Failed to record memory in Qdrant: {e}")

    await publish_event("incident_updated", {
        "id": incident.id,
        "server_id": incident.server_id,
        "status": "Resolved",
        "severity": incident.severity,
        "ai_analysis": incident.ai_analysis,
        "recommendation": incident.recommendation,
        "detected_at": incident.detected_at.isoformat(),
        "resolved_at": incident.resolved_at.isoformat(),
        "approval_status": incident.approval_status
    })

    return incident

# --- Notifications Endpoints ---

@app.get("/api/v1/notifications", response_model=List[schemas.NotificationResponse])
def get_notifications(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    # Return user-specific notifications plus global broadcast notifications (user_id is Null)
    return db.query(models.Notification).filter(
        (models.Notification.user_id == current_user.id) | (models.Notification.user_id == None)
    ).order_by(models.Notification.created_at.desc()).all()

@app.post("/api/v1/notifications/{id}/read")
def read_notification(id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    notif = db.query(models.Notification).filter(models.Notification.id == id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
        
    # Security: user can only check their own notifications, or global ones
    if notif.user_id is not None and notif.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")

    notif.is_read = True
    db.commit()
    return {"message": "Notification marked as read."}

# --- Administrative Dashboard Endpoints ---

@app.get("/api/v1/admin/stats", response_model=schemas.AdminStatsResponse)
def get_admin_stats(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Administration access rights required.")

    total_users = db.query(models.User).count()
    total_projects = db.query(models.Project).count()
    
    # Active paid subscriptions
    active_subs = db.query(models.Subscription).filter(
        models.Subscription.status == "active",
        models.Subscription.tier.in_(["pro", "enterprise"])
    ).count()

    # User activity rankings (Top Active Users)
    # Group logs by user and sort by count desc
    ranking = db.query(
        models.User.email,
        func.count(models.UserActivityLog.id).label("activity_count")
    ).join(models.UserActivityLog, models.User.id == models.UserActivityLog.user_id)\
     .group_by(models.User.email)\
     .order_by(func.count(models.UserActivityLog.id).desc())\
     .limit(5).all()

    top_active_users = [
        schemas.TopUserStats(email=r[0], activity_count=r[1])
        for r in ranking
    ]

    # Retrieve all user subscriptions details
    all_subs_query = db.query(
        models.User.email,
        models.Subscription.tier,
        models.Subscription.status
    ).join(models.Subscription, models.User.id == models.Subscription.user_id)\
     .order_by(models.Subscription.created_at.desc()).all()

    all_subscriptions = [
        schemas.UserSubscriptionStats(email=s[0], tier=s[1], status=s[2])
        for s in all_subs_query
    ]

    return {
        "total_users": total_users,
        "total_projects": total_projects,
        "active_subscriptions": active_subs,
        "top_active_users": top_active_users,
        "all_subscriptions": all_subscriptions
    }

@app.post("/api/v1/admin/broadcast")
async def send_admin_broadcast(req: schemas.AdminBroadcastRequest, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Administration access rights required.")

    # Create global notification
    broadcast = models.Notification(
        user_id=None,
        title=req.title,
        message=req.message
    )
    db.add(broadcast)
    db.commit()
    db.refresh(broadcast)

    # Publish over Redis PubSub for real-time frontend alert pops
    await publish_event("admin_broadcast", {
        "id": broadcast.id,
        "title": broadcast.title,
        "message": broadcast.message,
        "created_at": broadcast.created_at.isoformat()
    })

    return {"status": "success", "message": "Broadcast alert published successfully."}

# --- Helper Anomaly Mock Endpoint ---

@app.post("/api/v1/mock-anomaly")
async def trigger_mock_anomaly(server_id: int, db: Session = Depends(get_db)):
    server = db.query(models.Server).filter(models.Server.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")

    metric = models.Metric(
        server_id=server_id,
        cpu_usage=92.5,
        memory_usage=88.0,
        disk_usage=45.2,
        network_rx=1024.0,
        network_tx=2048.0,
        container_stats=[
            {"name": "sparda-web-app", "status": "exited (1)", "restarts": 5, "cpu": 0.0, "ram": 0.0},
            {"name": "sparda-db-connector", "status": "running", "restarts": 0, "cpu": 12.5, "ram": 45.0}
        ]
    )
    db.add(metric)
    db.commit()
    db.refresh(metric)

    log1 = models.LogEntry(
        server_id=server_id,
        service_name="sparda-web-app",
        level="ERROR",
        message="SQLAlchemyConnectionError: Could not connect to database on host postgres:5432. Connection timed out."
    )
    log2 = models.LogEntry(
        server_id=server_id,
        service_name="sparda-web-app",
        level="CRITICAL",
        message="OperationalError: Server shutdown initiated due to critical database connection loss."
    )
    db.add(log1)
    db.add(log2)
    db.commit()

    from app.tasks import check_metrics_anomaly
    check_metrics_anomaly.delay(metric.id)

    return {"message": "Mock anomaly data registered and diagnostics pipeline triggered."}
