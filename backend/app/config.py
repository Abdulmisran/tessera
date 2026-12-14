import os

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+psycopg2://pm:pm@localhost:5432/pm")
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
JWT_SECRET = os.getenv("JWT_SECRET", "dev-secret-change-me")
JWT_EXPIRE_MIN = int(os.getenv("JWT_EXPIRE_MIN", "60"))
