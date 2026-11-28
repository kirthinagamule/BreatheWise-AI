"""BreatheWise AI - FastAPI entry point.

Run from the project root:   uvicorn backend.main:app --reload --port 8000
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.config import settings
from backend.database import db
from backend.routes import ai, air_quality, health, profile
from backend.services.errors import ServiceError


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    yield


app = FastAPI(
    title="BreatheWise AI API",
    description="Live Indian air-quality data (OpenAQ) + Gemini-powered personal guidance.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.frontend_origins,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Profile-Id"],
)


@app.exception_handler(ServiceError)
async def service_error_handler(_: Request, exc: ServiceError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message, "code": exc.code})


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(p) for p in first.get("loc", []) if p not in ("body", "query"))
    return JSONResponse(
        status_code=422,
        content={"detail": f"Invalid input{' for ' + field if field else ''}: {first.get('msg', 'please check your entry')}.",
                 "code": "validation_error"},
    )


@app.exception_handler(Exception)
async def unexpected_handler(_: Request, exc: Exception):
    # Never leak internals or keys to the client.
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on the server.", "code": "internal_error"})


for module in (health, air_quality, ai, profile):
    app.include_router(module.router)
