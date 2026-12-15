import os
import tempfile
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

import main
import yt_downloader


client = TestClient(main.app)


def test_health_endpoints():
    r_web = client.get("/health")
    assert r_web.status_code == 200
    assert r_web.json() == {"status": "ok"}

    r_mob = client.get("/api/mobile/health")
    assert r_mob.status_code == 200
    body = r_mob.json()
    assert body["status"] == "ok"
    assert "youtube" in body["capabilities"]
    assert "instagram" in body["capabilities"]
    assert "resource_discovery" in body["capabilities"]
    assert "ai_intelligence" in body["capabilities"]


def test_youtube_url_validation_rejects_ssrf():
    for bad in [
        "https://evil.com/watch?v=123",
        "file:///etc/passwd",
        "http://127.0.0.1:8000/watch?v=123",
        "https://youtube.com.evil.com/watch?v=123",
    ]:
        r = client.post("/api/mobile/youtube/info", json={"url": bad, "quality": "best"})
        assert r.status_code == 422


def test_instagram_url_validation_rejects_bad_hosts():
    for bad in [
        "https://evil.com/reel/ABC12345/",
        "https://user:pass@www.instagram.com/reel/ABC12345/",
        "https://www.instagram.com/explore/",
    ]:
        r = client.post("/api/mobile/instagram/info", json={"url": bad})
        assert r.status_code == 422


def test_build_format_manifest_never_invents_4k():
    info = {
        "formats": [
            {"vcodec": "avc1", "acodec": "none", "height": 720, "filesize_approx": 10_000_000},
            {"vcodec": "avc1", "acodec": "none", "height": 480, "filesize_approx": 6_000_000},
            {"vcodec": "none", "acodec": "mp4a.40.2", "height": None, "filesize_approx": 2_000_000},
        ]
    }
    manifest = yt_downloader.build_format_manifest(info)
    assert manifest["max_available_height"] == 720
    assert manifest["has_audio"] is True
    ids = [q["id"] for q in manifest["available_qualities"]]
    assert "best" in ids
    assert "720p" in ids
    assert "480p" in ids
    assert "audio" in ids
    assert "1080p" not in ids
    assert "2160p" not in ids


def test_mobile_youtube_info_shorts_manifest():
    fake_info = {
        "id": "short123",
        "title": "Quick Short",
        "duration": 29,
        "thumbnail": "https://i.ytimg.com/vi/short123/hqdefault.jpg",
        "uploader": "Creator",
        "view_count": 1000,
        "formats": [
            {"vcodec": "avc1", "acodec": "mp4a.40.2", "height": 1080, "filesize": 5_000_000},
        ],
    }
    with patch("yt_downloader._extract_yt_info_sync", return_value=fake_info):
        r = client.post(
            "/api/mobile/youtube/info",
            json={"url": "https://www.youtube.com/shorts/short123", "quality": "best"},
        )
    assert r.status_code == 200
    data = r.json()
    assert data["is_short"] is True
    assert data["max_available_height"] == 1080
    assert any(q["id"] == "1080p" for q in data["available_qualities"])


def test_mobile_youtube_strict_quality_unavailable_returns_422():
    async def fake_download(url, quality, strict_quality=False):
        raise yt_downloader.FormatUnavailableError("Requested quality '1080p' is not available for this video.")

    with patch("yt_downloader.download_yt_video", side_effect=fake_download):
        r = client.post(
            "/api/mobile/youtube/download",
            json={"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "quality": "1080p"},
        )
    assert r.status_code == 422
    assert r.headers.get("X-Getreel-Error-Code") == "FORMAT_UNAVAILABLE"


def test_mobile_youtube_private_video_returns_403():
    with patch("yt_downloader._extract_yt_info_sync", side_effect=Exception("ERROR: Private video. Sign in if you've been granted access")):
        r = client.post(
            "/api/mobile/youtube/info",
            json={"url": "https://www.youtube.com/watch?v=priv123456", "quality": "best"},
        )
    assert r.status_code == 403
    assert r.headers.get("X-Getreel-Error-Code") == "RESTRICTED_MEDIA"


def test_mobile_instagram_info_carousel():
    fake_post = SimpleNamespace(
        typename="GraphSidecar",
        is_video=False,
        url="https://cdn.example.com/cover.jpg",
        caption="Carousel post",
        owner_username="creator_ig",
        video_duration=None,
        mediacount=2,
        get_sidecar_nodes=lambda: [
            SimpleNamespace(is_video=False, display_url="https://cdn.example.com/1.jpg"),
            SimpleNamespace(is_video=True, display_url="https://cdn.example.com/2.jpg"),
        ],
    )
    with patch("mobile_api._load_instagram_post", return_value=(fake_post, None)):
        r = client.post(
            "/api/mobile/instagram/info",
            json={"url": "https://www.instagram.com/p/Cabc12345/"},
        )
    assert r.status_code == 200
    body = r.json()
    assert body["media_type"] == "carousel"
    assert body["media_count"] == 2
    assert len(body["items"]) == 2
    assert "zip" in body["available_formats"]
    assert "pdf" in body["available_formats"]


def test_mobile_instagram_carousel_zip_and_pdf_and_partial():
    class FakeLoader:
        dirname_pattern = ""
        filename_pattern = ""

        def download_post(self, post, target):
            out_dir = Path(self.dirname_pattern.format(target=target))
            out_dir.mkdir(parents=True, exist_ok=True)
            for idx in (1, 2):
                img = Image.new("RGB", (32, 32), color=(idx * 40, 100, 150))
                img.save(out_dir / f"{post.shortcode}_{idx}.jpg")
            return True

    fake_post = SimpleNamespace(
        shortcode="Ccarousel1",
        typename="GraphSidecar",
        is_video=False,
        caption="My carousel",
        mediacount=3,  # 3 expected, only 2 downloaded -> partial=True
    )

    with patch("mobile_api._load_instagram_post", return_value=(fake_post, FakeLoader())):
        r_zip = client.post(
            "/api/mobile/instagram/download",
            json={"url": "https://www.instagram.com/p/Ccarousel1/", "format": "zip"},
        )
        assert r_zip.status_code == 200
        assert r_zip.headers["X-Getreel-Media-Count"] == "2"
        assert r_zip.headers["X-Getreel-Expected-Count"] == "3"
        assert r_zip.headers["X-Getreel-Partial"] == "true"
        with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as tmp:
            tmp.write(r_zip.content)
            tmp_path = tmp.name
        try:
            with zipfile.ZipFile(tmp_path) as zf:
                names = zf.namelist()
                assert names == ["01_Ccarousel1_1.jpg", "02_Ccarousel1_2.jpg"]
        finally:
            os.remove(tmp_path)

        r_pdf = client.post(
            "/api/mobile/instagram/download",
            json={"url": "https://www.instagram.com/p/Ccarousel1/", "format": "pdf"},
        )
        assert r_pdf.status_code == 200
        assert r_pdf.headers["content-type"] == "application/pdf"
        assert r_pdf.content.startswith(b"%PDF")

        r_single = client.post(
            "/api/mobile/instagram/download",
            json={"url": "https://www.instagram.com/p/Ccarousel1/", "item_index": 2},
        )
        assert r_single.status_code == 200
        assert r_single.headers["content-type"].startswith("image/jpeg")


def test_mobile_instagram_private_post_returns_403():
    with patch("mobile_api._load_instagram_post", side_effect=Exception("Login required: private post")):
        r = client.post(
            "/api/mobile/instagram/info",
            json={"url": "https://www.instagram.com/reel/Cpriv12345/"},
        )
    assert r.status_code == 403
    assert r.headers.get("X-Getreel-Error-Code") == "RESTRICTED_MEDIA"


def test_mobile_resource_discover_found_and_not_found():
    fake_cached_found = {
        "promised_link": {"url": "https://github.com/example/repo", "winner_layer": "caption", "confidence": "high"},
        "concept_summary": {"topic": "Automated workflow", "what_creator_withholds": "Comment LINK for repo"},
    }
    with patch("cache.get_cached_result", return_value=fake_cached_found), patch(
        "mobile_intelligence._verify_url_reachable", return_value=("verified_reachable", "Example Repo")
    ):
        r = client.post(
            "/api/mobile/resource/discover",
            json={"url": "https://www.instagram.com/reel/Cfound123/", "deep": False},
        )
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "FOUND"
    assert len(body["candidates"]) == 1
    assert body["candidates"][0]["url"] == "https://github.com/example/repo"
    assert body["candidates"][0]["verification_status"] == "verified_reachable"

    fake_cached_none = {
        "promised_link": None,
        "concept_summary": {"topic": "Hidden prompt", "what_creator_withholds": "DM me for prompt"},
    }
    with patch("cache.get_cached_result", return_value=fake_cached_none):
        r2 = client.post(
            "/api/mobile/resource/discover",
            json={"url": "https://www.instagram.com/reel/Cnone123/", "deep": False},
        )
    assert r2.status_code == 200
    body2 = r2.json()
    assert body2["status"] == "NOT_FOUND"
    assert body2["candidates"] == []
    assert "Private DM automations cannot be accessed" in body2["failure_reason"]


def test_mobile_intelligence_analyze_separates_extracted_and_ai():
    fake_cached = {
        "transcript": "Use ffmpeg to extract audio from video.",
        "concept_summary": {
            "topic": "Extract audio with ffmpeg",
            "what_creator_shows": "Running ffmpeg -i input.mp4 output.m4a",
            "what_creator_withholds": "None",
            "tools_mentioned": ["ffmpeg"],
            "key_concepts": ["audio extraction"],
            "claims": [],
            "evidence_quality": "high",
        },
        "roadmap_markdown": "## What This Reel Is Actually Teaching\nExtract audio.\n\n## What You'll Need\n- ffmpeg\n\n## Step-by-Step Guide\n1. Run ffmpeg.\n\n## Common Mistakes to Avoid\n- Missing codec",
        "promised_link": None,
        "content_type": "teaser_tutorial",
        "blocks": [{"type": "markdown_document", "title": "Roadmap", "body": "..."}],
    }
    with patch("cache.get_cached_result", return_value=fake_cached):
        r = client.post(
            "/api/mobile/intelligence/analyze",
            json={"url": "https://www.instagram.com/reel/Cai12345/", "include_resource_discovery": True},
        )
    assert r.status_code == 200
    body = r.json()
    assert body["extracted_from_reel"]["tools_mentioned"] == ["ffmpeg"]
    assert body["ai_guide"]["is_ai_supplementary"] is True
    assert "Supplementary AI guide" in body["ai_guide"]["attribution_note"]
    assert body["ai_guide"]["steps"] == ["Run ffmpeg."]
    assert body["resource_discovery"]["status"] == "NOT_FOUND"


def test_youtube_playlist_url_rejected():
    r = client.post(
        "/api/mobile/youtube/info",
        json={"url": "https://www.youtube.com/playlist?list=PL1234567890", "quality": "best"},
    )
    assert r.status_code == 422


def test_build_format_manifest_vertical_shorts_not_4k():
    info = {
        "formats": [
            {"vcodec": "avc1", "acodec": "mp4a.40.2", "width": 1080, "height": 1920, "filesize_approx": 4_000_000},
        ]
    }
    manifest = yt_downloader.build_format_manifest(info)
    assert manifest["max_available_height"] == 1080
    ids = [q["id"] for q in manifest["available_qualities"]]
    assert "1080p" in ids
    assert "2160p" not in ids


async def test_verify_url_reachable_blocks_ssrf_and_internal_ips():
    import mobile_intelligence

    for bad_url in [
        "http://127.0.0.1:8000/health",
        "http://localhost/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://192.168.1.1/",
        "http://10.0.0.1/",
    ]:
        status, title = await mobile_intelligence._verify_url_reachable(bad_url)
        assert status == "unreachable", f"Expected {bad_url} to be unreachable, got {status}"
        assert title is None


def test_resolve_safe_pinned_target_prevents_dns_rebinding():
    import socket
    import mobile_intelligence

    fake_addr = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))]
    with patch("socket.getaddrinfo", return_value=fake_addr):
        res = mobile_intelligence._resolve_safe_pinned_target("https://example.com/resource?id=1")
    assert res == ("https://93.184.216.34/resource?id=1", "example.com", "example.com")

    mixed_addr = [
        (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443)),
        (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 443)),
    ]
    with patch("socket.getaddrinfo", return_value=mixed_addr):
        assert mobile_intelligence._resolve_safe_pinned_target("https://rebind.example.com/") is None


