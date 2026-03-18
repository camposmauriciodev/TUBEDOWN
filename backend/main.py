from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import uuid
import os
import logging
from .downloader import Downloader

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app = FastAPI(title="TubeDown API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

downloader = Downloader()
tasks = {}

class InfoRequest(BaseModel):
    url: str

class DownloadRequest(BaseModel):
    url: str
    format_id: str
    is_audio: bool = False

@app.post("/info")
async def get_video_info(request: InfoRequest):
    try:
        info = downloader.get_info(request.url)
        return info
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

async def progress_callback(task_id: str, progress: dict):
    tasks[task_id] = progress

async def run_download(task_id: str, url: str, format_id: str, is_audio: bool):
    try:
        await downloader.download(url, format_id, is_audio, lambda p: progress_callback(task_id, p))
    except Exception as e:
        tasks[task_id] = {"status": "error", "message": str(e)}

@app.post("/download")
async def start_download(request: DownloadRequest, background_tasks: BackgroundTasks):
    task_id = str(uuid.uuid4())
    tasks[task_id] = {"status": "queued", "percentage": "0"}
    background_tasks.add_task(run_download, task_id, request.url, request.format_id, request.is_audio)
    return {"task_id": task_id}

@app.get("/status/{task_id}")
async def get_task_status(task_id: str):
    if task_id not in tasks:
        raise HTTPException(status_code=404, detail="Task not found")
    return tasks[task_id]
