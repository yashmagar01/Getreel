"""Additive HTTP routes for the VidSave Android client.

The web client keeps using its existing routes and payloads. Mobile downloads
use direct file responses so the Android app can stream the response to disk
without a process-local token or buffering the media in memory.
"""

from __future__ import annotations

import asyncio
import mimetypes
import os
import re
import shutil
import tempfile
import zipfile
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

import instaloader
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from starlette.background import BackgroundTask

import yt_downloader


router = APIRouter(prefix="/api/mobile", tags=["Android mobile API"])
_INSTAGRAM_SHORTCODE = re.compile(r"^[A-Za-z0-9_-]{5,32}$")
_INSTAGRAM_PATH = re.compile(r"^/(?:p|reel|reels|tv)/([A-Za-z0-9_-]+)/?$", re.IGNORECASE)
_MEDIA_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".mp4"}


class YouTubeRequest(BaseModel):
    url: str = Field(min_length=8, max_length=2000)
    quality: Literal["best", "1080p", "720p", "480p", "audio"] = "best"

    @field_validator("url")
    @classmethod
    def validate_youtube_url(cls, value: str) -> str:
        try:
            return yt_downloader.assert_youtube_url(value)
        except ValueError as exc:
            raise ValueError(str(exc)) from exc


class InstagramRequest(BaseModel):
    url: str = Field(min_length=12, max_length=2000)

    @field_validator("url")
    @classmethod
    def validate_instagram_url(cls, value: str) -> str:
        parts = urlsplit(value.strip())
        host = (parts.hostname or "").lower().rstrip(".")
        if (
            parts.scheme not in {"http", "https"}
            or host not in {"instagram.com", "www.instagram.com"}
            or parts.username is not None
            or parts.password is not None
        ):
            raise ValueError("Use a public instagram.com Reel or post link.")
        match = _INSTAGRAM_PATH.fullmatch(parts.path)
        if not match or not _INSTAGRAM_SHORTCODE.fullmatch(match.group(1)):
            raise ValueError("Use an Instagram Reel or post URL such as instagram.com/reel/… or instagram.com/p/…")
        return value.strip()


def _instagram_shortcode(url: str) -> str:
    match = _INSTAGRAM_PATH.fullmatch(urlsplit(url).path)
    if not match:
        raise ValueError("Unsupported Instagram URL.")
    return match.group(1)


def _load_instagram_post(shortcode: str):
    """Resolve one public post with bounded request time and no comment/sidecar metadata crawl."""
    loader = instaloader.Instaloader(
        sleep=False,
        quiet=True,
        download_pictures=True,
        download_videos=True,
        download_video_thumbnails=False,
        download_geotags=False,
        download_comments=False,
        save_metadata=False,
        request_timeout=25,
        max_connection_attempts=2,
    )
    return instaloader.Post.from_shortcode(loader.context, shortcode), loader


def _post_kind(post) -> str:
    if post.typename == "GraphSidecar":
        return "carousel"
    return "video" if post.is_video else "image"


def _safe_stem(value: str, fallback: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", value).strip("._-")[:96]
    return stem or fallback


def _download_instagram_post(url: str, work_dir: str) -> tuple[str, str, str, int]:
    shortcode = _instagram_shortcode(url)
    post, loader = _load_instagram_post(shortcode)
    target = _safe_stem(shortcode, "instagram_post")
    # Keep source assets in a per-request folder; Instaloader preserves each
    # source image/video rather than rendering a preview or transcoding it.
    loader.dirname_pattern = os.path.join(work_dir, "{target}")
    loader.filename_pattern = "{shortcode}"
    downloaded = loader.download_post(post, target=target)
    if not downloaded:
        raise RuntimeError("Instagram returned no downloadable media for this post.")

    files = sorted(
        (path for path in Path(work_dir).rglob("*") if path.is_file() and path.suffix.lower() in _MEDIA_SUFFIXES),
        key=lambda path: (path.stem.rsplit("_", 1)[0], int(path.stem.rsplit("_", 1)[1]) if path.stem.rsplit("_", 1)[-1].isdigit() else 0),
    )
    if not files:
        raise RuntimeError("Instagram did not return a supported image or video file.")

    # A single video post can produce a thumbnail in some extractor versions;
    # return the actual video. A carousel remains a ZIP of original assets.
    video_files = [path for path in files if path.suffix.lower() == ".mp4"]
    if _post_kind(post) == "video" and video_files:
        primary = video_files[0]
        return str(primary), primary.name, "video/mp4", 1
    if len(files) == 1:
        primary = files[0]
        mime = mimetypes.guess_type(primary.name)[0] or "application/octet-stream"
        return str(primary), primary.name, mime, 1

    archive = Path(work_dir) / f"{_safe_stem(post.caption or shortcode, shortcode)}.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as bundle:
        for index, path in enumerate(files, start=1):
            # Stable numbered archive names preserve carousel order and avoid
            # leaking extractor-generated folder paths into the download.
            bundle.write(path, arcname=f"{index:02d}_{path.name}")
    return str(archive), archive.name, "application/zip", len(files)


def _safe_instagram_error(exc: Exception) -> tuple[int, str]:
    message = str(exc).lower()
    if any(term in message for term in ("private", "login required", "login page", "not logged in")):
        return 403, "This Instagram post is private or requires a login. Only accessible public posts can be downloaded."
    if any(term in message for term in ("not found", "does not exist", "no post")):
        return 404, "This Instagram post could not be found; it may have been removed."
    if any(term in message for term in ("429", "rate limit", "too many requests")):
        return 429, "Instagram is temporarily rate-limiting requests. Please try again later."
    return 502, "Instagram could not provide this media right now. Check that the post is public and try again later."


@router.post("/youtube/info")
async def mobile_youtube_info(request: YouTubeRequest):
    """Android YouTube metadata preflight; does not download the media."""
    try:
        return await yt_downloader.get_yt_info(request.url)
    except Exception as exc:
        raise HTTPException(status_code=502, detail="YouTube metadata is temporarily unavailable.") from exc


@router.post("/youtube/download")
async def mobile_youtube_download(request: YouTubeRequest):
    """Download best available yt-dlp quality and stream it from disk to Android."""
    work_dir = None
    try:
        path, work_dir, title = await yt_downloader.download_yt_video(request.url, request.quality)
        file_path = Path(path)
        ext = file_path.suffix.lower()
        media_type = "audio/mp4" if ext == ".m4a" else (mimetypes.guess_type(file_path.name)[0] or "video/mp4")
        filename = f"{yt_downloader._safe_filename(title)}{ext}"
        return FileResponse(
            file_path,
            media_type=media_type,
            filename=filename,
            headers={"X-Content-Type-Options": "nosniff"},
            background=BackgroundTask(shutil.rmtree, work_dir, ignore_errors=True),
        )
    except HTTPException:
        raise
    except Exception as exc:
        if work_dir:
            shutil.rmtree(work_dir, ignore_errors=True)
        raise HTTPException(status_code=502, detail="YouTube could not provide this quality right now. Try Best quality or retry later.") from exc


@router.post("/instagram/info")
async def mobile_instagram_info(request: InstagramRequest):
    """Return public post metadata and a media-type hint for Reels/posts."""
    shortcode = _instagram_shortcode(request.url)
    try:
        post, _ = await asyncio.to_thread(_load_instagram_post, shortcode)
        kind = _post_kind(post)
        thumb = post.url
        return {
            "id": shortcode,
            "title": post.caption or f"Instagram {kind}",
            "uploader": post.owner_username,
            "thumbnail": thumb,
            "duration": post.video_duration if post.is_video else None,
            "media_type": kind,
            "media_count": post.mediacount if kind == "carousel" else 1,
        }
    except Exception as exc:
        status, detail = _safe_instagram_error(exc)
        raise HTTPException(status_code=status, detail=detail) from exc


@router.post("/instagram/download")
async def mobile_instagram_download(request: InstagramRequest):
    """Stream original Instagram media, or ZIP a carousel in source order."""
    work_dir = tempfile.mkdtemp(prefix="vidsave-ig-")
    try:
        path, filename, media_type, media_count = await asyncio.to_thread(
            _download_instagram_post, request.url, work_dir
        )
        return FileResponse(
            path,
            media_type=media_type,
            filename=filename,
            headers={
                "X-Content-Type-Options": "nosniff",
                "X-VidSave-Media-Count": str(media_count),
            },
            background=BackgroundTask(shutil.rmtree, work_dir, ignore_errors=True),
        )
    except Exception as exc:
        shutil.rmtree(work_dir, ignore_errors=True)
        status, detail = _safe_instagram_error(exc)
        raise HTTPException(status_code=status, detail=detail) from exc
