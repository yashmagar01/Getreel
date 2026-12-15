"""Additive HTTP routes for the Getreel Android client.

The web client keeps using its existing routes and payloads. Mobile downloads
use direct file responses so the Android app can stream the response to disk
without a process-local token or buffering the media in memory.
"""

from __future__ import annotations

import asyncio
import logging
import mimetypes
import os
import re
import shutil
import subprocess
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

import downloader
import ig_meta
import mobile_intelligence
import yt_downloader

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/mobile", tags=["Android mobile API"])
_INSTAGRAM_SHORTCODE = re.compile(r"^[A-Za-z0-9_-]{5,32}$")
_INSTAGRAM_PATH = re.compile(r"^/(?:p|reel|reels|tv)/([A-Za-z0-9_-]+)/?$", re.IGNORECASE)
_IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
_MEDIA_SUFFIXES = _IMAGE_SUFFIXES | {".mp4"}

_DOWNLOAD_SEMAPHORE = asyncio.Semaphore(4)
_AI_SEMAPHORE = asyncio.Semaphore(2)
_INFO_TIMEOUT_S = 35
_DOWNLOAD_TIMEOUT_S = 180
_AI_TIMEOUT_S = 180


def _http_error(status_code: int, code: str, detail: str, retryable: bool = False) -> HTTPException:
    return HTTPException(
        status_code=status_code,
        detail=detail,
        headers={
            "X-Getreel-Error-Code": code,
            "X-Getreel-Retryable": "true" if retryable else "false",
        },
    )


class YouTubeRequest(BaseModel):
    url: str = Field(min_length=8, max_length=2000)
    quality: Literal["best", "2160p", "1440p", "1080p", "720p", "480p", "360p", "audio"] = "best"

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


class InstagramDownloadRequest(InstagramRequest):
    format: Literal["original", "zip", "pdf", "audio"] = "original"
    item_index: int | None = Field(default=None, ge=1, le=50)


class ResourceDiscoverRequest(InstagramRequest):
    deep: bool = True


class IntelligenceAnalyzeRequest(InstagramRequest):
    include_resource_discovery: bool = True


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
        request_timeout=15,
        max_connection_attempts=1,
    )
    return instaloader.Post.from_shortcode(loader.context, shortcode), loader


def _post_kind(post) -> str:
    if getattr(post, "typename", "") == "GraphSidecar":
        return "carousel"
    return "video" if getattr(post, "is_video", False) else "image"


def _safe_stem(value: str, fallback: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", value).strip("._-")[:96]
    return stem or fallback


def _extract_instagram_items(post) -> list[dict]:
    """Return ordered item descriptors for a carousel, or a single item for non-carousel posts."""
    kind = _post_kind(post)
    if kind != "carousel":
        return [
            {
                "index": 1,
                "media_type": "video" if getattr(post, "is_video", False) else "image",
                "is_video": bool(getattr(post, "is_video", False)),
                "thumbnail": getattr(post, "url", None),
            }
        ]
    items: list[dict] = []
    try:
        nodes = list(post.get_sidecar_nodes())
        for idx, node in enumerate(nodes, start=1):
            is_vid = bool(getattr(node, "is_video", False))
            items.append(
                {
                    "index": idx,
                    "media_type": "video" if is_vid else "image",
                    "is_video": is_vid,
                    "thumbnail": getattr(node, "display_url", None),
                }
            )
    except Exception as exc:
        logger.warning(f"Could not enumerate carousel sidecar nodes: {exc}")
    return items


def _sorted_media_files(work_dir: str) -> list[Path]:
    def _sort_key(path: Path):
        parts = path.stem.rsplit("_", 1)
        idx = int(parts[1]) if len(parts) == 2 and parts[1].isdigit() else 0
        return (parts[0], idx, path.name)

    return sorted(
        (path for path in Path(work_dir).rglob("*") if path.is_file() and path.suffix.lower() in _MEDIA_SUFFIXES),
        key=_sort_key,
    )


def _extract_audio_m4a(video_path: Path, out_path: Path) -> None:
    ffmpeg_bin = shutil.which("ffmpeg") or "ffmpeg"
    proc = subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-i",
            str(video_path),
            "-vn",
            "-acodec",
            "aac",
            "-b:a",
            "192k",
            str(out_path),
        ],
        capture_output=True,
        text=True,
        timeout=60,
    )
    if proc.returncode != 0 or not out_path.exists() or out_path.stat().st_size < 1024:
        stderr = (proc.stderr or "").lower()
        if "does not contain any stream" in stderr or "output file does not contain any stream" in stderr:
            raise ValueError("This Instagram video has no audio track.")
        raise RuntimeError("Could not extract audio from this Instagram video.")


def _build_images_pdf(image_paths: list[Path], out_pdf: Path) -> None:
    from PIL import Image

    if not image_paths:
        raise ValueError("No images available in this post to export as PDF.")
    rgb_images: list[Image.Image] = []
    try:
        for img_path in image_paths:
            with Image.open(img_path) as im:
                rgb_images.append(im.convert("RGB"))
        first, rest = rgb_images[0], rgb_images[1:]
        first.save(out_pdf, format="PDF", save_all=True, append_images=rest, resolution=100.0)
    finally:
        for im in rgb_images:
            try:
                im.close()
            except Exception:
                pass


def _download_instagram_post(
    url: str,
    work_dir: str,
    fmt: Literal["original", "zip", "pdf", "audio"] = "original",
    item_index: int | None = None,
) -> tuple[str, str, str, int, int, bool]:
    """Download Instagram media and return (path, filename, mime, count, expected_count, partial)."""
    shortcode = _instagram_shortcode(url)
    post, loader = _load_instagram_post(shortcode)
    kind = _post_kind(post)
    expected_count = int(getattr(post, "mediacount", 1) or 1) if kind == "carousel" else 1

    target = _safe_stem(shortcode, "instagram_post")
    loader.dirname_pattern = os.path.join(work_dir, "{target}")
    loader.filename_pattern = "{shortcode}"
    downloaded = loader.download_post(post, target=target)
    if not downloaded:
        raise RuntimeError("Instagram returned no downloadable media for this post.")

    files = _sorted_media_files(work_dir)
    if not files:
        raise RuntimeError("Instagram did not return a supported image or video file.")

    # Single-video post: filter out thumbnail sidecars if Instaloader wrote one.
    if kind == "video":
        video_files = [path for path in files if path.suffix.lower() == ".mp4"]
        if video_files:
            files = [video_files[0]]

    if item_index is not None:
        if item_index < 1 or item_index > len(files):
            raise ValueError(f"Carousel item {item_index} is not available (found {len(files)} items).")
        chosen = files[item_index - 1]
        if fmt == "audio":
            if chosen.suffix.lower() != ".mp4":
                raise ValueError("Audio extraction is only supported for video items.")
            out_audio = Path(work_dir) / f"{_safe_stem(shortcode, shortcode)}_{item_index:02d}.m4a"
            _extract_audio_m4a(chosen, out_audio)
            return str(out_audio), out_audio.name, "audio/mp4", 1, 1, False
        mime = mimetypes.guess_type(chosen.name)[0] or "application/octet-stream"
        return str(chosen), chosen.name, mime, 1, 1, False

    if fmt == "audio":
        video_files = [path for path in files if path.suffix.lower() == ".mp4"]
        if not video_files:
            raise ValueError("Audio extraction is only available for Reels and video posts.")
        out_audio = Path(work_dir) / f"{_safe_stem(post.caption or shortcode, shortcode)}.m4a"
        _extract_audio_m4a(video_files[0], out_audio)
        return str(out_audio), out_audio.name, "audio/mp4", 1, 1, False

    if fmt == "pdf":
        image_files = [path for path in files if path.suffix.lower() in _IMAGE_SUFFIXES]
        if not image_files:
            raise ValueError("PDF export requires at least one photo in the post.")
        out_pdf = Path(work_dir) / f"{_safe_stem(post.caption or shortcode, shortcode)}.pdf"
        _build_images_pdf(image_files, out_pdf)
        partial = kind == "carousel" and len(image_files) < expected_count
        return str(out_pdf), out_pdf.name, "application/pdf", len(image_files), expected_count, partial

    if len(files) == 1 and fmt != "zip":
        primary = files[0]
        mime = mimetypes.guess_type(primary.name)[0] or "application/octet-stream"
        partial = kind == "carousel" and expected_count > 1
        return str(primary), primary.name, mime, 1, expected_count, partial

    archive = Path(work_dir) / f"{_safe_stem(post.caption or shortcode, shortcode)}.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as bundle:
        for index, path in enumerate(files, start=1):
            bundle.write(path, arcname=f"{index:02d}_{path.name}")
    partial = len(files) < expected_count
    return str(archive), archive.name, "application/zip", len(files), expected_count, partial


def _safe_instagram_error(exc: Exception) -> tuple[int, str, str, bool]:
    if isinstance(exc, ValueError):
        return 422, "INVALID_FORMAT_OR_ITEM", str(exc), False
    message = str(exc).lower()
    if any(term in message for term in ("private", "login required", "login page", "not logged in")):
        return 403, "RESTRICTED_MEDIA", "This Instagram post is private or requires a login. Only accessible public posts can be downloaded.", False
    if any(term in message for term in ("not found", "does not exist", "no post", "404")):
        return 404, "MEDIA_NOT_FOUND", "This Instagram post could not be found; it may have been removed.", False
    if any(term in message for term in ("429", "rate limit", "too many requests", "please wait a few minutes", "401 unauthorized")):
        return 429, "RATE_LIMITED", "Instagram is temporarily rate-limiting requests. Please try again later.", True
    return 502, "EXTRACTOR_ERROR", "Instagram could not provide this media right now. Check that the post is public and try again later.", True


@router.get("/health")
async def mobile_health():
    """Capability and readiness probe for the Getreel Android client."""
    return {
        "status": "ok",
        "version": "1.0.0",
        "ffmpeg": yt_downloader._ffmpeg_available(),
        "capabilities": ["youtube", "instagram", "resource_discovery", "ai_intelligence"],
    }


@router.post("/youtube/info")
async def mobile_youtube_info(request: YouTubeRequest):
    """Android YouTube metadata + format manifest preflight; does not download the media."""
    try:
        return await asyncio.wait_for(yt_downloader.get_yt_manifest(request.url), timeout=_INFO_TIMEOUT_S)
    except asyncio.TimeoutError as exc:
        raise _http_error(504, "TIMEOUT", "YouTube metadata lookup timed out. Please retry.", retryable=True) from exc
    except Exception as exc:
        err = yt_downloader.classify_yt_error(exc)
        raise _http_error(err.status_code, err.code, str(err), retryable=err.retryable) from exc


@router.post("/youtube/download")
async def mobile_youtube_download(request: YouTubeRequest):
    """Download requested yt-dlp quality (strictly validated) and stream from disk."""
    work_dir = None
    try:
        async with _DOWNLOAD_SEMAPHORE:
            path, work_dir, title = await asyncio.wait_for(
                yt_downloader.download_yt_video(request.url, request.quality, strict_quality=True),
                timeout=_DOWNLOAD_TIMEOUT_S,
            )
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
    except yt_downloader.FormatUnavailableError as exc:
        if work_dir:
            shutil.rmtree(work_dir, ignore_errors=True)
        raise _http_error(422, "FORMAT_UNAVAILABLE", str(exc), retryable=False) from exc
    except asyncio.TimeoutError as exc:
        if work_dir:
            shutil.rmtree(work_dir, ignore_errors=True)
        raise _http_error(504, "TIMEOUT", "YouTube download timed out. Please try again.", retryable=True) from exc
    except HTTPException:
        if work_dir:
            shutil.rmtree(work_dir, ignore_errors=True)
        raise
    except Exception as exc:
        if work_dir:
            shutil.rmtree(work_dir, ignore_errors=True)
        err = yt_downloader.classify_yt_error(exc)
        raise _http_error(err.status_code, err.code, str(err), retryable=err.retryable) from exc


def _yt_dlp_ig_info(url: str) -> dict:
    """Fallback metadata extractor via yt-dlp when Instaloader GraphQL is rate-limited."""
    import yt_dlp

    work_dir = tempfile.mkdtemp(prefix="getreel-ig-info-")
    try:
        ydl_opts: dict = {
            "quiet": True,
            "no_warnings": True,
            "socket_timeout": 20,
            "http_headers": {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            },
        }
        cookies_path = ig_meta.resolve_cookie_path()
        staged = ig_meta.writable_cookie_copy(cookies_path, work_dir)
        if staged:
            ydl_opts["cookiefile"] = staged
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
        if not info:
            raise RuntimeError("Instagram returned no metadata.")
        thumbs = info.get("thumbnails") or []
        thumb = (thumbs[-1].get("url") if thumbs else None) or info.get("thumbnail")
        return {
            "id": info.get("id") or _instagram_shortcode(url),
            "title": info.get("description") or info.get("title") or "Instagram Reel",
            "uploader": info.get("uploader_id") or info.get("uploader") or info.get("channel"),
            "thumbnail": thumb,
            "duration": info.get("duration"),
            "media_type": "video",
            "media_count": 1,
            "items": [
                {
                    "index": 1,
                    "media_type": "video",
                    "is_video": True,
                    "thumbnail": thumb,
                }
            ],
            "available_formats": ["original", "audio"],
        }
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


def _yt_dlp_ig_download(
    url: str,
    work_dir: str,
    fmt: Literal["original", "zip", "pdf", "audio"],
) -> tuple[str, str, str, int, int, bool]:
    """Fallback video/audio download via downloader.download_reel when Instaloader fails."""
    if fmt in ("zip", "pdf"):
        raise ValueError("ZIP/PDF export is only available for photo or carousel posts.")
    res = downloader.download_reel(url, work_dir, extract_audio=False)
    video_path = Path(res["video_path"])
    info = res.get("info") or {}
    stem = _safe_stem(info.get("title") or _instagram_shortcode(url), _instagram_shortcode(url))
    if fmt == "audio":
        out_audio = Path(work_dir) / f"{stem}.m4a"
        _extract_audio_m4a(video_path, out_audio)
        return str(out_audio), out_audio.name, "audio/mp4", 1, 1, False
    out_name = f"{stem}{video_path.suffix.lower() or '.mp4'}"
    return str(video_path), out_name, "video/mp4", 1, 1, False


@router.post("/instagram/info")
async def mobile_instagram_info(request: InstagramRequest):
    """Return public post metadata, media type, carousel items, and available export formats."""
    shortcode = _instagram_shortcode(request.url)
    try:
        try:
            post, _ = await asyncio.wait_for(
                asyncio.to_thread(_load_instagram_post, shortcode),
                timeout=_INFO_TIMEOUT_S,
            )
            kind = _post_kind(post)
            thumb = post.url
            items = _extract_instagram_items(post)
            has_images = any(not item["is_video"] for item in items)
            has_video = any(item["is_video"] for item in items)
            available_formats = ["original"]
            if kind == "carousel":
                available_formats.append("zip")
            if has_images:
                available_formats.append("pdf")
            if has_video and kind != "carousel":
                available_formats.append("audio")

            return {
                "id": shortcode,
                "title": post.caption or f"Instagram {kind}",
                "uploader": post.owner_username,
                "thumbnail": thumb,
                "duration": post.video_duration if post.is_video else None,
                "media_type": kind,
                "media_count": post.mediacount if kind == "carousel" else 1,
                "items": items,
                "available_formats": available_formats,
            }
        except Exception as ig_exc:
            ig_status, _, _, _ = _safe_instagram_error(ig_exc)
            if ig_status in (403, 404):
                raise
            logger.warning(f"Instaloader info failed ({ig_exc}); trying yt-dlp fallback")
            return await asyncio.wait_for(
                asyncio.to_thread(_yt_dlp_ig_info, request.url),
                timeout=_INFO_TIMEOUT_S,
            )
    except asyncio.TimeoutError as exc:
        raise _http_error(504, "TIMEOUT", "Instagram metadata lookup timed out. Please retry.", retryable=True) from exc
    except Exception as exc:
        status, code, detail, retryable = _safe_instagram_error(exc)
        raise _http_error(status, code, detail, retryable=retryable) from exc


@router.post("/instagram/download")
async def mobile_instagram_download(request: InstagramDownloadRequest):
    """Stream original Instagram media, individual carousel item, ZIP, PDF, or audio."""
    work_dir = tempfile.mkdtemp(prefix="getreel-ig-")
    try:
        async with _DOWNLOAD_SEMAPHORE:
            try:
                path, filename, media_type, media_count, expected_count, partial = await asyncio.wait_for(
                    asyncio.to_thread(
                        _download_instagram_post,
                        request.url,
                        work_dir,
                        request.format,
                        request.item_index,
                    ),
                    timeout=_DOWNLOAD_TIMEOUT_S,
                )
            except Exception as ig_exc:
                ig_status, _, _, _ = _safe_instagram_error(ig_exc)
                if request.item_index is not None or ig_status in (403, 404):
                    raise
                logger.warning(f"Instaloader download failed ({ig_exc}); trying yt-dlp fallback")
                path, filename, media_type, media_count, expected_count, partial = await asyncio.wait_for(
                    asyncio.to_thread(_yt_dlp_ig_download, request.url, work_dir, request.format),
                    timeout=_DOWNLOAD_TIMEOUT_S,
                )
        return FileResponse(
            path,
            media_type=media_type,
            filename=filename,
            headers={
                "X-Content-Type-Options": "nosniff",
                "X-Getreel-Media-Count": str(media_count),
                "X-Getreel-Expected-Count": str(expected_count),
                "X-Getreel-Partial": "true" if partial else "false",
                "X-VidSave-Media-Count": str(media_count),
            },
            background=BackgroundTask(shutil.rmtree, work_dir, ignore_errors=True),
        )
    except asyncio.TimeoutError as exc:
        shutil.rmtree(work_dir, ignore_errors=True)
        raise _http_error(504, "TIMEOUT", "Instagram download timed out. Please try again.", retryable=True) from exc
    except Exception as exc:
        shutil.rmtree(work_dir, ignore_errors=True)
        status, code, detail, retryable = _safe_instagram_error(exc)
        raise _http_error(status, code, detail, retryable=retryable) from exc


@router.post("/resource/discover")
async def mobile_resource_discover(request: ResourceDiscoverRequest):
    """Discover publicly accessible creator resources for an Instagram Reel or post."""
    try:
        async with _AI_SEMAPHORE:
            return await asyncio.wait_for(
                mobile_intelligence.discover_reel_resources(request.url, deep=request.deep),
                timeout=_AI_TIMEOUT_S,
            )
    except asyncio.TimeoutError as exc:
        raise _http_error(504, "TIMEOUT", "Resource discovery timed out. Please try again.", retryable=True) from exc
    except HTTPException:
        raise
    except Exception as exc:
        status, code, detail, retryable = _safe_instagram_error(exc)
        raise _http_error(status, code, detail, retryable=retryable) from exc


@router.post("/intelligence/analyze")
async def mobile_intelligence_analyze(request: IntelligenceAnalyzeRequest):
    """Run structured AI Reel Intelligence (transcript, concept, guide, and optional resources)."""
    try:
        async with _AI_SEMAPHORE:
            return await asyncio.wait_for(
                mobile_intelligence.analyze_reel_intelligence(
                    request.url,
                    include_resource_discovery=request.include_resource_discovery,
                ),
                timeout=_AI_TIMEOUT_S,
            )
    except asyncio.TimeoutError as exc:
        raise _http_error(504, "TIMEOUT", "Reel analysis timed out. Please try again.", retryable=True) from exc
    except HTTPException:
        raise
    except Exception as exc:
        status, code, detail, retryable = _safe_instagram_error(exc)
        raise _http_error(status, code, detail, retryable=retryable) from exc
