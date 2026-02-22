from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Query
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import httpx
import math

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'tiaktiak_db')]

# Create the main app
app = FastAPI(title="Tiak-Tiak API", version="1.0.0")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ==================== MODELS ====================

class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    phone: Optional[str] = None
    role: str = "passenger"  # passenger, driver, admin
    rating: float = 5.0
    total_rides: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Driver(BaseModel):
    driver_id: str
    user_id: str
    kyc_status: str = "pending"  # pending, approved, rejected
    vehicle_plate: Optional[str] = None
    vehicle_model: Optional[str] = None
    is_online: bool = False
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None
    wallet_balance: float = 0.0
    total_earnings: float = 0.0
    documents: Dict[str, str] = {}  # cni, permis, carte_grise, etc.
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Ride(BaseModel):
    ride_id: str
    passenger_id: str
    driver_id: Optional[str] = None
    status: str = "pending"  # pending, accepted, driver_arrived, in_progress, completed, cancelled
    origin_lat: float
    origin_lng: float
    origin_address: str
    dest_lat: float
    dest_lng: float
    dest_address: str
    distance_km: float = 0.0
    duration_min: float = 0.0
    price: float = 0.0
    payment_method: str = "cash"  # cash, wave, orange_money, free_money, wallet
    payment_status: str = "pending"  # pending, paid, failed
    commission: float = 0.0
    driver_earnings: float = 0.0
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Transaction(BaseModel):
    transaction_id: str
    user_id: str
    ride_id: Optional[str] = None
    amount: float
    type: str  # payment, commission, withdrawal, top_up
    status: str = "pending"  # pending, completed, failed
    payment_method: Optional[str] = None
    reference: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Wallet(BaseModel):
    wallet_id: str
    user_id: str
    balance: float = 0.0
    currency: str = "XOF"
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Rating(BaseModel):
    rating_id: str
    ride_id: str
    from_user_id: str
    to_user_id: str
    rating: float
    comment: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# ==================== REQUEST/RESPONSE MODELS ====================

class SessionRequest(BaseModel):
    session_id: str

class RideRequest(BaseModel):
    origin_lat: float
    origin_lng: float
    origin_address: str
    dest_lat: float
    dest_lng: float
    dest_address: str
    payment_method: str = "cash"

class RideAcceptRequest(BaseModel):
    ride_id: str

class UpdateLocationRequest(BaseModel):
    lat: float
    lng: float

class RatingRequest(BaseModel):
    ride_id: str
    rating: float
    comment: Optional[str] = None

class DriverStatusRequest(BaseModel):
    is_online: bool

class UpdateProfileRequest(BaseModel):
    phone: Optional[str] = None
    name: Optional[str] = None

class DriverRegistrationRequest(BaseModel):
    vehicle_plate: str
    vehicle_model: str

# ==================== PRICING CONFIG ====================

PRICING_CONFIG = {
    "base_fare": 300,  # FCFA
    "price_per_km": 150,  # FCFA
    "price_per_min": 25,  # FCFA
    "min_fare": 500,  # FCFA
    "commission_rate": 0.15,  # 15%
    "night_multiplier": 1.3,  # 20h-6h
    "rain_multiplier": 1.2,
    "surge_multiplier": 1.0  # Dynamic
}

# ==================== HELPER FUNCTIONS ====================

def calculate_distance(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate distance between two points using Haversine formula (in km)"""
    R = 6371  # Earth's radius in km
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat/2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng/2)**2
    c = 2 * math.asin(math.sqrt(a))
    return R * c

def calculate_price(distance_km: float, duration_min: float = 0) -> dict:
    """Calculate ride price based on distance and duration"""
    base = PRICING_CONFIG["base_fare"]
    distance_cost = distance_km * PRICING_CONFIG["price_per_km"]
    time_cost = duration_min * PRICING_CONFIG["price_per_min"]
    
    total = base + distance_cost + time_cost
    
    # Apply minimum fare
    total = max(total, PRICING_CONFIG["min_fare"])
    
    # Check for night hours (20h - 6h)
    current_hour = datetime.now(timezone.utc).hour
    if current_hour >= 20 or current_hour < 6:
        total *= PRICING_CONFIG["night_multiplier"]
    
    # Round to nearest 50 FCFA
    total = round(total / 50) * 50
    
    commission = total * PRICING_CONFIG["commission_rate"]
    driver_earnings = total - commission
    
    return {
        "price": total,
        "commission": commission,
        "driver_earnings": driver_earnings,
        "distance_km": round(distance_km, 2),
        "breakdown": {
            "base_fare": base,
            "distance_cost": distance_cost,
            "time_cost": time_cost
        }
    }

async def get_current_user(request: Request) -> Optional[User]:
    """Get current user from session token"""
    # Check cookie first
    session_token = request.cookies.get("session_token")
    
    # Fallback to Authorization header
    if not session_token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            session_token = auth_header.split(" ")[1]
    
    if not session_token:
        return None
    
    # Find session in database
    session_doc = await db.user_sessions.find_one(
        {"session_token": session_token},
        {"_id": 0}
    )
    
    if not session_doc:
        return None
    
    # Check expiry
    expires_at = session_doc.get("expires_at")
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        return None
    
    # Get user
    user_doc = await db.users.find_one(
        {"user_id": session_doc["user_id"]},
        {"_id": 0}
    )
    
    if not user_doc:
        return None
    
    return User(**user_doc)

async def require_auth(request: Request) -> User:
    """Require authenticated user"""
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non authentifié")
    return user

# ==================== AUTH ROUTES ====================

@api_router.post("/auth/session")
async def create_session(request: SessionRequest, response: Response):
    """Exchange session_id from Emergent Auth for session token"""
    try:
        # Call Emergent Auth to get user data
        async with httpx.AsyncClient() as client:
            auth_response = await client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": request.session_id}
            )
            
            if auth_response.status_code != 200:
                raise HTTPException(status_code=401, detail="Session invalide")
            
            auth_data = auth_response.json()
        
        email = auth_data.get("email")
        name = auth_data.get("name")
        picture = auth_data.get("picture")
        session_token = auth_data.get("session_token")
        
        if not email or not session_token:
            raise HTTPException(status_code=400, detail="Données d'authentification incomplètes")
        
        # Check if user exists
        existing_user = await db.users.find_one({"email": email}, {"_id": 0})
        
        if existing_user:
            user_id = existing_user["user_id"]
            # Update user info
            await db.users.update_one(
                {"user_id": user_id},
                {"$set": {"name": name, "picture": picture}}
            )
        else:
            # Create new user
            user_id = f"user_{uuid.uuid4().hex[:12]}"
            new_user = User(
                user_id=user_id,
                email=email,
                name=name,
                picture=picture
            )
            await db.users.insert_one(new_user.dict())
            
            # Create wallet for new user
            wallet = Wallet(
                wallet_id=f"wallet_{uuid.uuid4().hex[:12]}",
                user_id=user_id
            )
            await db.wallets.insert_one(wallet.dict())
        
        # Store session
        expires_at = datetime.now(timezone.utc) + timedelta(days=7)
        await db.user_sessions.update_one(
            {"user_id": user_id},
            {
                "$set": {
                    "user_id": user_id,
                    "session_token": session_token,
                    "expires_at": expires_at,
                    "created_at": datetime.now(timezone.utc)
                }
            },
            upsert=True
        )
        
        # Get user data
        user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
        
        # Set cookie
        response.set_cookie(
            key="session_token",
            value=session_token,
            httponly=True,
            secure=True,
            samesite="none",
            path="/",
            max_age=7*24*60*60
        )
        
        return {"success": True, "user": user_doc}
        
    except httpx.RequestError as e:
        logger.error(f"Auth request error: {e}")
        raise HTTPException(status_code=500, detail="Erreur de connexion au service d'authentification")

@api_router.get("/auth/me")
async def get_me(request: Request):
    """Get current authenticated user"""
    user = await require_auth(request)
    
    # Also get wallet balance
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    
    # Check if user is a driver
    driver = await db.drivers.find_one({"user_id": user.user_id}, {"_id": 0})
    
    return {
        "user": user.dict(),
        "wallet": wallet,
        "driver": driver
    }

@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    """Logout user"""
    session_token = request.cookies.get("session_token")
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    
    response.delete_cookie(key="session_token", path="/")
    return {"success": True}

# ==================== USER ROUTES ====================

@api_router.put("/users/profile")
async def update_profile(request: Request, data: UpdateProfileRequest):
    """Update user profile"""
    user = await require_auth(request)
    
    update_data = {}
    if data.phone:
        update_data["phone"] = data.phone
    if data.name:
        update_data["name"] = data.name
    
    if update_data:
        await db.users.update_one(
            {"user_id": user.user_id},
            {"$set": update_data}
        )
    
    user_doc = await db.users.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"success": True, "user": user_doc}

# ==================== RIDE ROUTES ====================

@api_router.post("/rides/estimate")
async def estimate_ride(request: Request, data: RideRequest):
    """Get ride price estimate"""
    user = await require_auth(request)
    
    distance_km = calculate_distance(
        data.origin_lat, data.origin_lng,
        data.dest_lat, data.dest_lng
    )
    
    # Estimate duration (average 20 km/h in city)
    duration_min = (distance_km / 20) * 60
    
    pricing = calculate_price(distance_km, duration_min)
    
    # Find nearby drivers
    nearby_drivers = await db.drivers.find({
        "is_online": True,
        "kyc_status": "approved",
        "current_lat": {"$exists": True},
        "current_lng": {"$exists": True}
    }, {"_id": 0}).to_list(50)
    
    # Filter by distance (within 5 km)
    available_drivers = []
    for driver in nearby_drivers:
        if driver.get("current_lat") and driver.get("current_lng"):
            driver_distance = calculate_distance(
                data.origin_lat, data.origin_lng,
                driver["current_lat"], driver["current_lng"]
            )
            if driver_distance <= 5:
                # Get driver user info
                driver_user = await db.users.find_one(
                    {"user_id": driver["user_id"]},
                    {"_id": 0}
                )
                if driver_user:
                    available_drivers.append({
                        "driver_id": driver["driver_id"],
                        "name": driver_user.get("name"),
                        "picture": driver_user.get("picture"),
                        "rating": driver_user.get("rating", 5.0),
                        "vehicle_plate": driver.get("vehicle_plate"),
                        "vehicle_model": driver.get("vehicle_model"),
                        "distance_km": round(driver_distance, 2),
                        "eta_min": round((driver_distance / 20) * 60)
                    })
    
    # Sort by distance
    available_drivers.sort(key=lambda x: x["distance_km"])
    
    return {
        "price": pricing["price"],
        "distance_km": pricing["distance_km"],
        "duration_min": round(duration_min),
        "commission": pricing["commission"],
        "breakdown": pricing["breakdown"],
        "available_drivers": available_drivers[:5],
        "currency": "FCFA"
    }

@api_router.post("/rides/request")
async def request_ride(request: Request, data: RideRequest):
    """Request a new ride"""
    user = await require_auth(request)
    
    # Check if user already has an active ride
    active_ride = await db.rides.find_one({
        "passenger_id": user.user_id,
        "status": {"$in": ["pending", "accepted", "driver_arrived", "in_progress"]}
    })
    
    if active_ride:
        raise HTTPException(status_code=400, detail="Vous avez déjà une course en cours")
    
    distance_km = calculate_distance(
        data.origin_lat, data.origin_lng,
        data.dest_lat, data.dest_lng
    )
    duration_min = (distance_km / 20) * 60
    pricing = calculate_price(distance_km, duration_min)
    
    ride = Ride(
        ride_id=f"ride_{uuid.uuid4().hex[:12]}",
        passenger_id=user.user_id,
        origin_lat=data.origin_lat,
        origin_lng=data.origin_lng,
        origin_address=data.origin_address,
        dest_lat=data.dest_lat,
        dest_lng=data.dest_lng,
        dest_address=data.dest_address,
        distance_km=pricing["distance_km"],
        duration_min=round(duration_min),
        price=pricing["price"],
        payment_method=data.payment_method,
        commission=pricing["commission"],
        driver_earnings=pricing["driver_earnings"]
    )
    
    await db.rides.insert_one(ride.dict())
    
    return {"success": True, "ride": ride.dict()}

@api_router.get("/rides/active")
async def get_active_ride(request: Request):
    """Get user's active ride"""
    user = await require_auth(request)
    
    ride = await db.rides.find_one({
        "$or": [
            {"passenger_id": user.user_id},
            {"driver_id": user.user_id}
        ],
        "status": {"$in": ["pending", "accepted", "driver_arrived", "in_progress"]}
    }, {"_id": 0})
    
    if not ride:
        return {"ride": None}
    
    # Get driver info if assigned
    driver_info = None
    if ride.get("driver_id"):
        driver = await db.drivers.find_one(
            {"driver_id": ride["driver_id"]},
            {"_id": 0}
        )
        if driver:
            driver_user = await db.users.find_one(
                {"user_id": driver["user_id"]},
                {"_id": 0}
            )
            if driver_user:
                driver_info = {
                    "driver_id": driver["driver_id"],
                    "name": driver_user.get("name"),
                    "picture": driver_user.get("picture"),
                    "phone": driver_user.get("phone"),
                    "rating": driver_user.get("rating", 5.0),
                    "vehicle_plate": driver.get("vehicle_plate"),
                    "vehicle_model": driver.get("vehicle_model"),
                    "current_lat": driver.get("current_lat"),
                    "current_lng": driver.get("current_lng")
                }
    
    # Get passenger info
    passenger_info = None
    passenger = await db.users.find_one(
        {"user_id": ride["passenger_id"]},
        {"_id": 0}
    )
    if passenger:
        passenger_info = {
            "name": passenger.get("name"),
            "picture": passenger.get("picture"),
            "phone": passenger.get("phone"),
            "rating": passenger.get("rating", 5.0)
        }
    
    return {
        "ride": ride,
        "driver": driver_info,
        "passenger": passenger_info
    }

@api_router.get("/rides/history")
async def get_ride_history(request: Request, limit: int = 20, skip: int = 0):
    """Get user's ride history"""
    user = await require_auth(request)
    
    rides = await db.rides.find({
        "$or": [
            {"passenger_id": user.user_id},
            {"driver_id": user.user_id}
        ],
        "status": {"$in": ["completed", "cancelled"]}
    }, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    
    return {"rides": rides}

@api_router.post("/rides/{ride_id}/cancel")
async def cancel_ride(request: Request, ride_id: str):
    """Cancel a ride"""
    user = await require_auth(request)
    
    ride = await db.rides.find_one({"ride_id": ride_id}, {"_id": 0})
    
    if not ride:
        raise HTTPException(status_code=404, detail="Course non trouvée")
    
    if ride["passenger_id"] != user.user_id and ride.get("driver_id") != user.user_id:
        raise HTTPException(status_code=403, detail="Non autorisé")
    
    if ride["status"] not in ["pending", "accepted", "driver_arrived"]:
        raise HTTPException(status_code=400, detail="Cette course ne peut pas être annulée")
    
    await db.rides.update_one(
        {"ride_id": ride_id},
        {"$set": {"status": "cancelled"}}
    )
    
    return {"success": True}

@api_router.post("/rides/{ride_id}/rate")
async def rate_ride(request: Request, ride_id: str, data: RatingRequest):
    """Rate a completed ride"""
    user = await require_auth(request)
    
    ride = await db.rides.find_one({"ride_id": ride_id}, {"_id": 0})
    
    if not ride:
        raise HTTPException(status_code=404, detail="Course non trouvée")
    
    if ride["status"] != "completed":
        raise HTTPException(status_code=400, detail="La course n'est pas terminée")
    
    # Determine who is rating whom
    if ride["passenger_id"] == user.user_id:
        to_user_id = ride.get("driver_id")
        if not to_user_id:
            raise HTTPException(status_code=400, detail="Pas de conducteur à noter")
        # Get driver's user_id
        driver = await db.drivers.find_one({"driver_id": to_user_id}, {"_id": 0})
        if driver:
            to_user_id = driver["user_id"]
    elif ride.get("driver_id"):
        driver = await db.drivers.find_one({"driver_id": ride["driver_id"]}, {"_id": 0})
        if driver and driver["user_id"] == user.user_id:
            to_user_id = ride["passenger_id"]
        else:
            raise HTTPException(status_code=403, detail="Non autorisé")
    else:
        raise HTTPException(status_code=403, detail="Non autorisé")
    
    # Check if already rated
    existing_rating = await db.ratings.find_one({
        "ride_id": ride_id,
        "from_user_id": user.user_id
    })
    
    if existing_rating:
        raise HTTPException(status_code=400, detail="Vous avez déjà noté cette course")
    
    # Create rating
    rating = Rating(
        rating_id=f"rating_{uuid.uuid4().hex[:12]}",
        ride_id=ride_id,
        from_user_id=user.user_id,
        to_user_id=to_user_id,
        rating=min(max(data.rating, 1), 5),
        comment=data.comment
    )
    
    await db.ratings.insert_one(rating.dict())
    
    # Update user's average rating
    ratings = await db.ratings.find({"to_user_id": to_user_id}, {"_id": 0}).to_list(1000)
    if ratings:
        avg_rating = sum(r["rating"] for r in ratings) / len(ratings)
        await db.users.update_one(
            {"user_id": to_user_id},
            {"$set": {"rating": round(avg_rating, 2)}}
        )
    
    return {"success": True}

# ==================== DRIVER ROUTES ====================

@api_router.post("/drivers/register")
async def register_as_driver(request: Request, data: DriverRegistrationRequest):
    """Register as a driver"""
    user = await require_auth(request)
    
    # Check if already a driver
    existing_driver = await db.drivers.find_one({"user_id": user.user_id})
    
    if existing_driver:
        raise HTTPException(status_code=400, detail="Vous êtes déjà inscrit comme conducteur")
    
    driver = Driver(
        driver_id=f"driver_{uuid.uuid4().hex[:12]}",
        user_id=user.user_id,
        vehicle_plate=data.vehicle_plate,
        vehicle_model=data.vehicle_model,
        kyc_status="pending"  # In production, this would require document verification
    )
    
    await db.drivers.insert_one(driver.dict())
    
    # Update user role
    await db.users.update_one(
        {"user_id": user.user_id},
        {"$set": {"role": "driver"}}
    )
    
    return {"success": True, "driver": driver.dict()}

@api_router.put("/drivers/status")
async def update_driver_status(request: Request, data: DriverStatusRequest):
    """Update driver online status"""
    user = await require_auth(request)
    
    driver = await db.drivers.find_one({"user_id": user.user_id}, {"_id": 0})
    
    if not driver:
        raise HTTPException(status_code=404, detail="Profil conducteur non trouvé")
    
    if driver["kyc_status"] != "approved":
        raise HTTPException(status_code=400, detail="Votre profil n'est pas encore approuvé")
    
    await db.drivers.update_one(
        {"user_id": user.user_id},
        {"$set": {"is_online": data.is_online}}
    )
    
    return {"success": True, "is_online": data.is_online}

@api_router.put("/drivers/location")
async def update_driver_location(request: Request, data: UpdateLocationRequest):
    """Update driver location"""
    user = await require_auth(request)
    
    await db.drivers.update_one(
        {"user_id": user.user_id},
        {"$set": {
            "current_lat": data.lat,
            "current_lng": data.lng
        }}
    )
    
    return {"success": True}

@api_router.get("/drivers/available-rides")
async def get_available_rides(request: Request):
    """Get available rides for driver"""
    user = await require_auth(request)
    
    driver = await db.drivers.find_one({"user_id": user.user_id}, {"_id": 0})
    
    if not driver:
        raise HTTPException(status_code=404, detail="Profil conducteur non trouvé")
    
    if not driver.get("is_online"):
        return {"rides": []}
    
    # Get pending rides
    rides = await db.rides.find({
        "status": "pending",
        "driver_id": None
    }, {"_id": 0}).sort("created_at", -1).to_list(10)
    
    # Add distance from driver to each ride
    result_rides = []
    for ride in rides:
        if driver.get("current_lat") and driver.get("current_lng"):
            distance = calculate_distance(
                driver["current_lat"], driver["current_lng"],
                ride["origin_lat"], ride["origin_lng"]
            )
            ride["distance_to_pickup"] = round(distance, 2)
            ride["eta_to_pickup"] = round((distance / 20) * 60)
        
        # Get passenger info
        passenger = await db.users.find_one(
            {"user_id": ride["passenger_id"]},
            {"_id": 0}
        )
        if passenger:
            ride["passenger"] = {
                "name": passenger.get("name"),
                "picture": passenger.get("picture"),
                "rating": passenger.get("rating", 5.0)
            }
        
        result_rides.append(ride)
    
    return {"rides": result_rides}

@api_router.post("/drivers/accept-ride")
async def accept_ride(request: Request, data: RideAcceptRequest):
    """Accept a ride"""
    user = await require_auth(request)
    
    driver = await db.drivers.find_one({"user_id": user.user_id}, {"_id": 0})
    
    if not driver:
        raise HTTPException(status_code=404, detail="Profil conducteur non trouvé")
    
    # Check if driver has active ride
    active_ride = await db.rides.find_one({
        "driver_id": driver["driver_id"],
        "status": {"$in": ["accepted", "driver_arrived", "in_progress"]}
    })
    
    if active_ride:
        raise HTTPException(status_code=400, detail="Vous avez déjà une course en cours")
    
    # Try to accept the ride (atomic update)
    result = await db.rides.update_one(
        {
            "ride_id": data.ride_id,
            "status": "pending",
            "driver_id": None
        },
        {
            "$set": {
                "driver_id": driver["driver_id"],
                "status": "accepted"
            }
        }
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Cette course n'est plus disponible")
    
    ride = await db.rides.find_one({"ride_id": data.ride_id}, {"_id": 0})
    
    return {"success": True, "ride": ride}

@api_router.post("/drivers/ride/{ride_id}/arrived")
async def driver_arrived(request: Request, ride_id: str):
    """Mark driver as arrived at pickup"""
    user = await require_auth(request)
    
    driver = await db.drivers.find_one({"user_id": user.user_id}, {"_id": 0})
    
    if not driver:
        raise HTTPException(status_code=404, detail="Profil conducteur non trouvé")
    
    result = await db.rides.update_one(
        {
            "ride_id": ride_id,
            "driver_id": driver["driver_id"],
            "status": "accepted"
        },
        {"$set": {"status": "driver_arrived"}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Action non autorisée")
    
    return {"success": True}

@api_router.post("/drivers/ride/{ride_id}/start")
async def start_ride(request: Request, ride_id: str):
    """Start the ride"""
    user = await require_auth(request)
    
    driver = await db.drivers.find_one({"user_id": user.user_id}, {"_id": 0})
    
    if not driver:
        raise HTTPException(status_code=404, detail="Profil conducteur non trouvé")
    
    result = await db.rides.update_one(
        {
            "ride_id": ride_id,
            "driver_id": driver["driver_id"],
            "status": "driver_arrived"
        },
        {
            "$set": {
                "status": "in_progress",
                "started_at": datetime.now(timezone.utc)
            }
        }
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Action non autorisée")
    
    return {"success": True}

@api_router.post("/drivers/ride/{ride_id}/complete")
async def complete_ride(request: Request, ride_id: str):
    """Complete the ride"""
    user = await require_auth(request)
    
    driver = await db.drivers.find_one({"user_id": user.user_id}, {"_id": 0})
    
    if not driver:
        raise HTTPException(status_code=404, detail="Profil conducteur non trouvé")
    
    ride = await db.rides.find_one({
        "ride_id": ride_id,
        "driver_id": driver["driver_id"],
        "status": "in_progress"
    }, {"_id": 0})
    
    if not ride:
        raise HTTPException(status_code=400, detail="Action non autorisée")
    
    # Update ride status
    await db.rides.update_one(
        {"ride_id": ride_id},
        {
            "$set": {
                "status": "completed",
                "ended_at": datetime.now(timezone.utc),
                "payment_status": "paid" if ride["payment_method"] == "cash" else "pending"
            }
        }
    )
    
    # Add earnings to driver wallet
    await db.drivers.update_one(
        {"driver_id": driver["driver_id"]},
        {
            "$inc": {
                "wallet_balance": ride["driver_earnings"],
                "total_earnings": ride["driver_earnings"]
            }
        }
    )
    
    # Create transaction record
    transaction = Transaction(
        transaction_id=f"txn_{uuid.uuid4().hex[:12]}",
        user_id=driver["user_id"],
        ride_id=ride_id,
        amount=ride["driver_earnings"],
        type="payment",
        status="completed",
        payment_method=ride["payment_method"]
    )
    await db.transactions.insert_one(transaction.dict())
    
    # Update ride counts
    await db.users.update_one(
        {"user_id": ride["passenger_id"]},
        {"$inc": {"total_rides": 1}}
    )
    await db.users.update_one(
        {"user_id": driver["user_id"]},
        {"$inc": {"total_rides": 1}}
    )
    
    return {"success": True, "earnings": ride["driver_earnings"]}

@api_router.get("/drivers/earnings")
async def get_driver_earnings(request: Request):
    """Get driver earnings summary"""
    user = await require_auth(request)
    
    driver = await db.drivers.find_one({"user_id": user.user_id}, {"_id": 0})
    
    if not driver:
        raise HTTPException(status_code=404, detail="Profil conducteur non trouvé")
    
    # Get today's earnings
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    today_rides = await db.rides.find({
        "driver_id": driver["driver_id"],
        "status": "completed",
        "ended_at": {"$gte": today_start}
    }, {"_id": 0}).to_list(100)
    
    today_earnings = sum(r.get("driver_earnings", 0) for r in today_rides)
    
    # Get this week's earnings
    week_start = today_start - timedelta(days=today_start.weekday())
    week_rides = await db.rides.find({
        "driver_id": driver["driver_id"],
        "status": "completed",
        "ended_at": {"$gte": week_start}
    }, {"_id": 0}).to_list(500)
    
    week_earnings = sum(r.get("driver_earnings", 0) for r in week_rides)
    
    return {
        "wallet_balance": driver.get("wallet_balance", 0),
        "total_earnings": driver.get("total_earnings", 0),
        "today_earnings": today_earnings,
        "today_rides": len(today_rides),
        "week_earnings": week_earnings,
        "week_rides": len(week_rides),
        "currency": "FCFA"
    }

# ==================== WALLET ROUTES ====================

@api_router.get("/wallet")
async def get_wallet(request: Request):
    """Get user wallet"""
    user = await require_auth(request)
    
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    
    if not wallet:
        # Create wallet if not exists
        wallet = Wallet(
            wallet_id=f"wallet_{uuid.uuid4().hex[:12]}",
            user_id=user.user_id
        )
        await db.wallets.insert_one(wallet.dict())
        wallet = wallet.dict()
    
    # Get recent transactions
    transactions = await db.transactions.find(
        {"user_id": user.user_id},
        {"_id": 0}
    ).sort("created_at", -1).limit(10).to_list(10)
    
    return {
        "wallet": wallet,
        "transactions": transactions
    }

# ==================== PAYMENT ROUTES (MOCK) ====================

@api_router.post("/payments/mobile-money")
async def initiate_mobile_payment(request: Request, ride_id: str, provider: str):
    """Initiate mobile money payment (MOCK)"""
    user = await require_auth(request)
    
    ride = await db.rides.find_one({
        "ride_id": ride_id,
        "passenger_id": user.user_id
    }, {"_id": 0})
    
    if not ride:
        raise HTTPException(status_code=404, detail="Course non trouvée")
    
    if provider not in ["wave", "orange_money", "free_money"]:
        raise HTTPException(status_code=400, detail="Fournisseur non supporté")
    
    # MOCK: In production, this would call the real mobile money API
    # Here we simulate a successful payment
    transaction = Transaction(
        transaction_id=f"txn_{uuid.uuid4().hex[:12]}",
        user_id=user.user_id,
        ride_id=ride_id,
        amount=ride["price"],
        type="payment",
        status="completed",
        payment_method=provider,
        reference=f"{provider.upper()}_{uuid.uuid4().hex[:8]}"
    )
    
    await db.transactions.insert_one(transaction.dict())
    
    # Update ride payment status
    await db.rides.update_one(
        {"ride_id": ride_id},
        {"$set": {"payment_status": "paid", "payment_method": provider}}
    )
    
    return {
        "success": True,
        "transaction": transaction.dict(),
        "message": f"Paiement {provider} simulé avec succès (MODE SANDBOX)"
    }

# ==================== ADMIN ROUTES ====================

@api_router.get("/admin/stats")
async def get_admin_stats(request: Request):
    """Get admin dashboard stats"""
    user = await require_auth(request)
    
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    total_users = await db.users.count_documents({})
    total_drivers = await db.drivers.count_documents({})
    online_drivers = await db.drivers.count_documents({"is_online": True})
    pending_kyc = await db.drivers.count_documents({"kyc_status": "pending"})
    total_rides = await db.rides.count_documents({})
    completed_rides = await db.rides.count_documents({"status": "completed"})
    
    # Revenue (sum of commissions)
    pipeline = [
        {"$match": {"status": "completed"}},
        {"$group": {"_id": None, "total": {"$sum": "$commission"}}}
    ]
    revenue_result = await db.rides.aggregate(pipeline).to_list(1)
    total_revenue = revenue_result[0]["total"] if revenue_result else 0
    
    return {
        "total_users": total_users,
        "total_drivers": total_drivers,
        "online_drivers": online_drivers,
        "pending_kyc": pending_kyc,
        "total_rides": total_rides,
        "completed_rides": completed_rides,
        "total_revenue": total_revenue,
        "currency": "FCFA"
    }

@api_router.get("/admin/drivers")
async def get_all_drivers(request: Request, status: Optional[str] = None):
    """Get all drivers (admin only)"""
    user = await require_auth(request)
    
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    query = {}
    if status:
        query["kyc_status"] = status
    
    drivers = await db.drivers.find(query, {"_id": 0}).to_list(100)
    
    # Add user info
    for driver in drivers:
        user_doc = await db.users.find_one(
            {"user_id": driver["user_id"]},
            {"_id": 0}
        )
        if user_doc:
            driver["user"] = user_doc
    
    return {"drivers": drivers}

@api_router.put("/admin/drivers/{driver_id}/kyc")
async def update_driver_kyc(request: Request, driver_id: str, status: str):
    """Update driver KYC status (admin only)"""
    user = await require_auth(request)
    
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    if status not in ["pending", "approved", "rejected"]:
        raise HTTPException(status_code=400, detail="Statut invalide")
    
    result = await db.drivers.update_one(
        {"driver_id": driver_id},
        {"$set": {"kyc_status": status}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Conducteur non trouvé")
    
    return {"success": True}

# ==================== HEALTH CHECK ====================

@api_router.get("/")
async def root():
    return {"message": "Tiak-Tiak API v1.0", "status": "running"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

# Include router
app.include_router(api_router)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
