from __future__ import annotations

from email.message import EmailMessage
from html import escape
import logging
import smtplib
from typing import Any

import httpx

from prismuv_api.config import Settings

logger = logging.getLogger(__name__)


def send_email(
    settings: Settings,
    *,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
) -> dict[str, Any]:
    """Dispatch transactional email via Resend HTTPS API or SMTP with graceful non-throwing fallback."""
    clean_to = str(to_email or "").strip()
    if not clean_to or "@" not in clean_to:
        return {"sent": False, "provider": settings.email_provider, "error": "invalid_recipient"}

    provider = settings.email_provider
    if provider == "none":
        return {"sent": False, "provider": "none", "error": "email_not_configured"}

    if provider == "resend":
        try:
            resp = httpx.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {settings.resend_api_key.strip()}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": settings.email_from.strip() or "PrismUV <noreply@prismuv.com>",
                    "to": [clean_to],
                    "subject": subject,
                    "html": html_body,
                    "text": text_body,
                },
                timeout=10.0,
            )
            if 200 <= resp.status_code < 300:
                data = resp.json() if resp.content else {}
                return {"sent": True, "provider": "resend", "id": data.get("id")}
            return {"sent": False, "provider": "resend", "error": f"HTTP {resp.status_code}: {resp.text[:200]}"}
        except Exception as exc:
            logger.warning("Resend dispatch failed to=%s err=%s", clean_to, exc)
            return {"sent": False, "provider": "resend", "error": str(exc)}

    # SMTP path
    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.email_from.strip() or "PrismUV <noreply@prismuv.com>"
        msg["To"] = clean_to
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        with smtplib.SMTP(settings.smtp_host.strip(), int(settings.smtp_port or 587), timeout=10) as server:
            if settings.smtp_use_tls:
                server.starttls()
            if settings.smtp_user.strip():
                server.login(settings.smtp_user.strip(), settings.smtp_password)
            server.send_message(msg)
        return {"sent": True, "provider": "smtp"}
    except Exception as exc:
        logger.warning("SMTP dispatch failed to=%s err=%s", clean_to, exc)
        return {"sent": False, "provider": "smtp", "error": str(exc)}


def render_password_reset_email(
    *,
    reset_url: str,
    user_name: str,
    expires_minutes: int = 30,
) -> tuple[str, str, str]:
    safe_name = escape(user_name.strip() or "Builder")
    safe_url = escape(reset_url, quote=True)
    subject = "Reset your PrismUV password"
    text_body = (
        f"Hi {user_name.strip() or 'Builder'},\n\n"
        f"We received a request to reset your PrismUV Observatory password.\n"
        f"Reset link (expires in {expires_minutes} minutes):\n{reset_url}\n\n"
        "If you did not request this, you can safely ignore this email — active sessions remain untouched until you confirm.\n"
    )
    html_body = (
        '<!doctype html><html><body style="margin:0;padding:24px;background:#050914;color:#E6F4F1;'
        'font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;">'
        '<div style="max-width:520px;margin:0 auto;border:1px solid #16304A;border-radius:12px;background:#091322;padding:28px;">'
        '<div style="font-size:12px;font-weight:700;letter-spacing:0.08em;color:#10F5A0;text-transform:uppercase;">PrismUV Security</div>'
        f'<h1 style="margin:10px 0 12px;font-size:20px;color:#FFFFFF;">Reset your password, {safe_name}</h1>'
        '<p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#A9C3CA;">'
        f'Click the button below to set a new password. This single-use link expires in {int(expires_minutes)} minutes and will revoke older sessions on completion.'
        '</p>'
        f'<a href="{safe_url}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#10F5A0;color:#031510;font-weight:700;font-size:14px;text-decoration:none;">'
        'Set New Password →</a>'
        '<p style="margin:20px 0 0;font-size:12px;color:#78929B;word-break:break-all;">'
        f'Direct link: {safe_url}</p>'
        '</div></body></html>'
    )
    return subject, html_body, text_body


def render_weekly_roi_digest_email(
    *,
    user_name: str,
    digest: dict[str, Any],
    app_base_url: str,
) -> tuple[str, str, str]:
    base = app_base_url.rstrip("/")
    totals = digest.get("totals") or {}
    blocked = int(totals.get("blocked_bots") or 0)
    ai_crawls = int(totals.get("edge_ai_crawls") or 0)
    clean_uv = int(totals.get("clean_uv") or 0)
    rev_usd = float(totals.get("verified_revenue_usd") or 0.0)
    sites: list[dict[str, Any]] = list(digest.get("sites") or [])

    subject = (
        f"PrismUV Weekly ROI: {blocked:,} IVT blocked · {ai_crawls:,} AI crawls · ${rev_usd:,.0f} net"
        if rev_usd > 0
        else f"PrismUV Weekly ROI: {blocked:,} IVT bots blocked · {ai_crawls:,} AI crawls · {clean_uv:,} human UV"
    )

    lines = [
        f"Hi {user_name.strip() or 'Builder'},",
        "",
        "Your 7-day PrismUV Observatory ROI Summary:",
        f"- IVT & Scrapers Flagged/Blocked Before AdSense: {blocked:,}",
        f"- Verified AI Search/Training Edge Crawls: {ai_crawls:,}",
        f"- Clean Human UV: {clean_uv:,}",
        f"- Verified Net Revenue (USD): ${rev_usd:,.2f}",
        "",
    ]
    rows_html: list[str] = []
    for s in sites[:8]:
        sid = str(s.get("site_id") or "")
        sname = str(s.get("name") or sid)
        s_blocked = int(s.get("blocked_bots") or 0)
        s_ai = int(s.get("edge_ai_crawls") or 0)
        s_uv = int(s.get("clean_uv") or 0)
        s_rev = float(s.get("verified_revenue_usd") or 0.0)
        top_task = s.get("top_task") or {}
        deep_link = f"{base}/app/sites/{sid}?tab=actions&utm_source=weekly_digest&utm_medium=email"
        task_title = str(top_task.get("title") or "Review weekly Growth Plan")
        lines.append(
            f"* {sname}: {s_uv:,} UV | {s_blocked:,} IVT | {s_ai:,} AI crawls | ${s_rev:,.2f} -> Next: {task_title} ({deep_link})"
        )
        rows_html.append(
            '<tr>'
            f'<td style="padding:10px 8px;border-bottom:1px solid #16304A;font-size:13px;color:#FFFFFF;font-weight:600;">{escape(sname)}</td>'
            f'<td style="padding:10px 8px;border-bottom:1px solid #16304A;font-size:13px;color:#10F5A0;text-align:right;">{s_uv:,}</td>'
            f'<td style="padding:10px 8px;border-bottom:1px solid #16304A;font-size:13px;color:#FB7185;text-align:right;">{s_blocked:,}</td>'
            f'<td style="padding:10px 8px;border-bottom:1px solid #16304A;font-size:13px;color:#38BDF8;text-align:right;">{s_ai:,}</td>'
            f'<td style="padding:10px 8px;border-bottom:1px solid #16304A;font-size:12px;">'
            f'<a href="{escape(deep_link, quote=True)}" style="color:#10F5A0;text-decoration:none;">{escape(task_title[:48])} →</a></td>'
            '</tr>'
        )

    settings_link = f"{base}/app/settings#digest"
    lines.extend(["", f"Manage weekly digest preferences: {settings_link}"])

    html_body = (
        '<!doctype html><html><body style="margin:0;padding:24px;background:#050914;color:#E6F4F1;'
        'font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;">'
        '<div style="max-width:640px;margin:0 auto;border:1px solid #16304A;border-radius:12px;background:#091322;padding:24px;">'
        '<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:#10F5A0;text-transform:uppercase;">Monday ROI Executive Digest · Last 7d</div>'
        f'<h1 style="margin:8px 0 16px;font-size:20px;color:#FFFFFF;">Proof of protection &amp; AI visibility, {escape(user_name.strip() or "Builder")}</h1>'
        '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:18px;border:1px solid #16304A;border-radius:8px;background:#06101E;">'
        '<tr>'
        f'<td style="padding:12px;"><div style="font-size:11px;color:#8BA8B2;">IVT BLOCKED</div><div style="font-size:20px;font-weight:700;color:#FB7185;">{blocked:,}</div></td>'
        f'<td style="padding:12px;"><div style="font-size:11px;color:#8BA8B2;">AI EDGE CRAWLS</div><div style="font-size:20px;font-weight:700;color:#38BDF8;">{ai_crawls:,}</div></td>'
        f'<td style="padding:12px;"><div style="font-size:11px;color:#8BA8B2;">CLEAN HUMAN UV</div><div style="font-size:20px;font-weight:700;color:#10F5A0;">{clean_uv:,}</div></td>'
        f'<td style="padding:12px;"><div style="font-size:11px;color:#8BA8B2;">VERIFIED NET</div><div style="font-size:20px;font-weight:700;color:#FFFFFF;">${rev_usd:,.0f}</div></td>'
        '</tr></table>'
        '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">'
        '<thead><tr>'
        '<th align="left" style="padding:6px 8px;border-bottom:1px solid #1E3B5A;font-size:11px;color:#8BA8B2;">SITE</th>'
        '<th align="right" style="padding:6px 8px;border-bottom:1px solid #1E3B5A;font-size:11px;color:#8BA8B2;">UV</th>'
        '<th align="right" style="padding:6px 8px;border-bottom:1px solid #1E3B5A;font-size:11px;color:#8BA8B2;">IVT</th>'
        '<th align="right" style="padding:6px 8px;border-bottom:1px solid #1E3B5A;font-size:11px;color:#8BA8B2;">AI CRAWLS</th>'
        '<th align="left" style="padding:6px 8px;border-bottom:1px solid #1E3B5A;font-size:11px;color:#8BA8B2;">TOP ACTION</th>'
        '</tr></thead><tbody>'
        + ("".join(rows_html) if rows_html else '<tr><td colspan="5" style="padding:12px;color:#8BA8B2;font-size:13px;">No active sites yet — add your site snippet to start collecting verified data.</td></tr>')
        + '</tbody></table>'
        f'<div style="margin-top:20px;"><a href="{escape(base + "/app", quote=True)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#10F5A0;color:#031510;font-weight:700;font-size:13px;text-decoration:none;">Open Observatory →</a>'
        f'<a href="{escape(settings_link, quote=True)}" style="margin-left:14px;font-size:12px;color:#8BA8B2;">Digest settings</a></div>'
        '</div></body></html>'
    )
    return subject, html_body, "\n".join(lines)


def format_weekly_roi_webhook_message(digest: dict[str, Any], app_base_url: str) -> str:
    totals = digest.get("totals") or {}
    blocked = int(totals.get("blocked_bots") or 0)
    ai_crawls = int(totals.get("edge_ai_crawls") or 0)
    clean_uv = int(totals.get("clean_uv") or 0)
    rev_usd = float(totals.get("verified_revenue_usd") or 0.0)
    sites = digest.get("sites") or []
    top_line = ""
    if sites:
        first = sites[0]
        t = (first.get("top_task") or {}).get("title")
        if t:
            top_line = f" | Top action ({first.get('name')}): {t}"
    return (
        f"7d ROI Digest: {blocked:,} IVT blocked before AdSense · {ai_crawls:,} AI crawls · "
        f"{clean_uv:,} verified human UV · ${rev_usd:,.2f} verified net"
        f"{top_line} · {app_base_url.rstrip('/')}/app"
    )
