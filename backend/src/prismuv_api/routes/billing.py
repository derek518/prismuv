from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.plans import (
    PLAN_LIMITS,
    get_effective_plan_limits,
    get_plan_limits,
    verify_creem_signature,
    verify_stripe_signature,
)


class CheckoutRequest(BaseModel):
    plan: Literal["pro", "enterprise"]
    provider: Literal["auto", "creem", "stripe"] = "auto"


class AdminSetPlanRequest(BaseModel):
    plan: Literal["free", "pro", "enterprise"]


def _parse_iso_or_ts(val: Any) -> datetime | None:
    if val is None or val == "":
        return None
    if isinstance(val, (int, float)):
        ts = float(val)
        if ts > 1e12:
            ts /= 1000.0
        try:
            return datetime.fromtimestamp(ts, tz=timezone.utc)
        except Exception:
            return None
    try:
        return datetime.fromisoformat(str(val).replace("Z", "+00:00"))
    except Exception:
        return None


def _require_billing_account(user: dict[str, Any], *, write: bool = False) -> None:
    if user.get("scoped_site_id"):
        raise HTTPException(status_code=403, detail="Site-scoped API token cannot access account billing")
    if write and user.get("token_scope") == "read":
        raise HTTPException(status_code=403, detail="Read-only API token cannot modify billing")


def _extract_creem_sub_id(obj: dict[str, Any], event_type: str) -> str | None:
    sub_raw = obj.get("subscription")
    sub_id = (
        str(sub_raw.get("id") or "").strip()
        if isinstance(sub_raw, dict)
        else str(sub_raw or obj.get("subscription_id") or "").strip()
    ) or None
    if not sub_id and event_type.startswith("subscription."):
        sub_id = str(obj.get("id") or "").strip() or None
    return sub_id


def create_billing_router(repo: PrismRepository, settings: Settings, require_user) -> APIRouter:
    router = APIRouter(prefix="/v1", tags=["billing"])

    def _stripe_price_for_plan(plan: str) -> str:
        if plan == "pro":
            return settings.stripe_price_pro.strip()
        if plan == "enterprise":
            return settings.stripe_price_enterprise.strip()
        return ""

    def _plan_from_stripe_price(price_id: str | None) -> str | None:
        if not price_id:
            return None
        pid = price_id.strip()
        if pid and pid == settings.stripe_price_enterprise.strip():
            return "enterprise"
        if pid and pid == settings.stripe_price_pro.strip():
            return "pro"
        return None

    def _creem_product_for_plan(plan: str) -> str:
        if plan == "pro":
            return settings.creem_product_pro.strip()
        if plan == "enterprise":
            return settings.creem_product_enterprise.strip()
        return ""

    def _plan_from_creem_product(product_id: str | None) -> str | None:
        if not product_id:
            return None
        pid = product_id.strip()
        if pid and pid == settings.creem_product_enterprise.strip():
            return "enterprise"
        if pid and pid == settings.creem_product_pro.strip():
            return "pro"
        return None

    @router.get("/billing/status")
    def billing_status(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        _require_billing_account(user, write=False)
        db_user = repo.get_user_by_id(user["id"]) or user
        plan = (db_user.get("plan") or "free").strip().lower()
        usage = repo.get_user_usage(user["id"])
        period_end = db_user.get("plan_period_end")
        sub_status = str(db_user.get("subscription_status") or "inactive").strip().lower()
        has_active_sub = bool(
            plan in {"pro", "enterprise"}
            and sub_status in {"active", "trialing", "scheduled_cancel", "past_due", "paused"}
            and (db_user.get("creem_subscription_id") or db_user.get("stripe_subscription_id"))
        )
        active_providers = []
        if settings.creem_enabled:
            active_providers.append("creem")
        if settings.stripe_enabled:
            active_providers.append("stripe")
        has_creem_cust = bool(db_user.get("creem_customer_id"))
        has_stripe_cust = bool(db_user.get("stripe_customer_id"))
        billing_provider = str(db_user.get("billing_provider") or "").strip().lower()
        if not billing_provider:
            billing_provider = "creem" if has_creem_cust else ("stripe" if has_stripe_cust else "")
        has_portal = (billing_provider == "creem" and has_creem_cust and settings.creem_enabled) or (
            billing_provider == "stripe" and has_stripe_cust and settings.stripe_enabled
        ) or (has_creem_cust and settings.creem_enabled) or (has_stripe_cust and settings.stripe_enabled)
        badge_count_fn = getattr(repo, "count_verified_badge_sites_for_user", None)
        verified_badges = int(badge_count_fn(user["id"])) if callable(badge_count_fn) else 0

        return {
            "plan": plan,
            "role": db_user.get("role") or "user",
            "billing_provider": billing_provider,
            "subscription_status": sub_status,
            "plan_period_end": period_end.isoformat() if hasattr(period_end, "isoformat") else period_end,
            "has_active_subscription": has_active_sub,
            "has_stripe_customer": has_stripe_cust,
            "has_creem_customer": has_creem_cust,
            "has_billing_portal": has_portal,
            "stripe_enabled": settings.stripe_enabled,
            "creem_enabled": settings.creem_enabled,
            "billing_enabled": settings.billing_enabled,
            "available_plans": {
                "pro": settings.pro_checkout_ready,
                "enterprise": settings.enterprise_checkout_ready,
            },
            "active_providers": active_providers,
            "enforce_quotas": settings.enforce_plan_quotas,
            "verified_badge_sites": verified_badges,
            "limits": get_effective_plan_limits(plan, has_verified_badge=(verified_badges > 0)),
            "usage": usage,
            "plans": [PLAN_LIMITS["free"], PLAN_LIMITS["pro"], PLAN_LIMITS["enterprise"]],
        }

    @router.post("/billing/checkout")
    def create_checkout_session(
        body: CheckoutRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_billing_account(user, write=True)

        db_user = repo.get_user_by_id(user["id"]) or user
        cur_plan = str(db_user.get("plan") or "free").strip().lower()
        cur_status = str(db_user.get("subscription_status") or "inactive").strip().lower()
        if (
            cur_plan in {"pro", "enterprise"}
            and cur_status in {"active", "trialing", "scheduled_cancel", "past_due", "paused"}
            and (db_user.get("creem_subscription_id") or db_user.get("stripe_subscription_id"))
        ):
            raise HTTPException(
                status_code=409,
                detail="You already have an active subscription. Open Billing Portal to change or cancel your plan.",
            )

        chosen = body.provider
        if chosen == "auto":
            if settings.creem_enabled and _creem_product_for_plan(body.plan):
                chosen = "creem"
            elif settings.stripe_enabled and _stripe_price_for_plan(body.plan):
                chosen = "stripe"
            elif settings.creem_enabled:
                chosen = "creem"
            elif settings.stripe_enabled:
                chosen = "stripe"
            else:
                raise HTTPException(
                    status_code=503,
                    detail="Online billing is not configured yet (set CREEM_API_KEY + CREEM_WEBHOOK_SECRET + CREEM_PRODUCT_* or STRIPE_*).",
                )
        base = settings.public_base_url.rstrip("/")

        if chosen == "creem":
            api_key = settings.creem_api_key.strip()
            product_id = _creem_product_for_plan(body.plan)
            if not api_key or not product_id:
                raise HTTPException(
                    status_code=503,
                    detail="Creem checkout is not configured on this server (set CREEM_API_KEY and CREEM_PRODUCT_PRO / CREEM_PRODUCT_ENTERPRISE).",
                )
            req_payload: dict[str, Any] = {
                "product_id": product_id,
                "request_id": f"{user['id']}:{body.plan}:{int(datetime.now(timezone.utc).timestamp())}",
                "success_url": f"{base}/app/settings?billing=success&provider=creem",
                "metadata": {
                    "user_id": str(user["id"]),
                    "target_plan": body.plan,
                },
            }
            if db_user.get("email"):
                req_payload["customer"] = {"email": str(db_user["email"])}
            try:
                resp = httpx.post(
                    f"{settings.creem_api_base}/v1/checkouts",
                    headers={"x-api-key": api_key, "Content-Type": "application/json"},
                    json=req_payload,
                    timeout=12.0,
                )
                payload = resp.json()
            except Exception as exc:
                raise HTTPException(status_code=502, detail=f"Creem request failed: {exc}") from exc
            if resp.status_code >= 400:
                err_msg = payload.get("message") or payload.get("error") or f"Creem error HTTP {resp.status_code}"
                raise HTTPException(status_code=502, detail=str(err_msg))
            return {
                "provider": "creem",
                "url": payload.get("checkout_url") or payload.get("url"),
                "session_id": payload.get("id"),
            }

        secret_key = settings.stripe_secret_key.strip()
        price_id = _stripe_price_for_plan(body.plan)
        if not secret_key or not price_id:
            raise HTTPException(
                status_code=503,
                detail="Stripe checkout is not configured on this server (set STRIPE_SECRET_KEY and STRIPE_PRICE_PRO / STRIPE_PRICE_ENTERPRISE).",
            )

        form: dict[str, str] = {
            "mode": "subscription",
            "line_items[0][price]": price_id,
            "line_items[0][quantity]": "1",
            "success_url": f"{base}/app/settings?billing=success&provider=stripe",
            "cancel_url": f"{base}/app/settings?billing=cancelled",
            "client_reference_id": str(user["id"]),
            "metadata[user_id]": str(user["id"]),
            "metadata[target_plan]": body.plan,
            "subscription_data[metadata][user_id]": str(user["id"]),
            "subscription_data[metadata][target_plan]": body.plan,
        }
        if db_user.get("stripe_customer_id"):
            form["customer"] = str(db_user["stripe_customer_id"])
        else:
            form["customer_email"] = str(db_user["email"])

        try:
            resp = httpx.post(
                "https://api.stripe.com/v1/checkout/sessions",
                auth=(secret_key, ""),
                data=form,
                timeout=12.0,
            )
            payload = resp.json()
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Stripe request failed: {exc}") from exc

        if resp.status_code >= 400:
            err_msg = payload.get("error", {}).get("message") or f"Stripe error HTTP {resp.status_code}"
            raise HTTPException(status_code=502, detail=err_msg)

        return {"provider": "stripe", "url": payload.get("url"), "session_id": payload.get("id")}

    @router.post("/billing/portal")
    def create_billing_portal(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        _require_billing_account(user, write=True)
        db_user = repo.get_user_by_id(user["id"]) or user
        provider = str(db_user.get("billing_provider") or "").strip().lower()
        creem_cust = db_user.get("creem_customer_id")
        stripe_cust = db_user.get("stripe_customer_id")

        if (provider == "creem" or (creem_cust and not stripe_cust)) and creem_cust and settings.creem_enabled:
            try:
                resp = httpx.post(
                    f"{settings.creem_api_base}/v1/customers/billing",
                    headers={"x-api-key": settings.creem_api_key.strip(), "Content-Type": "application/json"},
                    json={"customer_id": str(creem_cust)},
                    timeout=12.0,
                )
                payload = resp.json()
            except Exception as exc:
                raise HTTPException(status_code=502, detail=f"Creem portal request failed: {exc}") from exc
            if resp.status_code >= 400:
                err_msg = payload.get("message") or payload.get("error") or f"Creem error HTTP {resp.status_code}"
                raise HTTPException(status_code=502, detail=str(err_msg))
            return {"provider": "creem", "url": payload.get("customer_portal_link") or payload.get("url")}

        secret_key = settings.stripe_secret_key.strip()
        if not secret_key:
            raise HTTPException(status_code=503, detail="Billing portal is not configured on this server")
        if not stripe_cust:
            raise HTTPException(status_code=400, detail="No billing customer linked to this account yet")
        base = settings.public_base_url.rstrip("/")
        try:
            resp = httpx.post(
                "https://api.stripe.com/v1/billing_portal/sessions",
                auth=(secret_key, ""),
                data={"customer": str(stripe_cust), "return_url": f"{base}/app/settings"},
                timeout=12.0,
            )
            payload = resp.json()
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Stripe portal request failed: {exc}") from exc

        if resp.status_code >= 400:
            err_msg = payload.get("error", {}).get("message") or f"Stripe error HTTP {resp.status_code}"
            raise HTTPException(status_code=502, detail=err_msg)
        return {"provider": "stripe", "url": payload.get("url")}

    @router.post("/billing/webhook/creem")
    async def creem_webhook(request: Request) -> dict[str, Any]:
        wh_secret = settings.creem_webhook_secret.strip()
        if not wh_secret:
            raise HTTPException(status_code=503, detail="Creem webhook secret not configured")
        raw_body = await request.body()
        sig = request.headers.get("creem-signature")
        if not verify_creem_signature(raw_body, sig, wh_secret):
            raise HTTPException(status_code=400, detail="Invalid Creem webhook signature")

        try:
            import json

            event = json.loads(raw_body.decode("utf-8"))
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid JSON webhook body") from exc

        event_id = str(event.get("id") or "").strip()
        event_type = str(event.get("eventType") or event.get("type") or "").strip()
        obj = event.get("object") or (event.get("data") or {}).get("object") or {}
        if not event_id or not event_type:
            raise HTTPException(status_code=400, detail="Missing Creem event id or eventType")

        metadata = obj.get("metadata") or {}
        cust_raw = obj.get("customer")
        customer_id = (
            str(cust_raw.get("id") or "").strip()
            if isinstance(cust_raw, dict)
            else str(cust_raw or obj.get("customer_id") or "").strip()
        ) or None
        cust_email = str(cust_raw.get("email") or "").strip().lower() if isinstance(cust_raw, dict) else ""

        sub_raw = obj.get("subscription")
        sub_id = _extract_creem_sub_id(obj, event_type)

        prod_raw = obj.get("product")
        product_id = (
            str(prod_raw.get("id") or "").strip()
            if isinstance(prod_raw, dict)
            else str(prod_raw or obj.get("product_id") or "").strip()
        ) or None

        user_id = str(metadata.get("user_id") or metadata.get("userId") or "").strip() or None
        if not user_id and isinstance(obj.get("request_id"), str) and ":" in obj["request_id"]:
            user_id = obj["request_id"].split(":", 1)[0].strip() or None
        if not user_id and customer_id:
            matched = repo.get_user_by_creem_customer(customer_id)
            if matched:
                user_id = matched["id"]
        if not user_id and cust_email:
            matched_email = repo.get_user_by_email(cust_email)
            if matched_email:
                user_id = matched_email["id"]

        dedup_key = f"creem:{event_id}"
        if not repo.record_billing_event(dedup_key, event_type, user_id, event):
            return {"received": True, "duplicate": True}

        if not user_id:
            return {"received": True, "duplicate": False, "ignored": "unmatched_user"}

        mapped_plan = (
            _plan_from_creem_product(product_id)
            or str(metadata.get("target_plan") or "").strip().lower()
            or None
        )
        if mapped_plan not in {"pro", "enterprise", "free"}:
            mapped_plan = None

        period_end = _parse_iso_or_ts(
            (sub_raw.get("current_period_end_date") if isinstance(sub_raw, dict) else None)
            or obj.get("current_period_end_date")
            or obj.get("current_period_end")
        )

        try:
            if event_type in {"checkout.completed", "subscription.active", "subscription.paid", "subscription.trialing"}:
                repo.update_user_billing(
                    user_id,
                    plan=mapped_plan or "pro",
                    billing_provider="creem",
                    creem_customer_id=customer_id,
                    creem_subscription_id=sub_id,
                    subscription_status="trialing" if event_type == "subscription.trialing" else "active",
                    plan_period_end=period_end,
                )
                if event_type in {"checkout.completed", "subscription.active", "subscription.paid"}:
                    rec_fn = getattr(repo, "record_account_lifecycle_event", None)
                    if callable(rec_fn):
                        try:
                            owner = repo.get_user_by_id(user_id) or {}
                            rec_fn(
                                user_id=user_id,
                                event_name="subscription_activated",
                                is_internal=(owner.get("role") == "admin"),
                                meta={"provider": "creem", "plan": mapped_plan or "pro"},
                                dedupe_per_user=True,
                            )
                        except Exception:
                            pass
            elif event_type in {
                "subscription.update",
                "subscription.past_due",
                "subscription.scheduled_cancel",
                "subscription.paused",
            }:
                default_status = (
                    "past_due"
                    if event_type == "subscription.past_due"
                    else "scheduled_cancel"
                    if event_type == "subscription.scheduled_cancel"
                    else "paused"
                    if event_type == "subscription.paused"
                    else "active"
                )
                sub_status = str(obj.get("status") or default_status).strip().lower()
                if sub_status in {"canceled", "cancelled", "expired"}:
                    db_user = repo.get_user_by_id(user_id) or {}
                    cur_creem_sub = str(db_user.get("creem_subscription_id") or "").strip()
                    if (cur_creem_sub and sub_id and cur_creem_sub != sub_id) or (
                        db_user.get("billing_provider") == "stripe" and db_user.get("stripe_subscription_id")
                    ):
                        return {"received": True, "duplicate": False, "ignored": "stale_subscription"}
                    repo.update_user_billing(
                        user_id,
                        plan="free",
                        billing_provider="creem",
                        creem_customer_id=customer_id,
                        subscription_status="canceled",
                        clear_creem_subscription=True,
                        plan_period_end=period_end,
                    )
                else:
                    repo.update_user_billing(
                        user_id,
                        plan=mapped_plan,
                        billing_provider="creem",
                        creem_customer_id=customer_id,
                        creem_subscription_id=sub_id,
                        subscription_status=sub_status,
                        plan_period_end=period_end,
                    )
            elif event_type in {"subscription.canceled", "subscription.cancelled", "subscription.expired"}:
                db_user = repo.get_user_by_id(user_id) or {}
                cur_creem_sub = str(db_user.get("creem_subscription_id") or "").strip()
                if (cur_creem_sub and sub_id and cur_creem_sub != sub_id) or (
                    db_user.get("billing_provider") == "stripe" and db_user.get("stripe_subscription_id")
                ):
                    return {"received": True, "duplicate": False, "ignored": "stale_subscription"}
                repo.update_user_billing(
                    user_id,
                    plan="free",
                    billing_provider="creem",
                    creem_customer_id=customer_id,
                    subscription_status="canceled",
                    clear_creem_subscription=True,
                    plan_period_end=period_end,
                )
        except Exception:
            del_fn = getattr(repo, "delete_billing_event", None)
            if callable(del_fn):
                del_fn(dedup_key)
            raise

        return {"received": True, "duplicate": False}

    @router.post("/billing/webhook")
    async def stripe_webhook(request: Request) -> dict[str, Any]:
        wh_secret = settings.stripe_webhook_secret.strip()
        if not wh_secret:
            raise HTTPException(status_code=503, detail="Stripe webhook secret not configured")
        raw_body = await request.body()
        sig = request.headers.get("stripe-signature")
        if not verify_stripe_signature(raw_body, sig, wh_secret):
            raise HTTPException(status_code=400, detail="Invalid Stripe webhook signature")

        try:
            import json

            event = json.loads(raw_body.decode("utf-8"))
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid JSON webhook body") from exc

        event_id = str(event.get("id") or "").strip()
        event_type = str(event.get("type") or "").strip()
        obj = (event.get("data") or {}).get("object") or {}
        if not event_id or not event_type:
            raise HTTPException(status_code=400, detail="Missing Stripe event id or type")

        metadata = obj.get("metadata") or {}
        customer_id = str(obj.get("customer") or "").strip() or None
        user_id = (obj.get("client_reference_id") or metadata.get("user_id") or "").strip() or None
        if not user_id and customer_id:
            matched = repo.get_user_by_stripe_customer(customer_id)
            if matched:
                user_id = matched["id"]

        if not repo.record_billing_event(event_id, event_type, user_id, event):
            return {"received": True, "duplicate": True}

        try:
            if event_type == "checkout.session.completed" and user_id:
                target_plan = str(metadata.get("target_plan") or "pro").strip().lower()
                if target_plan not in {"pro", "enterprise"}:
                    target_plan = "pro"
                sub_id = str(obj.get("subscription") or "").strip() or None
                repo.update_user_billing(
                    user_id,
                    plan=target_plan,
                    billing_provider="stripe",
                    stripe_customer_id=customer_id,
                    stripe_subscription_id=sub_id,
                    subscription_status="active",
                )
                rec_fn = getattr(repo, "record_account_lifecycle_event", None)
                if callable(rec_fn):
                    try:
                        owner = repo.get_user_by_id(user_id) or {}
                        rec_fn(
                            user_id=user_id,
                            event_name="subscription_activated",
                            is_internal=(owner.get("role") == "admin"),
                            meta={"provider": "stripe", "plan": target_plan},
                            dedupe_per_user=True,
                        )
                    except Exception:
                        pass
            elif event_type == "customer.subscription.updated" and user_id:
                sub_status = str(obj.get("status") or "active").strip().lower()
                if obj.get("cancel_at_period_end") and sub_status == "active":
                    sub_status = "scheduled_cancel"
                incoming_sub = str(obj.get("id") or "").strip() or None
                items_data = ((obj.get("items") or {}).get("data")) or []
                price_id = None
                if items_data and isinstance(items_data[0], dict):
                    price_id = (items_data[0].get("price") or {}).get("id")
                mapped_plan = _plan_from_stripe_price(price_id) or str(metadata.get("target_plan") or "").strip().lower() or None
                period_end_dt = _parse_iso_or_ts(obj.get("current_period_end"))
                if sub_status in {"canceled", "unpaid", "incomplete_expired"}:
                    db_user = repo.get_user_by_id(user_id) or {}
                    cur_stripe_sub = str(db_user.get("stripe_subscription_id") or "").strip()
                    if (cur_stripe_sub and incoming_sub and cur_stripe_sub != incoming_sub) or (
                        db_user.get("billing_provider") == "creem" and db_user.get("creem_subscription_id")
                    ):
                        return {"received": True, "duplicate": False, "ignored": "stale_subscription"}
                    repo.update_user_billing(
                        user_id,
                        plan="free",
                        billing_provider="stripe",
                        stripe_customer_id=customer_id,
                        subscription_status=sub_status,
                        clear_stripe_subscription=True,
                        plan_period_end=period_end_dt,
                    )
                else:
                    if mapped_plan not in {"pro", "enterprise", "free"}:
                        mapped_plan = None
                    repo.update_user_billing(
                        user_id,
                        plan=mapped_plan,
                        billing_provider="stripe",
                        stripe_customer_id=customer_id,
                        stripe_subscription_id=incoming_sub,
                        subscription_status=sub_status,
                        plan_period_end=period_end_dt,
                    )
            elif event_type == "customer.subscription.deleted" and user_id:
                incoming_sub = str(obj.get("id") or "").strip() or None
                db_user = repo.get_user_by_id(user_id) or {}
                cur_stripe_sub = str(db_user.get("stripe_subscription_id") or "").strip()
                if (cur_stripe_sub and incoming_sub and cur_stripe_sub != incoming_sub) or (
                    db_user.get("billing_provider") == "creem" and db_user.get("creem_subscription_id")
                ):
                    return {"received": True, "duplicate": False, "ignored": "stale_subscription"}
                repo.update_user_billing(
                    user_id,
                    plan="free",
                    billing_provider="stripe",
                    stripe_customer_id=customer_id,
                    subscription_status="canceled",
                    clear_stripe_subscription=True,
                )
            elif event_type == "invoice.payment_failed" and user_id:
                repo.update_user_billing(
                    user_id,
                    billing_provider="stripe",
                    stripe_customer_id=customer_id,
                    subscription_status="past_due",
                )
        except Exception:
            del_fn = getattr(repo, "delete_billing_event", None)
            if callable(del_fn):
                del_fn(event_id)
            raise

        return {"received": True, "duplicate": False}

    @router.post("/admin/users/{user_id}/plan")
    def admin_override_user_plan(
        user_id: str,
        body: AdminSetPlanRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        if user.get("role") != "admin":
            raise HTTPException(status_code=403, detail="Admin role required")
        updated = repo.update_user_billing(
            user_id,
            plan=body.plan,
            subscription_status="admin_override" if body.plan != "free" else "inactive",
        )
        if not updated:
            raise HTTPException(status_code=404, detail="User not found")
        return {"user": updated}

    return router
