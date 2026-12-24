import io
import logging
import re
import secrets
import shutil
from functools import lru_cache
from pathlib import Path
from typing import BinaryIO

import boto3
from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps

from app.config import get_settings

logger = logging.getLogger(__name__)

_IMAGES_DIR = Path(__file__).parent / "uploads" / "images"
_VALID_EXTENSIONS = frozenset({"jpg", "jpeg", "png", "webp"})
_FORMATS = ("JPEG", "PNG", "WEBP")  # what the file must really be, whatever its name says
# Refuse larger pictures before decoding: a few KB can unpack to gigabytes.
_MAX_PIXELS = 100_000_000

# Resize limits
_FULL_MAX = 1200
# Thumbnails match the listing card (4:3, object-cover) at 2x for sharp retina display.
_THUMB_SIZE = (800, 600)
_AVATAR_MAX = 256
_JPEG_QUALITY_FULL = 85
_JPEG_QUALITY_THUMB = 80

# Full-size keys are unique per upload and never rewritten, so browsers may keep
# them forever. Thumbnails can be regenerated in place, so they get a week.
_CACHE_FULL = "public, max-age=31536000, immutable"
_CACHE_THUMB = "public, max-age=604800"


def _safe_stem(filename: str) -> str:
    stem = filename.rsplit(".", 1)[0] if "." in filename else filename
    return re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-") or "image"


def _extension(filename: str) -> str:
    return filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"


@lru_cache(maxsize=1)
def _get_s3_client():
    settings = get_settings()
    return boto3.client(
        "s3",
        region_name=settings.objectstore_region,
        endpoint_url=settings.objectstore_endpoint,
        aws_access_key_id=settings.objectstore_access_key,
        aws_secret_access_key=settings.objectstore_secret_key,
    )


def _open_image(file: BinaryIO) -> Image.Image:
    """Upright RGB image, transparency on white. HTTP 400 when it isn't a usable photo."""
    try:
        img = Image.open(file, formats=_FORMATS)
        if img.width * img.height > _MAX_PIXELS:
            raise HTTPException(status_code=400, detail="This photo is too large")
        img = ImageOps.exif_transpose(img)
        if img.mode.startswith("I"):  # 16-bit greyscale: scale down, convert() would clip to white
            img = img.convert("I").point(lambda v: v / 256).convert("L")
        if img.has_transparency_data:
            rgba = img.convert("RGBA")
            img = Image.new("RGB", rgba.size, "white")
            img.paste(rgba, mask=rgba.getchannel("A"))
        return img.convert("RGB")
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(status_code=400, detail="This file can't be read as a photo") from None


def _resize_image(img: Image.Image, max_size: int, quality: int) -> io.BytesIO:
    """Resize image so longest side <= max_size. Returns JPEG bytes."""
    img = img.copy()
    if max(img.size) > max_size:
        img.thumbnail((max_size, max_size), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality, optimize=True)
    buf.seek(0)
    return buf


def _thumbnail(img: Image.Image) -> io.BytesIO:
    """Centre-crop to the card's 4:3 shape at 800x600. A plain longest-side resize
    left tall phone photos ~185px wide, which the card then blew up and blurred."""
    buf = io.BytesIO()
    ImageOps.fit(img, _THUMB_SIZE, Image.LANCZOS).save(buf, format="JPEG", quality=_JPEG_QUALITY_THUMB, optimize=True)
    buf.seek(0)
    return buf


def make_thumbnail(file: BinaryIO) -> io.BytesIO:
    return _thumbnail(_open_image(file))


def _thumb_key(object_key: str) -> str:
    """Derive thumbnail key from full-size key: 'foo/bar.jpg' -> 'foo/bar_thumb.jpg'"""
    stem, _, ext = object_key.rpartition(".")
    return f"{stem}_thumb.jpg" if stem else f"{object_key}_thumb.jpg"


def resolve_image_url(key: str | None, settings) -> str | None:
    """Convert a stored relative key to a full URL for API responses."""
    if not key:
        return None
    if key.startswith("http://") or key.startswith("https://") or key.startswith("/"):
        return key
    if settings.objectstore_enabled:
        return f"{settings.resolved_objectstore_public_url}/{key}"
    return f"/images/{key}"


def resolve_listing_images(d: dict, settings) -> None:
    """Resolve image URLs and set the thumbnails on a listing dict in-place."""
    raw = d.get("images") or []
    d["images"] = [resolve_image_url(img, settings) for img in raw]
    d["thumbnails"] = [resolve_image_url(_thumb_key(img), settings) for img in raw]
    d["thumbnail"] = d["thumbnails"][0] if raw else None


def _key_from_url(url: str, settings) -> str:
    """Strip the public URL base to get the relative object key."""
    if not url.startswith("http"):
        # Without an object store, resolve_image_url serves keys under /images/.
        return url.removeprefix("/images/").lstrip("/")
    base = settings.resolved_objectstore_public_url
    if url.startswith(base):
        return url[len(base):].lstrip("/")
    return url


def _upload_to_objectstore(file: BinaryIO, object_key: str, content_type: str, settings,
                           cache_control: str = _CACHE_FULL) -> None:
    s3 = _get_s3_client()
    s3.upload_fileobj(
        file, settings.objectstore_bucket, object_key,
        ExtraArgs={"ContentType": content_type, "ACL": "public-read", "CacheControl": cache_control},
    )


def _delete_from_objectstore(object_key: str, settings) -> None:
    s3 = _get_s3_client()
    s3.delete_object(Bucket=settings.objectstore_bucket, Key=object_key)


def _store_jpeg(data: BinaryIO, key: str, settings, cache_control: str) -> None:
    if settings.objectstore_enabled:
        _upload_to_objectstore(data, key, "image/jpeg", settings, cache_control=cache_control)
        return
    dest = _IMAGES_DIR / key
    dest.parent.mkdir(parents=True, exist_ok=True)
    with open(dest, "wb") as f:
        shutil.copyfileobj(data, f)


def _save_photo(file: UploadFile, folder: str, settings, max_size: int, with_thumb: bool) -> str:
    """Store a photo as JPEG (and optionally its thumbnail) and return the full-size key."""
    name = file.filename or "image"
    if _extension(name) not in _VALID_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Unsupported file type -- use jpg, png or webp")
    img = _open_image(file.file)
    # Random suffix: two photos with the same filename must not overwrite each other.
    key = f"{folder}/{_safe_stem(name)}-{secrets.token_hex(8)}.jpg"
    _store_jpeg(_resize_image(img, max_size, _JPEG_QUALITY_FULL), key, settings, _CACHE_FULL)
    if with_thumb:
        _store_jpeg(_thumbnail(img), _thumb_key(key), settings, _CACHE_THUMB)
    return key


def save_listing_image(file: UploadFile, resource_id: int | str, settings) -> str:
    """Upload a listing image (full + thumbnail) and return the full-size key."""
    return _save_photo(file, f"listings/{resource_id}", settings, _FULL_MAX, with_thumb=True)


def save_upload_image(file: UploadFile, user_public_id: str, settings) -> str:
    """Store a photo uploaded before it belongs to a listing (full + thumbnail)."""
    return _save_photo(file, f"uploads/{user_public_id}", settings, _FULL_MAX, with_thumb=True)


def save_avatar_image(file: UploadFile, user_public_id: str, settings) -> str:
    """Upload a user avatar (single size) and return the key."""
    return _save_photo(file, f"avatars/{user_public_id}", settings, _AVATAR_MAX, with_thumb=False)


def delete_listing_image(key_or_url: str, settings) -> None:
    """Delete an image (and its thumbnail) by its relative key or legacy full URL."""
    if not key_or_url:
        return
    key = _key_from_url(key_or_url, settings)
    tk = _thumb_key(key)
    if settings.objectstore_enabled:
        for k in (key, tk):
            try:
                _delete_from_objectstore(k, settings)
            except Exception:
                logger.warning("Could not delete %s from the object store", k, exc_info=True)
    else:
        for k in (key, tk):
            local_path = (_IMAGES_DIR / k).resolve()
            if local_path.is_relative_to(_IMAGES_DIR.resolve()):
                local_path.unlink(missing_ok=True)
