import json
import os
import shutil
import sys
import traceback
import base64
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests
import toml
from loguru import logger


ROOT_DIR = Path(__file__).resolve().parents[1]
CONFIG_EXAMPLE = ROOT_DIR / "config.example.toml"
CONFIG_FILE = ROOT_DIR / "config.toml"


def _load_payload() -> dict[str, Any]:
    payload_path = os.getenv("RENDER_PAYLOAD_FILE", "").strip()
    payload_base64 = os.getenv("RENDER_PAYLOAD_BASE64", "").strip()
    payload_json = os.getenv("RENDER_PAYLOAD_JSON", "").strip()

    if payload_path:
        with open(payload_path, "r", encoding="utf-8") as file:
            return json.load(file)

    if payload_base64:
        decoded = base64.b64decode(payload_base64).decode("utf-8")
        return json.loads(decoded)

    if payload_json:
        return json.loads(payload_json)

    raise ValueError("Set RENDER_PAYLOAD_BASE64, RENDER_PAYLOAD_JSON, or RENDER_PAYLOAD_FILE before starting the render worker.")


def _write_runtime_config(payload: dict[str, Any]) -> None:
    if not CONFIG_EXAMPLE.exists():
        raise FileNotFoundError(f"Missing config template: {CONFIG_EXAMPLE}")

    shutil.copyfile(CONFIG_EXAMPLE, CONFIG_FILE)
    cfg = toml.load(CONFIG_FILE)
    app_cfg = cfg.setdefault("app", {})

    pexels_key = (
        payload.get("pexels_api_key")
        or os.getenv("PEXELS_API_KEY")
        or os.getenv("SHORTS_FACTORY_PEXELS_API_KEY")
        or ""
    ).strip()
    if not pexels_key:
        raise ValueError("Missing PEXELS_API_KEY for video material downloads.")

    app_cfg["pexels_api_keys"] = [pexels_key]
    app_cfg["video_source"] = payload.get("video_source", app_cfg.get("video_source", "pexels"))
    app_cfg["llm_provider"] = payload.get("llm_provider", os.getenv("LLM_PROVIDER", "pollinations"))
    app_cfg["subtitle_provider"] = payload.get("subtitle_provider", os.getenv("SUBTITLE_PROVIDER", "edge"))
    app_cfg["material_directory"] = os.getenv("MATERIAL_DIRECTORY", "task")
    app_cfg["enable_redis"] = False
    app_cfg["upload_post_enabled"] = False
    app_cfg["max_concurrent_tasks"] = 1

    # Optional provider keys. n8n should normally send scripts/terms, so these are fallback-only.
    optional_keys = {
        "openai_api_key": "OPENAI_API_KEY",
        "gemini_api_key": "GEMINI_API_KEY",
        "aihubmix_api_key": "AIHUBMIX_API_KEY",
        "pollinations_api_key": "POLLINATIONS_API_KEY",
    }
    for config_key, env_key in optional_keys.items():
        value = os.getenv(env_key, "").strip()
        if value:
            app_cfg[config_key] = value

    ui_cfg = cfg.setdefault("ui", {})
    channel = payload.get("youtube_channel", {}) or {}
    ui_cfg["shorts_factory_channel_name"] = channel.get("name", os.getenv("YOUTUBE_CHANNEL_NAME", "PLACEHOLDER_CHANNEL_NAME"))
    ui_cfg["shorts_factory_channel_handle"] = channel.get("handle", os.getenv("YOUTUBE_CHANNEL_HANDLE", "@PLACEHOLDER_HANDLE"))

    with open(CONFIG_FILE, "w", encoding="utf-8") as file:
        toml.dump(cfg, file)


def _build_video_params(payload: dict[str, Any]):
    from app.models.schema import VideoParams

    caption_style = payload.get("caption_style", {}) or {}
    video_metadata = payload.get("youtube_metadata", {}) or {}

    return VideoParams(
        video_subject=payload.get("video_subject") or video_metadata.get("title") or "Shorts Factory render",
        video_script=payload.get("video_script", ""),
        video_terms=payload.get("video_terms") or [],
        video_aspect=payload.get("video_aspect", "9:16"),
        video_concat_mode=payload.get("video_concat_mode", "sequential"),
        video_transition_mode=payload.get("video_transition_mode", "FadeIn"),
        video_clip_duration=int(payload.get("video_clip_duration", 5)),
        match_materials_to_script=bool(payload.get("match_materials_to_script", True)),
        video_count=int(payload.get("video_count", 1)),
        video_source=payload.get("video_source", "pexels"),
        video_language=payload.get("video_language", "en-US"),
        voice_name=payload.get("voice_name", os.getenv("DEFAULT_VOICE_NAME", "en-US-GuyNeural-Male")),
        voice_rate=float(payload.get("voice_rate", 1.08)),
        voice_volume=float(payload.get("voice_volume", 1.0)),
        bgm_type=payload.get("bgm_type", "random"),
        bgm_volume=float(payload.get("bgm_volume", 0.12)),
        subtitle_enabled=bool(payload.get("subtitle_enabled", True)),
        subtitle_position=caption_style.get("subtitle_position", caption_style.get("position", "bottom")),
        font_name=caption_style.get("font_name", "STHeitiMedium.ttc"),
        font_size=int(caption_style.get("font_size", 68)),
        text_fore_color=caption_style.get("text_fore_color", caption_style.get("text_color", "#FFFFFF")),
        text_background_color=caption_style.get("text_background_color", caption_style.get("background_color", "#000000")),
        rounded_subtitle_background=bool(caption_style.get("rounded_subtitle_background", True)),
        subtitle_style=caption_style.get("subtitle_style", "classic"),
        active_word_color=caption_style.get("active_word_color", "#FFCC00"),
        stroke_color=caption_style.get("stroke_color", "#000000"),
        stroke_width=float(caption_style.get("stroke_width", 2)),
        paragraph_number=int(payload.get("paragraph_number", 1)),
        video_script_prompt=payload.get("video_script_prompt", ""),
        custom_system_prompt=payload.get("custom_system_prompt", ""),
    )


def _upload_to_gcs(local_path: str, payload: dict[str, Any]) -> str:
    from google.cloud import storage

    bucket_name = payload.get("output_bucket") or os.getenv("OUTPUT_BUCKET") or os.getenv("GCS_BUCKET")
    if not bucket_name:
        raise ValueError("Missing OUTPUT_BUCKET/GCS_BUCKET for render artifact upload.")

    job_id = payload["job_id"]
    niche = payload.get("niche", "general")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    object_prefix = payload.get("output_prefix") or f"{niche}/{today}/{job_id}"
    object_name = f"{object_prefix}/final-1.mp4"

    client = storage.Client()
    bucket = client.bucket(bucket_name)
    blob = bucket.blob(object_name)
    blob.upload_from_filename(local_path, content_type="video/mp4")

    try:
        blob.make_public()
    except Exception as e:
        logger.warning(f"Could not set legacy ACL to public (Uniform Bucket-Level Access is likely enabled): {e}")

    return blob.public_url


def _upload_json_to_gcs(data: dict[str, Any], payload: dict[str, Any], filename: str) -> str:
    from google.cloud import storage

    bucket_name = payload.get("output_bucket") or os.getenv("OUTPUT_BUCKET") or os.getenv("GCS_BUCKET")
    if not bucket_name:
        raise ValueError("Missing OUTPUT_BUCKET/GCS_BUCKET for render artifact upload.")

    job_id = payload["job_id"]
    niche = payload.get("niche", "general")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    object_prefix = payload.get("output_prefix") or f"{niche}/{today}/{job_id}"
    object_name = f"{object_prefix}/{filename}"

    client = storage.Client()
    bucket = client.bucket(bucket_name)
    blob = bucket.blob(object_name)
    blob.upload_from_string(
        json.dumps(data, ensure_ascii=False, indent=2),
        content_type="application/json",
    )
    return f"gs://{bucket_name}/{object_name}"


def _post_callback(payload: dict[str, Any], result: dict[str, Any]) -> None:
    callback_url = payload.get("callback_url") or os.getenv("CALLBACK_URL")
    if not callback_url:
        logger.warning("No callback_url/CALLBACK_URL configured; render result will only be logged.")
        return

    headers = {"Content-Type": "application/json"}
    callback_secret = payload.get("callback_secret") or os.getenv("CALLBACK_SECRET")
    if callback_secret:
        headers["X-Shorts-Factory-Secret"] = callback_secret

    response = requests.post(callback_url, headers=headers, json=result, timeout=30)
    response.raise_for_status()


def _success_result(payload: dict[str, Any], task_result: dict[str, Any], video_url: str, artifact_urls: dict[str, str]) -> dict[str, Any]:
    youtube_metadata = payload.get("youtube_metadata", {}) or {}
    youtube_upload = {
        "ready": True,
        "status": "RENDER_COMPLETE_READY_FOR_UPLOAD",
        "video_source": video_url,
        "title": youtube_metadata.get("title", payload.get("video_subject", "Shorts Factory video")),
        "description": youtube_metadata.get("description", ""),
        "tags": youtube_metadata.get("tags", []),
        "privacy_status": "public",
        "made_for_kids": youtube_metadata.get("made_for_kids", False),
        "contains_synthetic_media": youtube_metadata.get("contains_synthetic_media", True),
        "category_id": youtube_metadata.get("category_id", "17"),
    }

    return {
        "job_id": payload["job_id"],
        "status": "completed",
        "video_url": video_url,
        "artifact_urls": artifact_urls,
        "duration_seconds": task_result.get("audio_duration"),
        "script": task_result.get("script"),
        "terms": task_result.get("terms"),
        "caption_style": payload.get("caption_style", {}),
        "youtube_channel": payload.get("youtube_channel", {}),
        "youtube_metadata": youtube_metadata,
        "youtube_upload": youtube_upload,
        "rendered_at": datetime.now(timezone.utc).isoformat(),
        "factory_status": "RENDER_READY_FOR_REVIEW",
    }


def _failure_result(payload: dict[str, Any], error: BaseException) -> dict[str, Any]:
    return {
        "job_id": payload.get("job_id", "unknown"),
        "status": "failed",
        "error": str(error),
        "traceback": traceback.format_exc(),
        "rendered_at": datetime.now(timezone.utc).isoformat(),
        "factory_status": "RENDER_FAILED",
    }


def main() -> int:
    payload: dict[str, Any] = {}
    try:
        payload = _load_payload()
        
        # Override job_id with official Google Cloud Run Execution name if running in GCP
        gcp_execution = os.getenv("CLOUD_RUN_EXECUTION", "").strip()
        if gcp_execution:
            payload["job_id"] = gcp_execution
        else:
            payload["job_id"] = payload.get("job_id") or f"render-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}"

        # If bgm_file is a URL, download it locally first
        bgm_file = payload.get("bgm_file", "").strip()
        if bgm_file.startswith(("http://", "https://")):
            try:
                logger.info(f"Downloading BGM track from URL: {bgm_file}")
                song_dir = ROOT_DIR / "resource" / "songs"
                song_dir.mkdir(parents=True, exist_ok=True)
                
                # Sanitize filename or use a generic one
                ext = ".mp3"
                if bgm_file.lower().endswith((".mp3", ".wav", ".m4a")):
                    ext = bgm_file[bgm_file.rfind("."):]
                
                downloaded_filename = f"downloaded_bgm_{payload['job_id']}{ext}"
                local_bgm_path = song_dir / downloaded_filename
                
                response = requests.get(bgm_file, timeout=60)
                response.raise_for_status()
                with open(local_bgm_path, "wb") as f:
                    f.write(response.content)
                
                logger.info(f"Successfully downloaded BGM to: {local_bgm_path}")
                payload["bgm_file"] = downloaded_filename
            except Exception as e:
                logger.error(f"Failed to download BGM from URL ({bgm_file}): {e}. Falling back to default.")
                payload["bgm_file"] = ""

        _write_runtime_config(payload)

        # Import after config generation because MoneyPrinterTurbo loads config at module import time.
        from app.services import state as sm
        from app.services import task as task_service

        params = _build_video_params(payload)
        logger.info(f"Starting Shorts Factory render job: {payload['job_id']}")
        task_result = task_service.start(task_id=payload["job_id"], params=params, stop_at="video")
        state = sm.state.get_task(payload["job_id"])

        if not task_result or not state or int(state.get("state", 0)) != 1:
            raise RuntimeError(f"Render did not complete successfully. State: {state}")

        videos = task_result.get("videos") or []
        if not videos:
            raise RuntimeError("Render completed but did not return any video paths.")

        video_url = _upload_to_gcs(videos[0], payload)
        artifact_urls = {
            "video": video_url,
            "render_payload": _upload_json_to_gcs(payload, payload, "render_payload.json"),
            "youtube_metadata": _upload_json_to_gcs(payload.get("youtube_metadata", {}) or {}, payload, "youtube_metadata.json"),
        }
        result = _success_result(payload, task_result, video_url, artifact_urls)
        artifact_urls["render_result"] = _upload_json_to_gcs(result, payload, "render_result.json")
        _post_callback(payload, result)
        logger.success(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except Exception as error:
        result = _failure_result(payload, error)
        logger.error(json.dumps(result, ensure_ascii=False, indent=2))
        try:
            _post_callback(payload, result)
        except Exception as callback_error:
            logger.error(f"Failed to send failure callback: {callback_error}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
