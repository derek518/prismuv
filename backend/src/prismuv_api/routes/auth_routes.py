from __future__ import annotations

import base64
import hashlib
import re
import secrets
import time
from typing import Any
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Query, Request, Response, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

from prismuv_api.auth import (
    generate_session_token,
    hash_password,
    sign_ephemeral_payload,
    verify_ephemeral_payload,
    verify_password,
)
from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.mailer import render_password_reset_email, send_email
from prismuv_api.plans import encrypt_secret
from prismuv_api.search_providers import (
    GscApiError,
    fetch_gsc_search_analytics,
    fetch_gsc_site_totals,
    list_gsc_properties,
    match_gsc_property,
)

SESSION_COOKIE = "prismuv_session"
PKCE_COOKIE = "prismuv_oauth_pkce"


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    email: str
    password: str
    name: str = ""


class PasswordResetRequest(BaseModel):
    email: str


class PasswordResetConfirmRequest(BaseModel):
    token: str
    new_password: str


def _public_user_dict(user: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": user["id"],
        "email": user["email"],
        "name": user["name"],
        "avatar_url": user.get("avatar_url"),
        "plan": user["plan"],
        "role": user["role"],
        "weekly_digest_enabled": bool(user.get("weekly_digest_enabled", True)),
    }


def _record_signup_best_effort(repo: PrismRepository, user: dict[str, Any], provider: str) -> None:
    fn = getattr(repo, "record_account_lifecycle_event", None)
    if not callable(fn):
        return
    try:
        fn(
            user_id=user["id"],
            event_name="signup_completed",
            is_internal=(user.get("role") == "admin"),
            meta={"provider": provider},
            dedupe_per_user=True,
        )
    except Exception:
        pass


def build_auth_dependencies(repo: PrismRepository, settings: Settings):
    def resolve_optional_user(
        prismuv_session: str | None = Cookie(default=None),
        authorization: str | None = Header(default=None),
    ) -> dict[str, Any] | None:
        if authorization:
            parts = authorization.split(" ", 1)
            if len(parts) == 2 and parts[0].lower() == "bearer":
                raw_tok = parts[1].strip()
                user = repo.get_user_by_api_token(raw_tok)
                if user:
                    return user
        if prismuv_session:
            user = repo.get_user_by_session_token(prismuv_session)
            if user:
                return user
        return None

    def require_user(user: dict[str, Any] | None = Depends(resolve_optional_user)) -> dict[str, Any]:
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required",
            )
        return user

    def require_site_access(site_id: str, user: dict[str, Any], write: bool = False) -> dict[str, Any]:
        site = repo.get_site(site_id)
        if not site or site["status"] != "active":
            raise HTTPException(status_code=404, detail="Site not found")
        if site["owner_user_id"] != user["id"] and user.get("role") != "admin":
            raise HTTPException(status_code=403, detail="Forbidden")
        scoped_site = user.get("scoped_site_id")
        if scoped_site and scoped_site != site_id:
            raise HTTPException(status_code=403, detail="API token is scoped to another site")
        if write and user.get("token_scope") == "read":
            raise HTTPException(status_code=403, detail="Read-only API token cannot modify site settings")
        return site

    return resolve_optional_user, require_user, require_site_access


def _sanitize_next_path(raw_next: str | None) -> str:
    candidate = str(raw_next or "").strip()
    if not candidate or not candidate.startswith("/app"):
        return "/app"
    if candidate.startswith("//") or "\\" in candidate or any(ord(ch) < 32 for ch in candidate):
        return "/app"
    return candidate[:300]


def create_auth_router(repo: PrismRepository, settings: Settings, resolve_optional_user, require_user) -> APIRouter:
    router = APIRouter(prefix="/auth", tags=["auth"])

    def _set_session_cookie(response: Response, raw_token: str) -> None:
        response.set_cookie(
            key=SESSION_COOKIE,
            value=raw_token,
            httponly=True,
            secure=settings.cookie_secure,
            samesite="lax",
            path="/",
            max_age=30 * 86400,
        )

    @router.get("/providers")
    def get_providers() -> dict[str, Any]:
        return {
            "google_oauth": settings.google_oauth_enabled,
            "admin_login": bool(settings.admin_password.strip()),
            "email_signup": True,
            "email_reset_enabled": settings.email_enabled,
            "email_provider": settings.email_provider,
            "google_redirect_uri": settings.effective_google_redirect_uri,
        }

    @router.get("/google/start")
    def google_start(
        format: str | None = Query(default=None),
        next: str | None = Query(default=None),
    ):
        if not settings.google_oauth_enabled:
            if format == "json":
                raise HTTPException(
                    status_code=501,
                    detail="Google OAuth is not configured yet (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)",
                )
            return RedirectResponse(url="/login?error=google_not_configured", status_code=302)

        state = secrets.token_urlsafe(24)
        code_verifier = secrets.token_urlsafe(48)
        digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
        code_challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
        safe_next = _sanitize_next_path(next)

        signed = sign_ephemeral_payload(
            {"state": state, "cv": code_verifier, "next": safe_next, "exp": int(time.time()) + 600},
            settings.session_secret,
        )
        params = urlencode(
            {
                "client_id": settings.google_client_id.strip(),
                "redirect_uri": settings.effective_google_redirect_uri,
                "response_type": "code",
                "scope": "openid email profile",
                "state": state,
                "code_challenge": code_challenge,
                "code_challenge_method": "S256",
                "access_type": "online",
                "prompt": "select_account",
            }
        )
        resp = RedirectResponse(url=f"https://accounts.google.com/o/oauth2/v2/auth?{params}", status_code=302)
        resp.set_cookie(
            key=PKCE_COOKIE,
            value=signed,
            httponly=True,
            secure=settings.cookie_secure,
            samesite="lax",
            path="/auth/google",
            max_age=600,
        )
        return resp

    @router.get("/google/callback")
    async def google_callback(
        code: str | None = Query(default=None),
        state: str | None = Query(default=None),
        error: str | None = Query(default=None),
        prismuv_oauth_pkce: str | None = Cookie(default=None),
    ):
        ephem = verify_ephemeral_payload(prismuv_oauth_pkce or "", settings.session_secret)
        is_gsc = bool(ephem and ephem.get("purpose") == "gsc_connect" and ephem.get("site_id"))
        gsc_site_id = str(ephem.get("site_id") or "") if ephem else ""

        if error or not code or not state:
            if is_gsc:
                return RedirectResponse(url=f"/app/sites/{gsc_site_id}?tab=geo&gsc_error=denied", status_code=302)
            return RedirectResponse(url="/login?error=google_denied", status_code=302)

        if not ephem or ephem.get("state") != state or int(ephem.get("exp", 0)) < int(time.time()):
            return RedirectResponse(url="/login?error=oauth_state_invalid", status_code=302)

        async with httpx.AsyncClient(timeout=12.0) as client:
            tok_resp = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "client_id": settings.google_client_id.strip(),
                    "client_secret": settings.google_client_secret.strip(),
                    "code": code,
                    "code_verifier": ephem["cv"],
                    "grant_type": "authorization_code",
                    "redirect_uri": settings.effective_google_redirect_uri,
                },
            )
            if tok_resp.status_code != 200:
                fail_url = f"/app/sites/{gsc_site_id}?tab=geo&gsc_error=token_exchange_failed" if is_gsc else "/login?error=token_exchange_failed"
                return RedirectResponse(url=fail_url, status_code=302)
            tok_json = tok_resp.json()
            access_token = tok_json.get("access_token")
            refresh_token = str(tok_json.get("refresh_token") or "").strip()
            if not access_token:
                fail_url = f"/app/sites/{gsc_site_id}?tab=geo&gsc_error=token_missing" if is_gsc else "/login?error=token_missing"
                return RedirectResponse(url=fail_url, status_code=302)

            ui_resp = await client.get(
                "https://openidconnect.googleapis.com/v1/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if ui_resp.status_code != 200:
                if not is_gsc:
                    return RedirectResponse(url="/login?error=userinfo_failed", status_code=302)
                profile = {}
            else:
                profile = ui_resp.json()

        email = str(profile.get("email") or "").strip().lower()

        if is_gsc:
            site = repo.get_site(gsc_site_id)
            if not site:
                return RedirectResponse(url="/app", status_code=302)
            gsc_user_id = str(ephem.get("user_id") or "")
            existing = repo.get_gsc_connection(gsc_site_id)
            if not refresh_token and not (existing and existing.get("refresh_token_enc")):
                return RedirectResponse(url=f"/app/sites/{gsc_site_id}?tab=geo&gsc_error=no_refresh_token", status_code=302)
            enc_tok = encrypt_secret(refresh_token, settings.session_secret) if refresh_token else None
            try:
                props = list_gsc_properties(str(access_token))
            except GscApiError as gsc_err:
                repo.upsert_gsc_connection(
                    gsc_site_id,
                    user_id=gsc_user_id,
                    google_email=email,
                    property_url="",
                    available_properties=[],
                    refresh_token_enc=enc_tok,
                    last_error=gsc_err.message,
                )
                resp = RedirectResponse(url=f"/app/sites/{gsc_site_id}?tab=geo&gsc_error={gsc_err.code}", status_code=302)
                resp.delete_cookie(PKCE_COOKIE, path="/auth/google")
                return resp

            chosen = match_gsc_property(props, site.get("domains") or [])
            if not chosen:
                repo.upsert_gsc_connection(
                    gsc_site_id,
                    user_id=gsc_user_id,
                    google_email=email,
                    property_url="",
                    available_properties=props,
                    refresh_token_enc=enc_tok,
                    last_error=(
                        "No verified Search Console property matches this site's domain yet. "
                        "Verify your domain in Google Search Console or select a property manually."
                    ),
                )
                resp = RedirectResponse(url=f"/app/sites/{gsc_site_id}?tab=geo&gsc=no_match", status_code=302)
                resp.delete_cookie(PKCE_COOKIE, path="/auth/google")
                return resp

            repo.upsert_gsc_connection(
                gsc_site_id,
                user_id=gsc_user_id,
                google_email=email,
                property_url=chosen,
                available_properties=props,
                refresh_token_enc=enc_tok,
                last_error="",
            )
            try:
                rows = fetch_gsc_search_analytics(str(access_token), chosen, days=28)
                site_totals = fetch_gsc_site_totals(str(access_token), chosen, days=28)
                repo.replace_gsc_query_metrics(gsc_site_id, rows, window_days=28, site_totals=site_totals)
            except Exception as exc:
                repo.update_gsc_sync_status(gsc_site_id, last_error=str(exc))

            resp = RedirectResponse(url=f"/app/sites/{gsc_site_id}?tab=geo&gsc=connected", status_code=302)
            resp.delete_cookie(PKCE_COOKIE, path="/auth/google")
            return resp

        sub = str(profile.get("sub") or "").strip()
        if not email or not sub:
            return RedirectResponse(url="/login?error=email_missing", status_code=302)
        if profile.get("email_verified") is not True:
            resp = RedirectResponse(url="/login?error=email_unverified", status_code=302)
            resp.delete_cookie(PKCE_COOKIE, path="/auth/google")
            return resp

        existing_user = repo.get_user_by_email(email)
        had_password_without_google = False
        if existing_user:
            existing_sub = str(existing_user.get("google_sub") or "").strip()
            if existing_sub and existing_sub != sub:
                resp = RedirectResponse(url="/login?error=google_sub_mismatch", status_code=302)
                resp.delete_cookie(PKCE_COOKIE, path="/auth/google")
                return resp
            had_password_without_google = bool(existing_user.get("password_hash") and not existing_sub)

        user = repo.upsert_google_user(
            email=email,
            name=str(profile.get("name") or email.split("@")[0]),
            avatar_url=profile.get("picture"),
            google_sub=sub,
            is_admin=(email == settings.admin_email.strip().lower()),
        )
        if had_password_without_google:
            revoke_all = getattr(repo, "revoke_all_user_sessions", None)
            if callable(revoke_all):
                revoke_all(user["id"])

        raw_session, _ = generate_session_token()
        repo.create_user_session(user["id"], raw_session)
        if not existing_user:
            _record_signup_best_effort(repo, user, "google")

        target_next = _sanitize_next_path(ephem.get("next"))
        resp = RedirectResponse(url=target_next, status_code=302)
        resp.delete_cookie(PKCE_COOKIE, path="/auth/google")
        _set_session_cookie(resp, raw_session)
        return resp

    @router.post("/register", status_code=201)
    def register_user(body: RegisterRequest, response: Response) -> dict[str, Any]:
        clean_email = body.email.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", clean_email):
            raise HTTPException(status_code=400, detail="Please enter a valid email address")
        if len(body.password) < 8:
            raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
        if len(body.password) > 128:
            raise HTTPException(status_code=400, detail="Password must be 128 characters or fewer")
        clean_name = body.name.strip()[:80]
        user = repo.register_email_user(email=clean_email, name=clean_name, password=body.password)
        if not user:
            raise HTTPException(status_code=409, detail="An account with this email already exists")

        raw_session, _ = generate_session_token()
        repo.create_user_session(user["id"], raw_session)
        _record_signup_best_effort(repo, user, "email")
        _set_session_cookie(response, raw_session)
        return {"user": _public_user_dict(user)}

    @router.post("/login")
    def admin_login(body: LoginRequest, response: Response) -> dict[str, Any]:
        clean_email = body.email.strip().lower()
        user = repo.get_user_by_email(clean_email)
        if not user or not verify_password(body.password, user.get("password_hash")):
            raise HTTPException(status_code=401, detail="Invalid email or password")

        raw_session, _ = generate_session_token()
        repo.create_user_session(user["id"], raw_session)
        _set_session_cookie(response, raw_session)
        return {"user": _public_user_dict(user)}

    @router.post("/password-reset/request")
    def request_password_reset(body: PasswordResetRequest) -> dict[str, Any]:
        clean_email = body.email.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", clean_email):
            raise HTTPException(status_code=400, detail="Please enter a valid email address")

        user = repo.get_user_by_email(clean_email)
        if user and settings.email_enabled:
            raw_token = secrets.token_urlsafe(32)
            repo.create_password_reset_token(user["id"], raw_token, ttl_minutes=30)
            reset_url = f"{settings.public_base_url.rstrip('/')}/reset-password?token={raw_token}"
            subject, html_body, text_body = render_password_reset_email(
                reset_url=reset_url,
                user_name=str(user.get("name") or ""),
                expires_minutes=30,
            )
            send_email(
                settings,
                to_email=user["email"],
                subject=subject,
                html_body=html_body,
                text_body=text_body,
            )

        return {
            "ok": True,
            "email_enabled": settings.email_enabled,
            "email_provider": settings.email_provider,
            "message": (
                "If an account exists for that email, we have sent a password reset link (valid for 30 minutes)."
                if settings.email_enabled
                else "Transactional email is not configured on this instance yet. Use Google Sign-In or ask the workspace admin to configure RESEND_API_KEY."
            ),
        }

    @router.post("/password-reset/confirm")
    def confirm_password_reset(body: PasswordResetConfirmRequest, response: Response) -> dict[str, Any]:
        raw_token = body.token.strip()
        if len(raw_token) < 16:
            raise HTTPException(status_code=400, detail="Invalid password reset token")
        if len(body.new_password) < 8:
            raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
        if len(body.new_password) > 128:
            raise HTTPException(status_code=400, detail="Password must be 128 characters or fewer")

        new_hash = hash_password(body.new_password)
        user = repo.consume_password_reset_token(raw_token, new_hash)
        if not user:
            raise HTTPException(status_code=400, detail="This reset link is invalid or has expired")

        raw_session, _ = generate_session_token()
        repo.create_user_session(user["id"], raw_session)
        _set_session_cookie(response, raw_session)
        return {"ok": True, "user": _public_user_dict(user)}

    @router.post("/logout")
    def logout(response: Response, prismuv_session: str | None = Cookie(default=None)) -> dict[str, Any]:
        if prismuv_session:
            repo.revoke_session_token(prismuv_session)
        response.delete_cookie(SESSION_COOKIE, path="/")
        return {"ok": True}

    @router.get("/session")
    def session_status(user: dict[str, Any] | None = Depends(resolve_optional_user)) -> dict[str, Any]:
        if not user:
            return {"authenticated": False, "user": None}
        return {"authenticated": True, "user": _public_user_dict(user)}

    @router.get("/me")
    def me(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        return {"user": _public_user_dict(user)}

    return router
