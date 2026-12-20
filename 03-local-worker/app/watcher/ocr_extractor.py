"""OCR sem VRAM (CPU-only via Tesseract opcional) com fallback seguro."""

from __future__ import annotations

import io

from app.watcher.schemas import OcrResult

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_IMAGE_DIMENSION = 4096


def extract_text_from_image_bytes(image_bytes: bytes, lang: str = "por+eng") -> OcrResult:
    """Extrai texto de imagem em CPU usando pytesseract+Pillow se instalados.

    Nunca utiliza GPU/VRAM, nunca lanca excecao e devolve fallback seguro se o binario
    tesseract ou as bibliotecas opcionais nao estiverem presentes.
    """
    if not image_bytes:
        return OcrResult(ok=False, engine="none", text="", reason="empty_input")
    if len(image_bytes) > MAX_IMAGE_BYTES:
        return OcrResult(ok=False, engine="none", text="", reason="image_too_large")

    try:
        from PIL import Image  # type: ignore[import-not-found]
        import pytesseract  # type: ignore[import-not-found]
    except ImportError:
        return OcrResult(ok=False, engine="none", text="", reason="ocr_dependencies_not_installed")

    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            width, height = img.size
            if width > MAX_IMAGE_DIMENSION or height > MAX_IMAGE_DIMENSION:
                return OcrResult(ok=False, engine="none", text="", reason="image_dimensions_exceeded")
            rgb = img.convert("L")
            text = pytesseract.image_to_string(rgb, lang=lang).strip()
            return OcrResult(ok=True, engine="tesseract", text=text, reason=None)
    except Exception as exc:  # noqa: BLE001
        return OcrResult(ok=False, engine="none", text="", reason=f"ocr_unavailable:{type(exc).__name__}")
