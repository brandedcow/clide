from fastapi import FastAPI

from api.chat.router import router as chat_router
from api.models.router import router as models_router

app = FastAPI(title="Clide Backend")

app.include_router(models_router)
app.include_router(chat_router)


@app.get("/")
async def root():
    return {"message": "Clide Backend is running"}


@app.get("/health")
async def health():
    return {"status": "healthy"}
