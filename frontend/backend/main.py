
from fastapi import FastAPI, HTTPException, Query, Depends, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field, EmailStr
from typing import Optional
from bson import ObjectId
from datetime import datetime, timezone, timedelta
from pwdlib import PasswordHash
import jwt
import os
import csv
import io
import json
import urllib.parse
import urllib.request
from database import db, test_connection


app = FastAPI(
    title="CineStream API",
    description="Movie Streaming Platform with Authentication",
    version="2.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "https://frontend-three-phi-26.vercel.app",
        "https://cinestream-one-kappa.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

movies_collection = db["movies"]
watchlist_collection = db["watchlist"]
users_collection = db["users"]
reviews_collection = db["reviews"]

password_hash = PasswordHash.recommended()
security = HTTPBearer()

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")

if not JWT_SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY missing from .env file")

JWT_ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = 60 * 24


# ============================
# MODELS
# ============================

class Movie(BaseModel):
    title: str
    description: str = ""
    genre: str = "Other"
    poster: str = ""
    rating: float = 0
    release_year: Optional[int] = None
    streaming_url: str = ""


class UserSignup(BaseModel):
    username: str = Field(min_length=3, max_length=30)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    review: str = Field(min_length=3, max_length=1000)


# ============================
# HELPERS
# ============================

def serialize_movie(movie):
    movie["_id"] = str(movie["_id"])
    return movie


def create_access_token(user_id):
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "exp": expire
    }

    return jwt.encode(
        payload,
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    token = credentials.credentials

    try:
        payload = jwt.decode(
            token,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM]
        )

        user_id = payload.get("sub")

        if not user_id or not ObjectId.is_valid(user_id):
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token"
            )

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=401,
            detail="Token expired. Please login again."
        )

    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Invalid authentication token"
        )

    user = users_collection.find_one({
        "_id": ObjectId(user_id)
    })

    if not user:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return user


def serialize_review(review):
    return {
        "id": str(review["_id"]),
        "movie_id": str(review["movie_id"]),
        "user_id": str(review["user_id"]),
        "username": review["username"],
        "rating": review["rating"],
        "review": review["review"],
        "created_at": review["created_at"].isoformat(),
        "updated_at": review["updated_at"].isoformat()
    }


# ============================
# BASIC APIs
# ============================

@app.get("/")
def home():
    return {"message": "CineStream API is running!"}


@app.get("/api/health")
def health():
    return {
        "status": "success",
        "backend": "Python FastAPI",
        "message": "Frontend connection ready!"
    }


@app.get("/api/database-status")
def database_status():
    try:
        test_connection()

        return {
            "status": "success",
            "database": "MongoDB Atlas",
            "message": "Database connected successfully!"
        }

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed"
        )


# ============================
# AUTHENTICATION APIs
# ============================

@app.post("/api/auth/signup")
def signup(user: UserSignup):

    email = user.email.strip().lower()
    username = user.username.strip()

    existing_user = users_collection.find_one({
        "$or": [
            {"email": email},
            {"username": username}
        ]
    })

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Email or username already registered"
        )

    new_user = {
        "username": username,
        "email": email,
        "password": password_hash.hash(user.password),
        "created_at": datetime.now(timezone.utc)
    }

    result = users_collection.insert_one(new_user)

    token = create_access_token(result.inserted_id)

    return {
        "status": "success",
        "message": "Account created successfully!",
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": str(result.inserted_id),
            "username": username,
            "email": email
        }
    }


@app.post("/api/auth/login")
def login(user: UserLogin):

    email = user.email.strip().lower()

    existing_user = users_collection.find_one({
        "email": email
    })

    if not existing_user:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    if not password_hash.verify(
        user.password,
        existing_user["password"]
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    token = create_access_token(existing_user["_id"])

    return {
        "status": "success",
        "message": "Login successful!",
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": str(existing_user["_id"]),
            "username": existing_user["username"],
            "email": existing_user["email"]
        }
    }



@app.get("/api/auth/me")
def get_profile(current_user=Depends(get_current_user)):

    return {
        "status": "success",
        "user": {
            "id": str(current_user["_id"]),
            "username": current_user["username"],
            "email": current_user["email"],
            "created_at": current_user.get("created_at")
        }
    }


@app.get("/api/movies")
def get_movies(
    search: Optional[str] = Query(default=None),
    genre: Optional[str] = Query(default=None)
):

    query = {}

    if search:
        query["title"] = {
            "$regex": search,
            "$options": "i"
        }

    if genre:
        query["genre"] = {
            "$regex": f"^{genre}$",
            "$options": "i"
        }

    movies = list(movies_collection.find(query))

    return {
        "status": "success",
        "total": len(movies),
        "movies": [
            serialize_movie(movie)
            for movie in movies
        ]
    }

# ============================
# MOVIE APIs
# ============================

@app.post("/api/movies")
def add_movie(movie: Movie):

    result = movies_collection.insert_one(
        movie.model_dump()
    )

    return {
        "status": "success",
        "message": "Movie added successfully!",
        "movie_id": str(result.inserted_id)
    }


@app.post("/api/movies/bulk-import")
async def bulk_import_movies(
    file: UploadFile = File(...),
    current_user=Depends(get_current_user)
):
    """
    Import movies from a UTF-8 CSV file.
    Required column: title
    Optional columns: description, genre, poster, rating, release_year, streaming_url
    Duplicate title + release_year combinations are skipped.
    """
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a .csv file"
        )

    try:
        content = await file.read()

        # Keep uploads small enough to avoid accidental huge imports.
        if len(content) > 5 * 1024 * 1024:
            raise HTTPException(
                status_code=413,
                detail="CSV file is too large. Maximum size is 5 MB."
            )

        try:
            csv_text = content.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise HTTPException(
                status_code=400,
                detail="CSV must use UTF-8 encoding"
            )

        reader = csv.DictReader(io.StringIO(csv_text))

        if not reader.fieldnames:
            raise HTTPException(
                status_code=400,
                detail="CSV file is empty or missing a header row"
            )

        # Normalize header names so Title / title / TITLE all work.
        reader.fieldnames = [
            (name or "").strip().lower()
            for name in reader.fieldnames
        ]

        if "title" not in reader.fieldnames:
            raise HTTPException(
                status_code=400,
                detail="CSV must contain a 'title' column"
            )

        existing_movies = movies_collection.find(
            {},
            {"title": 1, "release_year": 1}
        )

        existing_keys = {
            (
                (movie.get("title") or "").strip().casefold(),
                movie.get("release_year")
            )
            for movie in existing_movies
        }

        documents = []
        errors = []
        skipped = 0
        processed = 0

        for row_number, row in enumerate(reader, start=2):
            processed += 1

            if processed > 5000:
                raise HTTPException(
                    status_code=413,
                    detail="CSV contains more than 5,000 rows. Split it into smaller files."
                )

            title = (row.get("title") or "").strip()

            if not title:
                skipped += 1
                errors.append({
                    "row": row_number,
                    "reason": "Missing movie title"
                })
                continue

            try:
                rating_raw = (row.get("rating") or "0").strip()
                year_raw = (row.get("release_year") or "").strip()

                rating = float(rating_raw) if rating_raw else 0.0
                release_year = int(year_raw) if year_raw else None

                if not 0 <= rating <= 10:
                    raise ValueError("Rating must be between 0 and 10")

                if release_year is not None and not 1800 <= release_year <= 2100:
                    raise ValueError("Release year must be between 1800 and 2100")

                duplicate_key = (title.casefold(), release_year)

                if duplicate_key in existing_keys:
                    skipped += 1
                    errors.append({
                        "row": row_number,
                        "title": title,
                        "reason": "Duplicate movie (same title and release year)"
                    })
                    continue

                document = {
                    "title": title,
                    "description": (row.get("description") or "").strip(),
                    "genre": (row.get("genre") or "Other").strip() or "Other",
                    "poster": (row.get("poster") or "").strip(),
                    "rating": rating,
                    "release_year": release_year,
                    "streaming_url": (row.get("streaming_url") or "").strip()
                }

                documents.append(document)
                # Also catches duplicates repeated inside this same CSV.
                existing_keys.add(duplicate_key)

            except (ValueError, TypeError) as exc:
                skipped += 1
                errors.append({
                    "row": row_number,
                    "title": title,
                    "reason": str(exc)
                })

        inserted = 0
        if documents:
            result = movies_collection.insert_many(documents, ordered=False)
            inserted = len(result.inserted_ids)

        return {
            "status": "success",
            "message": "Bulk movie import completed",
            "total_rows": processed,
            "inserted": inserted,
            "skipped": skipped,
            "errors": errors
        }

    finally:
        await file.close()

@app.post("/api/movies/copy-endgame-stream")
def copy_endgame_stream(current_user=Depends(get_current_user)):

    endgame = movies_collection.find_one({
        "title": {
            "$regex": "Avengers: Endgame",
            "$options": "i"
        }
    })

    if not endgame or not endgame.get("streaming_url"):
        raise HTTPException(
            status_code=404,
            detail="Endgame streaming URL not found"
        )

    result = movies_collection.update_many(
        {},
        {
            "$set": {
                "streaming_url": endgame["streaming_url"]
            }
        }
    )

    return {
        "status": "success",
        "updated_movies": result.modified_count,
        "message": "Endgame video assigned to all movies!"
    }
@app.get("/api/movies/{movie_id}")
def get_movie(movie_id: str):

    if not ObjectId.is_valid(movie_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid movie ID"
        )

    movie = movies_collection.find_one({
        "_id": ObjectId(movie_id)
    })

    if not movie:
        raise HTTPException(
            status_code=404,
            detail="Movie not found"
        )

    return serialize_movie(movie)

# ============================
# AUTOMATIC MOVIE POSTER FETCH
# ============================

@app.post("/api/movies/fetch-posters")
def fetch_movie_posters(
    limit: int = Query(default=10, ge=1, le=20),
    current_user: dict = Depends(get_current_user)
):
    api_key = os.getenv("OMDB_API_KEY")

    if not api_key:
        raise HTTPException(status_code=500, detail="OMDb API key not configured")

    movies = list(
        movies_collection.find({
            "$or": [
                {"poster": ""},
                {"poster": {"$exists": False}},
                {"poster": None}
            ]
        }).limit(limit)
    )

    updated = 0
    skipped = 0
    errors = []

    for movie in movies:
        try:
            params = {
                "apikey": api_key,
                "t": movie.get("title", ""),
                "type": "movie"
            }

            if movie.get("release_year"):
                params["y"] = str(movie["release_year"])

            url = "https://www.omdbapi.com/?" + urllib.parse.urlencode(params)
            print("OMDb request:", urllib.parse.urlencode({**params, "apikey": "HIDDEN"}))

            with urllib.request.urlopen(url, timeout=15) as response:
                data = json.loads(response.read().decode("utf-8"))

            poster = data.get("Poster")

            if data.get("Response") == "True" and poster and poster != "N/A":
                movies_collection.update_one(
                    {"_id": movie["_id"]},
                    {"$set": {"poster": poster}}
                )
                updated += 1
            else:
                skipped += 1

        except Exception as e:
            errors.append({
                "title": movie.get("title", ""),
                "error": str(e)
            })

    return {
        "processed": len(movies),
        "updated": updated,
        "skipped": skipped,
        "remaining": movies_collection.count_documents({
            "$or": [
                {"poster": ""},
                {"poster": {"$exists": False}},
                {"poster": None}
            ]
        }),
        "errors": errors
    }
# ============================
# MOVIE RATINGS & REVIEWS APIs
# ============================

# Get all reviews and average rating of a movie

@app.get("/api/movies/{movie_id}/reviews")
def get_movie_reviews(movie_id: str):

    if not ObjectId.is_valid(movie_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid movie ID"
        )

    movie_object_id = ObjectId(movie_id)

    movie = movies_collection.find_one({
        "_id": movie_object_id
    })

    if not movie:
        raise HTTPException(
            status_code=404,
            detail="Movie not found"
        )

    reviews = list(
        reviews_collection.find({
            "movie_id": movie_object_id
        }).sort("updated_at", -1)
    )

    total_reviews = len(reviews)

    average_rating = (
        round(
            sum(item["rating"] for item in reviews) / total_reviews,
            1
        )
        if total_reviews else 0
    )

    return {
        "status": "success",
        "movie_id": movie_id,
        "total_reviews": total_reviews,
        "average_rating": average_rating,
        "reviews": [
            serialize_review(item)
            for item in reviews
        ]
    }


# Add a review or update your existing review

@app.post("/api/movies/{movie_id}/reviews")
def add_or_update_review(
    movie_id: str,
    review_data: ReviewCreate,
    current_user=Depends(get_current_user)
):

    if not ObjectId.is_valid(movie_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid movie ID"
        )

    movie_object_id = ObjectId(movie_id)

    movie = movies_collection.find_one({
        "_id": movie_object_id
    })

    if not movie:
        raise HTTPException(
            status_code=404,
            detail="Movie not found"
        )

    existing_review = reviews_collection.find_one({
        "movie_id": movie_object_id,
        "user_id": current_user["_id"]
    })

    now = datetime.now(timezone.utc)

    review_document = {
        "movie_id": movie_object_id,
        "user_id": current_user["_id"],
        "username": current_user["username"],
        "rating": review_data.rating,
        "review": review_data.review.strip(),
        "updated_at": now
    }

    if existing_review:

        reviews_collection.update_one(
            {
                "_id": existing_review["_id"]
            },
            {
                "$set": review_document
            }
        )

        message = "Review updated successfully!"

    else:

        review_document["created_at"] = now

        reviews_collection.insert_one(review_document)

        message = "Review added successfully!"

    return {
        "status": "success",
        "message": message
    }


# Delete your own review

@app.delete("/api/movies/{movie_id}/reviews")
def delete_review(
    movie_id: str,
    current_user=Depends(get_current_user)
):

    if not ObjectId.is_valid(movie_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid movie ID"
        )

    result = reviews_collection.delete_one({
        "movie_id": ObjectId(movie_id),
        "user_id": current_user["_id"]
    })

    if result.deleted_count == 0:
        raise HTTPException(
            status_code=404,
            detail="Your review was not found"
        )

    return {
        "status": "success",
        "message": "Review deleted successfully!"
    }


# ============================
# USER WATCHLIST APIs
# ============================

@app.post("/api/watchlist/{movie_id}")
def add_to_watchlist(
    movie_id: str,
    current_user=Depends(get_current_user)
):

    if not ObjectId.is_valid(movie_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid movie ID"
        )

    movie_object_id = ObjectId(movie_id)

    movie = movies_collection.find_one({
        "_id": movie_object_id
    })

    if not movie:
        raise HTTPException(
            status_code=404,
            detail="Movie not found"
        )

    existing = watchlist_collection.find_one({
        "user_id": current_user["_id"],
        "movie_id": movie_object_id
    })

    if existing:
        return {
            "status": "success",
            "message": "Movie is already in your watchlist!"
        }

    watchlist_collection.insert_one({
        "user_id": current_user["_id"],
        "movie_id": movie_object_id,
        "added_at": datetime.now(timezone.utc)
    })

    return {
        "status": "success",
        "message": "Movie added to watchlist!"
    }


@app.get("/api/watchlist")
def get_watchlist(
    current_user=Depends(get_current_user)
):

    items = list(
        watchlist_collection.find({
            "user_id": current_user["_id"]
        }).sort("added_at", -1)
    )

    saved_movies = []

    for item in items:

        movie = movies_collection.find_one({
            "_id": item["movie_id"]
        })

        if movie:
            movie = serialize_movie(movie)
            movie["added_at"] = item["added_at"].isoformat()
            saved_movies.append(movie)

    return {
        "status": "success",
        "total": len(saved_movies),
        "movies": saved_movies
    }


@app.delete("/api/watchlist/{movie_id}")
def remove_from_watchlist(
    movie_id: str,
    current_user=Depends(get_current_user)
):

    if not ObjectId.is_valid(movie_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid movie ID"
        )

    result = watchlist_collection.delete_one({
        "user_id": current_user["_id"],
        "movie_id": ObjectId(movie_id)
    })

    if result.deleted_count == 0:
        raise HTTPException(
            status_code=404,
            detail="Movie not found in your watchlist"
        )

    return {
        "status": "success",
        "message": "Movie removed from watchlist!"
    }
