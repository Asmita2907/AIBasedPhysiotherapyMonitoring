from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from ..supabase import get_repository, AuthError

router = APIRouter(prefix="/api/patients", tags=["patients"])


class PatientProfileCreate(BaseModel):
    injury_or_pain_location: str
    injury_or_pain_type: str
    description: str
    duration: str
    movement_limitations: Optional[List[str]] = None


class PatientProfileUpdate(BaseModel):
    injury_or_pain_location: Optional[str] = None
    injury_or_pain_type: Optional[str] = None
    description: Optional[str] = None
    duration: Optional[str] = None
    movement_limitations: Optional[List[str]] = None


class PatientProfileResponse(BaseModel):
    user_id: str
    injury_or_pain_location: str
    injury_or_pain_type: str
    description: str
    duration: str
    movement_limitations: Optional[List[str]] = None


@router.post("/profile", response_model=PatientProfileResponse)
async def create_patient_profile(
    profile: PatientProfileCreate,
    authorization: str = Header(default=""),
    repo = Depends(get_repository)
):
    """Create a patient profile"""
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing authorization header")
    
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Invalid authorization header")
    
    try:
        user_id = await repo.get_user_id(token)
    except AuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    
    # Check if user is a patient
    user_profile = await repo.get_profile(user_id)
    if not user_profile or user_profile.get('role') != 'patient':
        raise HTTPException(status_code=403, detail="Only patients can create patient profiles")
    
    # Create patient profile
    profile_data = {
        "user_id": user_id,
        **profile.dict()
    }
    
    try:
        result = repo.supabase.table("patient_profiles").insert(profile_data).select().single().execute()
        return result.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create profile: {str(e)}")


@router.get("/profile", response_model=PatientProfileResponse)
async def get_patient_profile(
    authorization: str = Header(default=""),
    repo = Depends(get_repository)
):
    """Get the authenticated patient's profile"""
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing authorization header")
    
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Invalid authorization header")
    
    try:
        user_id = await repo.get_user_id(token)
    except AuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    
    try:
        result = repo.supabase.table("patient_profiles").select("*").eq("user_id", user_id).single().execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Patient profile not found")
        return result.data
    except Exception as e:
        if "not found" in str(e).lower():
            raise HTTPException(status_code=404, detail="Patient profile not found")
        raise HTTPException(status_code=500, detail=f"Failed to get profile: {str(e)}")


@router.put("/profile", response_model=PatientProfileResponse)
async def update_patient_profile(
    profile: PatientProfileUpdate,
    authorization: str = Header(default=""),
    repo = Depends(get_repository)
):
    """Update the authenticated patient's profile"""
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing authorization header")
    
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Invalid authorization header")
    
    try:
        user_id = await repo.get_user_id(token)
    except AuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    
    # Filter out None values
    update_data = {k: v for k, v in profile.dict().items() if v is not None}
    
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields to update")
    
    try:
        result = repo.supabase.table("patient_profiles").update(update_data).eq("user_id", user_id).select().single().execute()
        return result.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update profile: {str(e)}")
