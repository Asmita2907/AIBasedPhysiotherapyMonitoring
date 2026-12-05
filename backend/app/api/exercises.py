from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from ..supabase import get_repository

router = APIRouter(prefix="/api/exercises", tags=["exercises"])


class ExerciseResponse(BaseModel):
    id: str
    name: str
    description: str
    target_body_area: str
    starting_position: str
    instructions: List[str]
    required_landmarks: List[str]
    evaluation_config: dict
    safety_instructions: List[str]
    difficulty_level: Optional[str] = None
    estimated_duration_minutes: Optional[int] = None
    active: bool


@router.get("/", response_model=List[ExerciseResponse])
async def list_exercises(
    active_only: bool = True,
    repo = Depends(get_repository)
):
    """List all exercises"""
    try:
        query = repo.supabase.table("exercises").select("*")
        if active_only:
            query = query.eq("active", True)
        result = query.execute()
        return result.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to list exercises: {str(e)}")


@router.get("/{exercise_id}", response_model=ExerciseResponse)
async def get_exercise(
    exercise_id: str,
    repo = Depends(get_repository)
):
    """Get a specific exercise by ID"""
    try:
        result = repo.supabase.table("exercises").select("*").eq("id", exercise_id).single().execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Exercise not found")
        return result.data
    except Exception as e:
        if "not found" in str(e).lower():
            raise HTTPException(status_code=404, detail="Exercise not found")
        raise HTTPException(status_code=500, detail=f"Failed to get exercise: {str(e)}")
