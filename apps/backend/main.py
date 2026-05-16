from fastapi import FastAPI

app = FastAPI(title="Clide Backend")

@app.get("/")
async def root():
    return {"message": "Clide Backend is running"}

@app.get("/health")
async def health():
    return {"status": "healthy"}
