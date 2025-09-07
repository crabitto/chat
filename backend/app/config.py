import os

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://chatuser:chatpass@db:5432/chatapp")
SECRET_KEY = os.environ.get("SECRET_KEY", "supersecretkey")
