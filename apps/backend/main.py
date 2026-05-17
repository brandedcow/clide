from fastapi import FastAPI

from profile.router import router as profile_router

app = FastAPI(title="Clide Backend")

app.include_router(profile_router)


@app.get("/")
async def root():
    return {"message": "Clide Backend is running"}


@app.get("/health")
async def health():
    return {"status": "healthy"}
