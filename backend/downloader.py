import yt_dlp
import os
import json
import asyncio
import logging
from typing import Callable, Optional

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

class Downloader:
    def __init__(self, download_path: str = "downloads"):
        self.download_path = download_path
        if not os.path.exists(self.download_path):
            os.makedirs(self.download_path)
            logger.info(f"Created download directory: {self.download_path}")
        
        # Check for ffmpeg
        self.ffmpeg_available = self._check_ffmpeg()
        if not self.ffmpeg_available:
            logger.warning("FFMPEG NOT FOUND. Some high-quality formats may fail to download or merge.")

    def _check_ffmpeg(self):
        import subprocess
        try:
            subprocess.run(["ffmpeg", "-version"], capture_output=True, check=True)
            return True
        except (subprocess.CalledProcessError, FileNotFoundError):
            return False

    def get_info(self, url: str):
        logger.info(f"Fetching info for: {url}")
        ydl_opts = {
            'quiet': True,
            'no_warnings': True,
        }
        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(url, download=False)
                sanitized = ydl.sanitize_info(info)
                
                # Filter formats to prioritize MP4/M4A/MP3 and exclude WEBM
                if 'formats' in sanitized:
                    sanitized['formats'] = [
                        f for f in sanitized['formats'] 
                        if (f.get('ext') in ['mp4', 'm4a', 'mp3'] or f.get('vcodec') == 'none') 
                        and f.get('container') != 'webm'
                    ]
                return sanitized
        except Exception as e:
            logger.error(f"Error fetching info: {str(e)}")
            raise

    async def download(self, url: str, format_id: str, is_audio: bool = False, progress_hook: Optional[Callable] = None):
        logger.info(f"Starting {'audio' if is_audio else 'video'} download for {url} with format {format_id}")
        
        loop = asyncio.get_running_loop()

        def hook(d):
            if progress_hook:
                status = d.get('status')
                if status == 'downloading':
                    p = d.get('_percent_str', '0%').replace('%', '').strip()
                    progress = {
                        'status': 'downloading',
                        'downloaded_bytes': d.get('downloaded_bytes'),
                        'total_bytes': d.get('total_bytes') or d.get('total_bytes_estimate'),
                        'speed': d.get('_speed_str'),
                        'eta': d.get('_eta_str'),
                        'percentage': p
                    }
                    loop.call_soon_threadsafe(lambda: asyncio.create_task(progress_hook(progress)))
                elif status == 'finished':
                    loop.call_soon_threadsafe(lambda: asyncio.create_task(progress_hook({'status': 'finished', 'percentage': '100'})))

        # Specialized format strings for MP4 merging and Audio only
        if is_audio:
            # Best audio only (MP3)
            ydl_format = 'bestaudio/best'
            postprocessors = [{
                'key': 'FFmpegExtractAudio',
                'preferredcodec': 'mp3',
                'preferredquality': '192',
            }]
        else:
            # Force MP4 container specifically for video + audio merge
            # This fixes the missing audio issue for >360p
            ydl_format = f'{format_id}+bestaudio[ext=m4a]/bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best'
            postprocessors = [{
                'key': 'FFmpegVideoConvertor',
                'preferedformat': 'mp4',
            }]

        ydl_opts = {
            'format': ydl_format,
            'outtmpl': os.path.join(self.download_path, '%(title)s.%(ext)s'),
            'progress_hooks': [hook],
            'logger': logger,
            'postprocessors': postprocessors if self.ffmpeg_available else [],
            'merge_output_format': 'mp4' if not is_audio else None,
        }

        try:
            result = await loop.run_in_executor(None, self._run_ydl, url, ydl_opts)
            logger.info(f"yt-dlp download finished with result: {result}")
            return result
        except Exception as e:
            logger.error(f"Error during download: {str(e)}")
            if progress_hook:
                loop.call_soon_threadsafe(lambda: asyncio.create_task(progress_hook({'status': 'error', 'message': str(e)})))
            raise

    def _run_ydl(self, url, opts):
        with yt_dlp.YoutubeDL(opts) as ydl:
            return ydl.download([url])
