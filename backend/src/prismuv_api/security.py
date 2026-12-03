from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import HTTPException

_FORBIDDEN_HOST_SUFFIXES = (".localhost", ".local", ".internal", ".home", ".arpa")
_FORBIDDEN_EXACT_HOSTS = {"localhost", "metadata.google.internal", "metadata"}


def _is_forbidden_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return (
        not ip.is_global
        or ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_public_http_url(raw: str, *, resolve_dns: bool = True) -> str:
    candidate = raw.strip()
    if not candidate.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="URL must start with http:// or https://")

    parsed = urlparse(candidate)
    if not parsed.netloc or not parsed.hostname:
        raise HTTPException(status_code=400, detail="Invalid target URL")
    if parsed.username or parsed.password:
        raise HTTPException(status_code=400, detail="URLs with embedded credentials are not allowed")

    host = parsed.hostname.rstrip(".").lower()
    if host in _FORBIDDEN_EXACT_HOSTS or any(host.endswith(sfx) for sfx in _FORBIDDEN_HOST_SUFFIXES):
        raise HTTPException(status_code=400, detail="Private or local hostnames are not allowed")

    try:
        literal_ip = ipaddress.ip_address(host)
    except ValueError:
        literal_ip = None

    if literal_ip is not None:
        if _is_forbidden_ip(literal_ip):
            raise HTTPException(status_code=400, detail="Private, loopback, or metadata IP addresses are not allowed")
        return candidate

    if resolve_dns:
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
        try:
            infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
        except OSError as exc:
            raise HTTPException(status_code=400, detail=f"Could not resolve target hostname: {host}") from exc

        for info in infos:
            addr = info[4][0].split("%", 1)[0]
            try:
                resolved_ip = ipaddress.ip_address(addr)
            except ValueError:
                continue
            if _is_forbidden_ip(resolved_ip):
                raise HTTPException(status_code=400, detail="Target resolves to a private or non-global IP address")

    return candidate


def safe_http_request(
    method: str,
    url: str,
    *,
    headers: dict[str, str] | None = None,
    content: bytes | None = None,
    timeout: float = 6.0,
    max_redirects: int = 3,
) -> httpx.Response:
    current_url = validate_public_http_url(url, resolve_dns=True)
    current_method = method.upper()
    current_content = content

    with httpx.Client(follow_redirects=False, timeout=timeout) as client:
        for _ in range(max_redirects + 1):
            resp = client.request(
                current_method,
                current_url,
                headers=headers,
                content=current_content,
            )
            if not resp.is_redirect:
                return resp

            location = resp.headers.get("location")
            if not location:
                return resp

            next_url = urljoin(current_url, location)
            current_url = validate_public_http_url(next_url, resolve_dns=True)
            if resp.status_code in (301, 302, 303) and current_method != "GET":
                current_method = "GET"
                current_content = None

    raise HTTPException(status_code=400, detail="Too many redirects from target URL")
