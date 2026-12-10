from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql://prismuv:change_me_pg_password@localhost:5432/prismuv"
    public_base_url: str = "http://127.0.0.1:18200"

    session_secret: str = "dev-session-secret-change-in-production"
    ip_salt_secret: str = "dev-ip-salt-secret-change-in-production"
    edge_ingest_secret: str = ""
    cookie_secure: bool = False

    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = ""

    admin_email: str = "admin@prismuv.com"
    admin_name: str = "PrismUV Admin"
    admin_password: str = ""

    raw_retention_days: int = 90
    scheduler_enabled: bool = True
    enforce_plan_quotas: bool = True

    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_pro: str = ""
    stripe_price_enterprise: str = ""

    creem_api_key: str = ""
    creem_webhook_secret: str = ""
    creem_product_pro: str = ""
    creem_product_enterprise: str = ""
    creem_test_mode: bool = False

    dataforseo_login: str = ""
    dataforseo_password: str = ""
    serper_api_key: str = ""
    perplexity_api_key: str = ""
    max_daily_serper_calls: int = 200
    max_daily_dataforseo_usd: float = 2.0

    autosite_hub_url: str = ""
    autosite_hub_token: str = ""
    indexnow_key: str = ""

    resend_api_key: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True
    email_from: str = "PrismUV <noreply@prismuv.com>"

    prismuv_schema_path: Path = Path("/app/db/schema.sql")
    prismuv_sdk_path: Path = Path("/app/sdk/dist/f.js")
    prismuv_skill_path: Path = Path("/app/skill/SKILL.md")

    api_host: str = "0.0.0.0"
    api_port: int = 8000

    @property
    def google_oauth_enabled(self) -> bool:
        return bool(self.google_client_id.strip() and self.google_client_secret.strip())

    @property
    def stripe_enabled(self) -> bool:
        return bool(
            self.stripe_secret_key.strip()
            and self.stripe_webhook_secret.strip()
            and (self.stripe_price_pro.strip() or self.stripe_price_enterprise.strip())
        )

    @property
    def creem_enabled(self) -> bool:
        return bool(
            self.creem_api_key.strip()
            and self.creem_webhook_secret.strip()
            and (self.creem_product_pro.strip() or self.creem_product_enterprise.strip())
        )

    @property
    def pro_checkout_ready(self) -> bool:
        creem_ok = bool(
            self.creem_api_key.strip()
            and self.creem_webhook_secret.strip()
            and self.creem_product_pro.strip()
        )
        stripe_ok = bool(
            self.stripe_secret_key.strip()
            and self.stripe_webhook_secret.strip()
            and self.stripe_price_pro.strip()
        )
        return creem_ok or stripe_ok

    @property
    def enterprise_checkout_ready(self) -> bool:
        creem_ok = bool(
            self.creem_api_key.strip()
            and self.creem_webhook_secret.strip()
            and self.creem_product_enterprise.strip()
        )
        stripe_ok = bool(
            self.stripe_secret_key.strip()
            and self.stripe_webhook_secret.strip()
            and self.stripe_price_enterprise.strip()
        )
        return creem_ok or stripe_ok

    @property
    def creem_api_base(self) -> str:
        return "https://test-api.creem.io" if self.creem_test_mode else "https://api.creem.io"

    @property
    def email_provider(self) -> str:
        if self.resend_api_key.strip():
            return "resend"
        if self.smtp_host.strip():
            return "smtp"
        return "none"

    @property
    def email_enabled(self) -> bool:
        return self.email_provider != "none"

    @property
    def billing_enabled(self) -> bool:
        return self.pro_checkout_ready or self.enterprise_checkout_ready

    @property
    def dataforseo_enabled(self) -> bool:
        return bool(self.dataforseo_login.strip() and self.dataforseo_password.strip())

    @property
    def serper_enabled(self) -> bool:
        return bool(self.serper_api_key.strip())

    @property
    def perplexity_enabled(self) -> bool:
        return bool(self.perplexity_api_key.strip())

    @property
    def effective_google_redirect_uri(self) -> str:
        if self.google_redirect_uri.strip():
            return self.google_redirect_uri.strip()
        return f"{self.public_base_url.rstrip('/')}/auth/google/callback"
