"""Mobile Resource Discovery and AI Reel Intelligence adapters.

Reuses the existing web backend pipeline (ig_meta, downloader, transcriber,
frame_extractor, analyzer, content_classifier, content_strategies,
roadmap_generator, link_finder, cache) without modifying web SSE routes.
"""

from __future__ import annotations

import asyncio
import ipaddress
import logging
import os
import re
import shutil
import socket
import tempfile
from typing import Literal
from urllib.parse import urljoin, urlsplit

import httpx

import analyzer
import cache
import content_classifier
import content_strategies
import downloader
import frame_extractor
import ig_meta
import link_finder
import roadmap_generator
import transcriber

logger = logging.getLogger(__name__)

OutcomeStatus = Literal["FOUND", "POSSIBLE_MATCH", "NOT_FOUND", "INACCESSIBLE", "FAILED"]

_GATE_PATTERN = re.compile(
    r"(?:comment\s+[\"'“‘\w]+|dm\s+(?:you|me)|i['’]ll\s+dm|link\s+in\s+bio|drop\s+a\s+comment)",
    re.IGNORECASE,
)


_MAX_VERIFY_REDIRECTS = 3
_MAX_VERIFY_BYTES = 65536


def _is_public_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    return not (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def _resolve_safe_pinned_target(url: str) -> tuple[str, str, str] | None:
    """Resolve hostname once, verify all IPs are public, and return (pinned_url, host_header, sni_host)."""
    parts = urlsplit(url)
    if parts.scheme not in {"http", "https"} or not parts.hostname:
        return None
    if parts.username is not None or parts.password is not None:
        return None
    host = parts.hostname.lower().rstrip(".")
    if host in {"localhost", "metadata.google.internal"} or host.endswith((".local", ".internal")):
        return None
    port = parts.port or (443 if parts.scheme == "https" else 80)
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror:
        return None
    if not infos:
        return None
    ips = [info[4][0] for info in infos]
    if not all(_is_public_ip(ip) for ip in ips):
        return None

    chosen_ip = ips[0]
    ip_host = f"[{chosen_ip}]" if ":" in chosen_ip else chosen_ip
    default_port = 443 if parts.scheme == "https" else 80
    ip_netloc = f"{ip_host}:{port}" if port != default_port else ip_host
    path_query = parts.path or "/"
    if parts.query:
        path_query = f"{path_query}?{parts.query}"
    pinned_url = f"{parts.scheme}://{ip_netloc}{path_query}"
    return pinned_url, parts.netloc, host


async def _verify_url_reachable(url: str) -> tuple[str, str | None]:
    """Perform a bounded, DNS-pinning SSRF-safe read-only reachability check on a candidate URL."""
    if not url or link_finder.is_junk_url(url):
        return "unreachable", None
    current = url
    try:
        async with httpx.AsyncClient(follow_redirects=False, timeout=6.0) as client:
            for _ in range(_MAX_VERIFY_REDIRECTS + 1):
                target = await asyncio.to_thread(_resolve_safe_pinned_target, current)
                if not target:
                    return "unreachable", None
                pinned_url, host_header, sni_host = target
                req_headers = {"Host": host_header, "User-Agent": "Mozilla/5.0"}
                req_ext = {"sni_hostname": sni_host} if pinned_url.startswith("https://") else {}

                resp = await client.head(pinned_url, headers=req_headers, extensions=req_ext)
                if resp.status_code in {301, 302, 303, 307, 308} and resp.headers.get("location"):
                    current = urljoin(current, resp.headers["location"])
                    continue
                if resp.status_code >= 400:
                    async with client.stream("GET", pinned_url, headers=req_headers, extensions=req_ext) as get_resp:
                        if get_resp.status_code in {301, 302, 303, 307, 308} and get_resp.headers.get("location"):
                            current = urljoin(current, get_resp.headers["location"])
                            continue
                        if 200 <= get_resp.status_code < 400:
                            title = await _read_bounded_title(get_resp)
                            return "verified_reachable", title
                        return "unverified", None
                if 200 <= resp.status_code < 400:
                    title = None
                    ct = (resp.headers.get("content-type") or "").lower()
                    if "text/html" in ct:
                        async with client.stream("GET", pinned_url, headers=req_headers, extensions=req_ext) as get_resp:
                            if 200 <= get_resp.status_code < 400:
                                title = await _read_bounded_title(get_resp)
                    return "verified_reachable", title
                return "unverified", None
        return "unverified", None
    except Exception:
        return "unverified", None


async def _read_bounded_title(resp: httpx.Response) -> str | None:
    ct = (resp.headers.get("content-type") or "").lower()
    if "text/html" not in ct:
        return None
    buf = bytearray()
    async for chunk in resp.aiter_bytes():
        buf.extend(chunk)
        if len(buf) >= _MAX_VERIFY_BYTES:
            break
    text = bytes(buf[:_MAX_VERIFY_BYTES]).decode("utf-8", errors="ignore")
    m = re.search(r"<title[^>]*>(.*?)</title>", text, re.IGNORECASE | re.DOTALL)
    if m:
        return re.sub(r"\s+", " ", m.group(1)).strip()[:140]
    return None


def _extract_promise_description(caption: str, concept: dict | None) -> str | None:
    withheld = (concept or {}).get("what_creator_withholds") or ""
    if withheld and withheld.strip().lower() not in {"none", "not specified", "n/a"}:
        return withheld.strip()
    if caption:
        m = _GATE_PATTERN.search(caption)
        if m:
            return f"Creator referenced a resource or gate in caption ({m.group(0).strip()})."
    return None


def _confidence_score(raw_conf: object, winner_layer: str) -> float:
    if isinstance(raw_conf, (int, float)):
        val = float(raw_conf)
        return val / 100.0 if val > 1.0 else max(0.0, min(1.0, val))
    if isinstance(raw_conf, str):
        mapping = {"high": 0.88, "medium": 0.62, "low": 0.35}
        if raw_conf.lower() in mapping:
            return mapping[raw_conf.lower()]
    if winner_layer in {"comments", "caption", "info_dict"}:
        return 0.85
    if winner_layer in {"bio", "link_aggregator", "targeted_search", "youtube"}:
        return 0.65
    return 0.45


async def _build_candidate(raw: dict) -> dict | None:
    url = (raw or {}).get("url") or ""
    if not url or link_finder.is_junk_url(url):
        return None
    winner_layer = str(raw.get("winner_layer") or raw.get("source") or "public_evidence")
    confidence = _confidence_score(raw.get("confidence"), winner_layer)
    verification_status, page_title = await _verify_url_reachable(url)
    evidence = raw.get("reason") or raw.get("evidence") or f"Matched via {winner_layer.replace('_', ' ')}."
    return {
        "url": url,
        "title": page_title or raw.get("title") or urlsplit(url).netloc,
        "source": winner_layer,
        "confidence": round(confidence, 2),
        "evidence": evidence,
        "verification_status": verification_status,
    }


def _outcome_from_candidates(candidates: list[dict], promise: str | None) -> tuple[OutcomeStatus, str | None]:
    if not candidates:
        if promise:
            return (
                "NOT_FOUND",
                "No verified public resource link was found in caption, visible comments, bio, or public search. Private DM automations cannot be accessed.",
            )
        return (
            "NOT_FOUND",
            "No public resource links were detected for this Reel.",
        )
    best = max(candidates, key=lambda c: c["confidence"])
    if best["confidence"] >= 0.72 and best["verification_status"] == "verified_reachable":
        return "FOUND", None
    return "POSSIBLE_MATCH", None


async def discover_reel_resources(url: str, deep: bool = True) -> dict:
    """Run public-evidence resource discovery for an Instagram Reel or post."""
    cached = cache.get_cached_result(url)
    if cached:
        promised = cached.get("promised_link")
        concept = cached.get("concept_summary") or {}
        candidates: list[dict] = []
        if isinstance(promised, dict) and promised.get("url"):
            cand = await _build_candidate(promised)
            if cand:
                candidates.append(cand)
        promise_desc = _extract_promise_description("", concept)
        status, failure_reason = _outcome_from_candidates(candidates, promise_desc)
        return {
            "status": status,
            "reel_metadata": {
                "id": url.rstrip("/").split("/")[-1],
                "title": concept.get("topic") or "Instagram Reel",
                "uploader": None,
                "thumbnail": None,
                "duration": None,
                "caption": None,
            },
            "identified_topic": concept.get("topic"),
            "promised_resource_description": promise_desc,
            "candidates": candidates,
            "failure_reason": failure_reason,
            "from_cache": True,
        }

    meta: dict | None = None
    try:
        meta = await ig_meta.fetch_ig_meta(url)
    except Exception as exc:
        logger.warning(f"Mobile resource discovery oEmbed failed: {exc}")

    temp_dir = tempfile.mkdtemp(prefix="getreel-res-")
    try:
        info: dict = {}
        transcript = ""
        concept: dict = {}
        try:
            dl = await asyncio.to_thread(downloader.download_reel, url, temp_dir, deep)
            info = ig_meta.enrich_info_with_meta(dl.get("info") or {}, meta)
            audio_path = dl.get("audio_path")
            video_path = dl.get("video_path")
            if deep and audio_path and os.path.exists(audio_path):
                caption = info.get("description") or ""
                try:
                    transcript, frames = await asyncio.gather(
                        asyncio.to_thread(transcriber.transcribe_audio, audio_path, caption),
                        asyncio.to_thread(frame_extractor.extract_frames, video_path, temp_dir),
                    )
                    concept = await asyncio.to_thread(analyzer.analyze_concept, transcript, frames, caption)
                except Exception as ai_exc:
                    logger.warning(f"Resource discovery AI enrichment skipped: {ai_exc}")
        except Exception as dl_exc:
            msg = str(dl_exc).lower()
            if any(k in msg for k in ("private", "login", "restricted", "not found", "does not exist")):
                return {
                    "status": "INACCESSIBLE",
                    "reel_metadata": {
                        "id": url.rstrip("/").split("/")[-1],
                        "title": (meta or {}).get("title") or "Instagram Reel",
                        "uploader": (meta or {}).get("author_name"),
                        "thumbnail": (meta or {}).get("thumbnail_url"),
                        "duration": None,
                        "caption": (meta or {}).get("title"),
                    },
                    "identified_topic": None,
                    "promised_resource_description": None,
                    "candidates": [],
                    "failure_reason": str(dl_exc),
                    "from_cache": False,
                }
            if not meta:
                return {
                    "status": "FAILED",
                    "reel_metadata": None,
                    "identified_topic": None,
                    "promised_resource_description": None,
                    "candidates": [],
                    "failure_reason": str(dl_exc),
                    "from_cache": False,
                }
            info = ig_meta.enrich_info_with_meta({}, meta)

        caption = info.get("description") or (meta or {}).get("title") or ""
        comments = info.get("comments") or []

        candidates: list[dict] = []
        seen_urls: set[str] = set()

        # Collect Tier 1 instant signals + full find_promised_link
        for layer_name, fn, args in [
            ("comments", link_finder._check_comments, (comments, info.get("uploader_id", ""))),
            ("info_dict", link_finder._check_info_dict, (info,)),
            ("caption", link_finder._check_caption, (info,)),
        ]:
            try:
                res = await asyncio.wait_for(asyncio.to_thread(fn, *args), timeout=8.0)
                if res and res.get("url") and res["url"] not in seen_urls:
                    res.setdefault("winner_layer", layer_name)
                    cand = await _build_candidate(res)
                    if cand:
                        seen_urls.add(cand["url"])
                        candidates.append(cand)
            except Exception:
                pass

        if deep:
            try:
                winner = await link_finder.find_promised_link(
                    info, transcript, concept, comments=comments, caption=caption, deep=True
                )
                if winner and winner.get("url") and winner["url"] not in seen_urls:
                    cand = await _build_candidate(winner)
                    if cand:
                        seen_urls.add(cand["url"])
                        candidates.append(cand)
            except Exception as lf_exc:
                logger.warning(f"find_promised_link failed: {lf_exc}")

        candidates.sort(key=lambda c: c["confidence"], reverse=True)
        promise_desc = _extract_promise_description(caption, concept)
        status, failure_reason = _outcome_from_candidates(candidates, promise_desc)

        return {
            "status": status,
            "reel_metadata": {
                "id": info.get("id") or url.rstrip("/").split("/")[-1],
                "title": info.get("title") or (meta or {}).get("title") or "Instagram Reel",
                "uploader": info.get("uploader") or info.get("channel") or (meta or {}).get("author_name"),
                "thumbnail": info.get("thumbnail") or (meta or {}).get("thumbnail_url"),
                "duration": info.get("duration"),
                "caption": caption or None,
            },
            "identified_topic": concept.get("topic") or None,
            "promised_resource_description": promise_desc,
            "candidates": candidates,
            "failure_reason": failure_reason,
            "from_cache": False,
        }
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


def _parse_guide_sections(roadmap_md: str) -> dict:
    """Extract structured guide sections from markdown without inventing content."""
    sections: dict[str, list[str] | str] = {}
    current_heading = "summary"
    buf: list[str] = []

    for line in (roadmap_md or "").splitlines():
        if line.startswith("## "):
            if buf:
                sections[current_heading] = "\n".join(buf).strip()
            current_heading = line[3:].strip().lower()
            buf = []
        else:
            buf.append(line)
    if buf:
        sections[current_heading] = "\n".join(buf).strip()

    code_snippets = [m.strip() for m in re.findall(r"```(?:\w+)?\n(.*?)```", roadmap_md or "", re.DOTALL)]

    def _bullets(text: str) -> list[str]:
        out: list[str] = []
        for ln in text.splitlines():
            cleaned = re.sub(r"^(?:[-*]|\d+[.)])\s+", "", ln.strip())
            if cleaned:
                out.append(cleaned)
        return out

    summary = ""
    steps: list[str] = []
    required_tools: list[str] = []
    common_mistakes: list[str] = []

    for heading, body in sections.items():
        if not isinstance(body, str):
            continue
        if "teaching" in heading or heading == "summary":
            summary = body
        elif "need" in heading or "tool" in heading:
            required_tools = _bullets(body)
        elif "step" in heading or "guide" in heading:
            steps = _bullets(body)
        elif "mistake" in heading or "pitfall" in heading:
            common_mistakes = _bullets(body)

    return {
        "summary": summary,
        "steps": steps,
        "required_tools": required_tools,
        "common_mistakes": common_mistakes,
        "code_snippets": code_snippets,
    }


async def analyze_reel_intelligence(url: str, include_resource_discovery: bool = True) -> dict:
    """Run full AI Reel Intelligence + optional Resource Discovery with clear attribution."""
    cached = cache.get_cached_result(url)
    if cached:
        concept = cached.get("concept_summary") or {}
        roadmap = cached.get("roadmap_markdown") or ""
        parsed = _parse_guide_sections(roadmap)
        blocks = cached.get("blocks") or []
        resource_discovery = None
        if include_resource_discovery:
            resource_discovery = await discover_reel_resources(url, deep=False)
        return {
            "reel_metadata": {
                "id": url.rstrip("/").split("/")[-1],
                "title": concept.get("topic") or "Instagram Reel",
                "uploader": None,
                "thumbnail": None,
                "duration": None,
            },
            "extracted_from_reel": {
                "topic": concept.get("topic") or "",
                "what_creator_shows": concept.get("what_creator_shows") or "",
                "what_creator_withholds": concept.get("what_creator_withholds") or "",
                "tools_mentioned": concept.get("tools_mentioned") or [],
                "key_concepts": concept.get("key_concepts") or [],
                "claims": concept.get("claims") or [],
                "evidence_quality": concept.get("evidence_quality") or "low",
                "transcript": cached.get("transcript") or "",
            },
            "ai_guide": {
                "is_ai_supplementary": True,
                "attribution_note": "Supplementary AI guide generated from extracted Reel context; not verbatim creator instructions.",
                "content_type": content_classifier.normalize_content_type(cached.get("content_type")),
                "summary": parsed["summary"],
                "required_tools": parsed["required_tools"],
                "steps": parsed["steps"],
                "common_mistakes": parsed["common_mistakes"],
                "code_snippets": parsed["code_snippets"],
                "roadmap_markdown": roadmap,
                "blocks": blocks,
            },
            "resource_discovery": resource_discovery,
            "from_cache": True,
        }

    meta: dict | None = None
    try:
        meta = await ig_meta.fetch_ig_meta(url)
    except Exception as exc:
        logger.warning(f"Intelligence oEmbed preflight failed: {exc}")

    temp_dir = tempfile.mkdtemp(prefix="getreel-ai-")
    try:
        dl = await asyncio.to_thread(downloader.download_reel, url, temp_dir, True)
        info = ig_meta.enrich_info_with_meta(dl.get("info") or {}, meta)
        video_path = dl["video_path"]
        audio_path = dl["audio_path"]
        caption = info.get("description") or ""
        comments = info.get("comments") or []

        transcript, frames = await asyncio.gather(
            asyncio.to_thread(transcriber.transcribe_audio, audio_path, caption),
            asyncio.to_thread(frame_extractor.extract_frames, video_path, temp_dir),
        )
        concept = await asyncio.to_thread(analyzer.analyze_concept, transcript, frames, caption)
        classification = content_classifier.classify(concept, transcript, caption=caption)

        promised_link, result = await asyncio.gather(
            link_finder.find_promised_link(
                info,
                transcript,
                concept,
                comments=comments,
                caption=caption,
                deep=classification.content_type != content_classifier.PURE_ENTERTAINMENT,
            )
            if include_resource_discovery
            else asyncio.sleep(0, result=None),
            asyncio.to_thread(content_strategies.generate_composite, classification, concept, transcript),
        )

        blocks = result.get("blocks") or []
        roadmap = result.get("roadmap_markdown") or ""
        if classification.content_type == "teaser_tutorial" and not roadmap:
            roadmap = await asyncio.to_thread(roadmap_generator.generate_roadmap, concept)
            blocks = [{"type": "markdown_document", "title": "Roadmap", "body": roadmap}]

        roadmap = roadmap_generator.apply_gate_honesty_filter(roadmap, caption)
        if len(blocks) == 1 and blocks[0].get("type") == "markdown_document":
            blocks[0]["body"] = roadmap

        cache.save_result(
            url,
            transcript,
            concept,
            roadmap,
            promised_link,
            content_type=classification.content_type,
            blocks=blocks,
        )

        parsed = _parse_guide_sections(roadmap)
        resource_discovery = None
        if include_resource_discovery:
            candidates = []
            if isinstance(promised_link, dict) and promised_link.get("url"):
                cand = await _build_candidate(promised_link)
                if cand:
                    candidates.append(cand)
            promise_desc = _extract_promise_description(caption, concept)
            status, failure_reason = _outcome_from_candidates(candidates, promise_desc)
            resource_discovery = {
                "status": status,
                "reel_metadata": {
                    "id": info.get("id") or url.rstrip("/").split("/")[-1],
                    "title": info.get("title") or "Instagram Reel",
                    "uploader": info.get("uploader") or info.get("channel"),
                    "thumbnail": info.get("thumbnail") or (meta or {}).get("thumbnail_url"),
                    "duration": info.get("duration"),
                    "caption": caption or None,
                },
                "identified_topic": concept.get("topic"),
                "promised_resource_description": promise_desc,
                "candidates": candidates,
                "failure_reason": failure_reason,
                "from_cache": False,
            }

        return {
            "reel_metadata": {
                "id": info.get("id") or url.rstrip("/").split("/")[-1],
                "title": info.get("title") or (meta or {}).get("title") or "Instagram Reel",
                "uploader": info.get("uploader") or info.get("channel") or (meta or {}).get("author_name"),
                "thumbnail": info.get("thumbnail") or (meta or {}).get("thumbnail_url"),
                "duration": info.get("duration"),
            },
            "extracted_from_reel": {
                "topic": concept.get("topic") or "",
                "what_creator_shows": concept.get("what_creator_shows") or "",
                "what_creator_withholds": concept.get("what_creator_withholds") or "",
                "tools_mentioned": concept.get("tools_mentioned") or [],
                "key_concepts": concept.get("key_concepts") or [],
                "claims": concept.get("claims") or [],
                "evidence_quality": concept.get("evidence_quality") or "low",
                "transcript": transcript,
            },
            "ai_guide": {
                "is_ai_supplementary": True,
                "attribution_note": "Supplementary AI guide generated from extracted Reel context; not verbatim creator instructions.",
                "content_type": classification.content_type,
                "summary": parsed["summary"],
                "required_tools": parsed["required_tools"],
                "steps": parsed["steps"],
                "common_mistakes": parsed["common_mistakes"],
                "code_snippets": parsed["code_snippets"],
                "roadmap_markdown": roadmap,
                "blocks": blocks,
            },
            "resource_discovery": resource_discovery,
            "from_cache": False,
        }
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
