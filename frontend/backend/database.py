
import os
from pymongo import MongoClient
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

MONGODB_URI = os.getenv("MONGODB_URI")
DATABASE_NAME = os.getenv("DATABASE_NAME", "cinestream")

client = MongoClient(
    MONGODB_URI,
    serverSelectionTimeoutMS=5000
)

db = client[DATABASE_NAME]

# MongoDB Collections
movies_collection = db["movies"]
users_collection = db["users"]
watchlist_collection = db["watchlist"]


def test_connection():
    try:
        client.admin.command("ping")
        print("MongoDB Connected Successfully!")
        return True

    except Exception as e:
        print("MongoDB Connection Failed:", e)
        return False


def create_collections():
    try:
        existing = db.list_collection_names()

        collections = ["movies", "users", "watchlist"]

        for name in collections:
            if name not in existing:
                db.create_collection(name)
                print(f"{name} collection created!")
            else:
                print(f"{name} collection already exists!")

        return True

    except Exception as e:
        print("Collection Error:", e)
        return False
def update_movie_poster():
    result = movies_collection.update_one(
        {"title": "Avengers Endgame"},
        {
            "$set": {
                "poster": "https://upload.wikimedia.org/wikipedia/en/0/0d/Avengers_Endgame_poster.jpg"
            }
        }
    )

    print("Matched:", result.matched_count)
    print("Updated:", result.modified_count)