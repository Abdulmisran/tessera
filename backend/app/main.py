from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .db import Base, engine
from .routers import auth, workspaces, projects, tasks, notifications


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)  # swap for Alembic migrations before production
    yield


app = FastAPI(title="Project Management SaaS", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"],
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
for r in (auth, workspaces, projects, tasks, notifications):
    app.include_router(r.router)


@app.get("/health")
def health():
    return {"ok": True}
