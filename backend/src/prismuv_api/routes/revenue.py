from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field

from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.plans import (
    decrypt_secret,
    encrypt_secret,
    verify_creem_signature,
    verify_stripe_signature,
)


class UpsertConnectorRequest(BaseModel):
    webhook_secret: str = Field(default="", max_length=512)
    enabled: bool = True


def _require_write_token(user: dict[str, Any]) -> None:
    if user.get("token_scope") == "read":
        raise HTTPException(status_code=403, detail="Read-only API token cannot mutate resources")


def _to_usd(cents: Any) -> float:
    try:
        return round(float(cents) / 100.0, 2)
    except Exception:
        return 0.0


def _extract_creem_payment(event: dict[str, Any]) -> dict[str, Any] | None:
    etype = str(event.get("eventType") or event.get("type") or "").strip().lower()
    obj = event.get("object") or (event.get("data") or {}).get("object") or {}
    event_id = str(event.get("id") or "").strip()
    if not event_id:
        return None

    is_refund = etype in {"refund.created", "refund.succeeded", "charge.refunded"}
    is_paid = etype in {"checkout.completed", "subscription.paid"}
    if not is_refund and not is_paid:
        return None

    order = obj.get("order") if isinstance(obj.get("order"), dict) else {}
    order_str = str(obj.get("order") or "").strip() if isinstance(obj.get("order"), str) else ""
    last_tx = obj.get("last_transaction") if isinstance(obj.get("last_transaction"), dict) else {}
    tx = obj.get("transaction") if isinstance(obj.get("transaction"), dict) else {}

    if is_refund:
        raw_amount = (
            obj.get("refund_amount")
            or obj.get("amount")
            or order.get("amount_paid")
            or order.get("amount")
            or tx.get("amount")
            or last_tx.get("amount")
            or 0
        )
    else:
        raw_amount = (
            order.get("amount_paid")
            or order.get("amount")
            or last_tx.get("amount_paid")
            or last_tx.get("amount")
            or tx.get("amount_paid")
            or tx.get("amount")
            or obj.get("amount_paid")
            or obj.get("amount")
            or 0
        )
    amount_usd = abs(_to_usd(raw_amount))
    if amount_usd <= 0:
        return None
    if is_refund:
        amount_usd = -amount_usd

    order_id = str(
        order.get("id")
        or order_str
        or last_tx.get("order")
        or tx.get("order")
        or obj.get("order_id")
        or obj.get("checkout_id")
        or last_tx.get("id")
        or obj.get("id")
        or event_id
    ).strip()
    if is_refund:
        refund_id = str(obj.get("id") or "").strip()
        if refund_id and refund_id != order_id:
            dedup_id = f"refund:{refund_id}"
        else:
            dedup_id = f"refund:{order_id}:{event_id}"
    else:
        dedup_id = f"payment:{order_id}"
    currency = str(
        (obj.get("refund_currency") if is_refund else None)
        or order.get("currency")
        or last_tx.get("currency")
        or tx.get("currency")
        or obj.get("currency")
        or "USD"
    ).upper()[:12]

    meta = obj.get("metadata") if isinstance(obj.get("metadata"), dict) else {}
    visitor_id = str(
        meta.get("prism_vid") or meta.get("visitor_id") or obj.get("request_id") or ""
    ).strip() or None
    if visitor_id and ":" in visitor_id and not visitor_id.startswith(("cl-", "v")):
        visitor_id = visitor_id.split(":", 1)[0].strip() or None

    cust = obj.get("customer")
    email = str(cust.get("email") or "").strip().lower() if isinstance(cust, dict) else ""
    email_hash = hashlib.sha256(email.encode("utf-8")).hexdigest()[:24] if email else None

    ts_raw = event.get("created_at") or obj.get("created_at")
    occurred_at = None
    if isinstance(ts_raw, (int, float)):
        sec = float(ts_raw) / (1000.0 if float(ts_raw) > 1e12 else 1.0)
        occurred_at = datetime.fromtimestamp(sec, tz=timezone.utc)

    return {
        "external_event_id": dedup_id,
        "external_order_id": order_id,
        "payment_type": "refund" if is_refund else "payment",
        "amount_usd": amount_usd,
        "currency": currency,
        "visitor_id": visitor_id,
        "customer_email_hash": email_hash,
        "occurred_at": occurred_at,
    }


def _extract_stripe_payment(event: dict[str, Any]) -> dict[str, Any] | None:
    etype = str(event.get("type") or "").strip().lower()
    obj = (event.get("data") or {}).get("object") or {}
    event_id = str(event.get("id") or "").strip()
    if not event_id:
        return None

    # Avoid double-counting initial subscription invoice with checkout.session.completed
    if etype in {"invoice.paid", "invoice.payment_succeeded"} and obj.get("billing_reason") == "subscription_create":
        return None

    is_refund = etype == "charge.refunded"
    is_paid = etype in {"checkout.session.completed", "invoice.paid", "invoice.payment_succeeded"}
    if not is_refund and not is_paid:
        return None

    if etype == "checkout.session.completed":
        if str(obj.get("payment_status") or "").lower() not in {"paid", "no_payment_required"}:
            return None
        raw_amount = obj.get("amount_total") or 0
    elif is_refund:
        raw_amount = obj.get("amount_refunded") or obj.get("amount") or 0
    else:
        raw_amount = obj.get("amount_paid") or obj.get("total") or 0

    amount_usd = abs(_to_usd(raw_amount))
    if amount_usd <= 0:
        return None
    if is_refund:
        amount_usd = -amount_usd

    order_id = str(
        obj.get("payment_intent") or obj.get("invoice") or obj.get("id") or event_id
    ).strip()
    dedup_id = f"refund:{event_id}" if is_refund else f"payment:{order_id}"
    currency = str(obj.get("currency") or "usd").upper()[:12]

    meta = obj.get("metadata") if isinstance(obj.get("metadata"), dict) else {}
    sub_details = obj.get("subscription_details") if isinstance(obj.get("subscription_details"), dict) else {}
    sub_meta = sub_details.get("metadata") if isinstance(sub_details.get("metadata"), dict) else {}
    visitor_id = str(
        meta.get("prism_vid")
        or meta.get("visitor_id")
        or sub_meta.get("prism_vid")
        or obj.get("client_reference_id")
        or ""
    ).strip() or None

    cust_details = obj.get("customer_details") if isinstance(obj.get("customer_details"), dict) else {}
    email = str(
        cust_details.get("email") or obj.get("customer_email") or obj.get("receipt_email") or ""
    ).strip().lower()
    email_hash = hashlib.sha256(email.encode("utf-8")).hexdigest()[:24] if email else None

    ts_raw = event.get("created") or obj.get("created")
    occurred_at = (
        datetime.fromtimestamp(int(ts_raw), tz=timezone.utc)
        if isinstance(ts_raw, (int, float))
        else None
    )

    return {
        "external_event_id": dedup_id,
        "external_order_id": order_id,
        "payment_type": "refund" if is_refund else "payment",
        "amount_usd": amount_usd,
        "currency": currency,
        "visitor_id": visitor_id,
        "customer_email_hash": email_hash,
        "occurred_at": occurred_at,
    }


def create_revenue_router(
    repo: PrismRepository,
    settings: Settings,
    require_user,
    require_site_access,
) -> APIRouter:
    router = APIRouter(tags=["revenue"])

    @router.get("/v1/sites/{site_id}/revenue/connectors")
    def list_revenue_connectors(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return {"site_id": site_id, "connectors": repo.list_site_payment_connectors(site_id)}

    @router.put("/v1/sites/{site_id}/revenue/connectors/{provider}")
    def upsert_revenue_connector(
        site_id: str,
        provider: Literal["creem", "stripe"],
        body: UpsertConnectorRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        existing = repo.get_site_payment_connector(site_id, provider)
        clean_sec = body.webhook_secret.strip()
        if not clean_sec and not (existing and existing.get("webhook_secret_enc")):
            raise HTTPException(status_code=400, detail="webhook_secret is required on initial connector setup")
        enc_sec = encrypt_secret(clean_sec, settings.session_secret) if clean_sec else None
        connector = repo.upsert_site_payment_connector(
            site_id,
            provider,
            webhook_secret_enc=enc_sec,
            enabled=body.enabled,
        )
        return {"connector": connector}

    @router.delete("/v1/sites/{site_id}/revenue/connectors/{provider}")
    def delete_revenue_connector(
        site_id: str,
        provider: Literal["creem", "stripe"],
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        return {"deleted": repo.delete_site_payment_connector(site_id, provider)}

    @router.get("/v1/sites/{site_id}/revenue/summary")
    def get_revenue_summary(
        site_id: str,
        period: str = Query(default="30d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.get_site_revenue_summary(site_id, period=period)

    @router.post("/t/pay/{site_id}/{provider}")
    async def ingest_site_payment_webhook(
        site_id: str,
        provider: Literal["creem", "stripe"],
        request: Request,
    ) -> dict[str, Any]:
        site = repo.get_site(site_id)
        if not site or site.get("status") != "active":
            raise HTTPException(status_code=404, detail="Unknown or inactive site")
        conn = repo.get_site_payment_connector(site_id, provider)
        if not conn or not conn.get("enabled") or not conn.get("webhook_secret_enc"):
            raise HTTPException(status_code=404, detail=f"{provider} revenue connector is not enabled for this site")

        try:
            secret = decrypt_secret(str(conn["webhook_secret_enc"]), settings.session_secret)
        except ValueError as exc:
            raise HTTPException(status_code=500, detail="Stored connector secret cannot be decrypted") from exc

        raw_body = await request.body()
        if provider == "creem":
            sig = request.headers.get("creem-signature")
            if not verify_creem_signature(raw_body, sig, secret):
                raise HTTPException(status_code=400, detail="Invalid Creem webhook signature")
        else:
            sig = request.headers.get("stripe-signature")
            if not verify_stripe_signature(raw_body, sig, secret):
                raise HTTPException(status_code=400, detail="Invalid Stripe webhook signature")

        try:
            event = json.loads(raw_body.decode("utf-8"))
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid JSON webhook body") from exc

        parsed = _extract_creem_payment(event) if provider == "creem" else _extract_stripe_payment(event)
        if parsed is None:
            return {"received": True, "duplicate": False, "attributed": False, "ignored": True, "amount_usd": 0.0}

        attribution = repo.resolve_visitor_attribution(site_id, parsed["visitor_id"])
        inserted, _ = repo.record_revenue_payment(
            site_id,
            provider=provider,
            external_event_id=parsed["external_event_id"],
            external_order_id=parsed["external_order_id"],
            payment_type=parsed["payment_type"],
            amount_usd=parsed["amount_usd"],
            currency=parsed["currency"],
            visitor_id=parsed["visitor_id"],
            customer_email_hash=parsed["customer_email_hash"],
            attribution=attribution,
            occurred_at=parsed["occurred_at"],
        )
        return {
            "received": True,
            "duplicate": not inserted,
            "attributed": bool(attribution.get("attributed", bool(parsed["visitor_id"]))),
            "amount_usd": parsed["amount_usd"],
            "currency": parsed["currency"],
        }

    return router
