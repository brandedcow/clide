from fastapi import FastAPI

from api.models.router import router as models_router

app = FastAPI(title="Clide Backend")

app.include_router(models_router)


@app.get("/")
async def root():
    return {"message": "Clide Backend is running"}


@app.get("/health")
async def health():
    return {"status": "healthy"}
