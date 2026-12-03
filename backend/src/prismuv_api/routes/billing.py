from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.plans import PLAN_LIMITS, get_plan_limits, verify_stripe_signature


class CheckoutRequest(BaseModel):
    plan: Literal["pro", "enterprise"]


class AdminSetPlanRequest(BaseModel):
    plan: Literal["free", "pro", "enterprise"]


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

    @router.get("/billing/status")
    def billing_status(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        db_user = repo.get_user_by_id(user["id"]) or user
        plan = (db_user.get("plan") or "free").strip().lower()
        usage = repo.get_user_usage(user["id"])
        period_end = db_user.get("plan_period_end")
        return {
            "plan": plan,
            "role": db_user.get("role") or "user",
            "subscription_status": db_user.get("subscription_status") or "inactive",
            "plan_period_end": period_end.isoformat() if hasattr(period_end, "isoformat") else period_end,
            "has_stripe_customer": bool(db_user.get("stripe_customer_id")),
            "stripe_enabled": settings.stripe_enabled,
            "enforce_quotas": settings.enforce_plan_quotas,
            "limits": get_plan_limits(plan),
            "usage": usage,
            "plans": [PLAN_LIMITS["free"], PLAN_LIMITS["pro"], PLAN_LIMITS["enterprise"]],
        }

    @router.post("/billing/checkout")
    def create_checkout_session(
        body: CheckoutRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        if user.get("token_scope") == "read":
            raise HTTPException(status_code=403, detail="Read-only API token cannot start billing checkout")
        secret_key = settings.stripe_secret_key.strip()
        price_id = _stripe_price_for_plan(body.plan)
        if not secret_key or not price_id:
            raise HTTPException(
                status_code=503,
                detail="Stripe checkout is not configured on this server (set STRIPE_SECRET_KEY and STRIPE_PRICE_PRO / STRIPE_PRICE_ENTERPRISE).",
            )

        db_user = repo.get_user_by_id(user["id"]) or user
        base = settings.public_base_url.rstrip("/")
        form: dict[str, str] = {
            "mode": "subscription",
            "line_items[0][price]": price_id,
            "line_items[0][quantity]": "1",
            "success_url": f"{base}/app/settings?billing=success",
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

        return {"url": payload.get("url"), "session_id": payload.get("id")}

    @router.post("/billing/portal")
    def create_billing_portal(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        if user.get("token_scope") == "read":
            raise HTTPException(status_code=403, detail="Read-only API token cannot access billing portal")
        secret_key = settings.stripe_secret_key.strip()
        if not secret_key:
            raise HTTPException(status_code=503, detail="Stripe billing is not configured on this server")
        db_user = repo.get_user_by_id(user["id"]) or user
        cust_id = db_user.get("stripe_customer_id")
        if not cust_id:
            raise HTTPException(status_code=400, detail="No Stripe customer linked to this account yet")
        base = settings.public_base_url.rstrip("/")
        try:
            resp = httpx.post(
                "https://api.stripe.com/v1/billing_portal/sessions",
                auth=(secret_key, ""),
                data={"customer": str(cust_id), "return_url": f"{base}/app/settings"},
                timeout=12.0,
            )
            payload = resp.json()
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Stripe portal request failed: {exc}") from exc

        if resp.status_code >= 400:
            err_msg = payload.get("error", {}).get("message") or f"Stripe error HTTP {resp.status_code}"
            raise HTTPException(status_code=502, detail=err_msg)
        return {"url": payload.get("url")}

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

        if event_type == "checkout.session.completed" and user_id:
            target_plan = str(metadata.get("target_plan") or "pro").strip().lower()
            if target_plan not in {"pro", "enterprise"}:
                target_plan = "pro"
            sub_id = str(obj.get("subscription") or "").strip() or None
            repo.update_user_billing(
                user_id,
                plan=target_plan,
                stripe_customer_id=customer_id,
                stripe_subscription_id=sub_id,
                subscription_status="active",
            )
        elif event_type == "customer.subscription.updated" and user_id:
            sub_status = str(obj.get("status") or "active").strip().lower()
            items_data = ((obj.get("items") or {}).get("data")) or []
            price_id = None
            if items_data and isinstance(items_data[0], dict):
                price_id = (items_data[0].get("price") or {}).get("id")
            mapped_plan = _plan_from_stripe_price(price_id) or str(metadata.get("target_plan") or "").strip().lower() or None
            if sub_status in {"canceled", "unpaid", "incomplete_expired"}:
                mapped_plan = "free"
            elif mapped_plan not in {"pro", "enterprise", "free"}:
                mapped_plan = None
            period_end_dt = None
            if obj.get("current_period_end"):
                try:
                    period_end_dt = datetime.fromtimestamp(int(obj["current_period_end"]), tz=timezone.utc)
                except Exception:
                    period_end_dt = None
            repo.update_user_billing(
                user_id,
                plan=mapped_plan,
                stripe_customer_id=customer_id,
                stripe_subscription_id=str(obj.get("id") or "").strip() or None,
                subscription_status=sub_status,
                plan_period_end=period_end_dt,
            )
        elif event_type == "customer.subscription.deleted" and user_id:
            repo.update_user_billing(
                user_id,
                plan="free",
                stripe_customer_id=customer_id,
                subscription_status="canceled",
                clear_subscription=True,
            )
        elif event_type == "invoice.payment_failed" and user_id:
            repo.update_user_billing(
                user_id,
                stripe_customer_id=customer_id,
                subscription_status="past_due",
            )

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
