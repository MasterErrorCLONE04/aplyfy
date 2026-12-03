import re
import unicodedata
import urllib.parse
import uuid


def slugify(text: str, max_len: int = 80) -> str:
    normalized = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", normalized.lower()).strip("-")
    if not slug:
        slug = f"item-{uuid.uuid4().hex[:6]}"
    return slug[:max_len].strip("-")


def build_whatsapp_url(phone: str, message: str) -> str:
    clean_phone = re.sub(r"[^\d]", "", phone or "")
    encoded_msg = urllib.parse.quote(message)
    if clean_phone:
        return f"https://wa.me/{clean_phone}?text={encoded_msg}"
    return f"https://wa.me/?text={encoded_msg}"
