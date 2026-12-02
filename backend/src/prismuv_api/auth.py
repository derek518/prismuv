from __future__ import annotations

import hashlib
import hmac
import json
import secrets
from typing import Any

_SCRYPT_N = 16384
_SCRYPT_R = 8
_SCRYPT_P = 1


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
    )
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    if not password or not stored_hash:
        return False
    try:
        algo, n_s, r_s, p_s, salt_hex, hash_hex = stored_hash.split("$", 5)
        if algo != "scrypt":
            return False
        dk = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=int(n_s),
            r=int(r_s),
            p=int(p_s),
        )
        return hmac.compare_digest(dk.hex(), hash_hex)
    except Exception:
        return False


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def generate_session_token() -> tuple[str, str]:
    raw = secrets.token_urlsafe(32)
    return raw, sha256_hex(raw)


def generate_api_token() -> tuple[str, str, str]:
    raw = "prism_live_" + secrets.token_urlsafe(28)
    return raw, raw[:16], sha256_hex(raw)


def sign_ephemeral_payload(payload: dict[str, Any], secret: str) -> str:
    body = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    sig = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    import base64

    b64 = base64.urlsafe_b64encode(body).decode("ascii").rstrip("=")
    return f"{b64}.{sig}"


def verify_ephemeral_payload(token: str, secret: str) -> dict[str, Any] | None:
    if not token or "." not in token:
        return None
    try:
        import base64

        b64, sig = token.split(".", 1)
        pad = "=" * ((4 - len(b64) % 4) % 4)
        body = base64.urlsafe_b64decode(b64 + pad)
        expected = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        data = json.loads(body.decode("utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:
        return None
