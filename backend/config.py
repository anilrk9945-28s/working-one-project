import os
import ssl
import tempfile
from datetime import timedelta
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from dotenv import load_dotenv
from sqlalchemy.engine import URL
from sqlalchemy.pool import NullPool

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))


def _split_database_url_and_ssl(raw_url: str) -> tuple[str, bool, str | None]:
    """Normalize mysql:// & postgres:// schemes and extract SSL query flags."""
    if raw_url.startswith("mysql://"):
        raw_url = "mysql+pymysql://" + raw_url[len("mysql://") :]
    elif raw_url.startswith("postgres://"):
        raw_url = "postgresql+pg8000://" + raw_url[len("postgres://") :]
    elif raw_url.startswith("postgresql://"):
        raw_url = "postgresql+pg8000://" + raw_url[len("postgresql://") :]

    parts = urlsplit(raw_url)
    if not parts.query:
        return raw_url, False, None

    kept_params: list[tuple[str, str]] = []
    url_ssl_enabled = False
    url_ssl_ca: str | None = None

    for key, value in parse_qsl(parts.query, keep_blank_values=True):
        norm_key = key.lower().replace("-", "_")
        norm_val = value.strip().lower()
        if norm_key in {"ssl_mode", "sslmode", "sslaccept"}:
            if norm_val not in {"", "0", "false", "no", "disabled", "disable", "off"}:
                url_ssl_enabled = True
        elif norm_key == "ssl":
            if norm_val not in {"", "0", "false", "no", "disabled", "off"}:
                url_ssl_enabled = True
        elif norm_key in {"channel_binding", "pgbouncer", "supa"}:
            # pg8000 rejects pooler query parameters like pgbouncer=true / supa=base-pooler.x
            continue
        elif norm_key in {"ssl_ca", "sslca"}:
            if value.strip():
                url_ssl_ca = value.strip()
                url_ssl_enabled = True
        else:
            kept_params.append((key, value))

    cleaned = urlunsplit(
        (parts.scheme, parts.netloc, parts.path, urlencode(kept_params), parts.fragment)
    )
    return cleaned, url_ssl_enabled, url_ssl_ca


def _clean_env(name: str, default: str = "") -> str:
    val = os.getenv(name, default).strip()
    if len(val) >= 2 and ((val[0] == '"' and val[-1] == '"') or (val[0] == "'" and val[-1] == "'")):
        val = val[1:-1].strip()
    return val


def parse_bool(value: object, default: bool = False) -> bool:
    """Strictly parse boolean configuration values without treating 'false' as truthy."""
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    norm = str(value).strip().strip('"').strip("'").lower()
    if norm in {"1", "true", "yes", "on"}:
        return True
    if norm in {"0", "false", "no", "off", ""}:
        return False
    return default


def _resolve_database_url() -> tuple[str | URL, bool, str | None, bool, bool]:
    explicit = (
        _clean_env("DATABASE_URL")
        or _clean_env("SUPABASE_DB_URL")
        or _clean_env("SUPABASE_POSTGRES_URL")
        or _clean_env("POSTGRES_URL")
        or _clean_env("POSTGRES_PRISMA_URL")
        or _clean_env("POSTGRES_URL_NON_POOLING")
    )
    if not explicit:
        for env_key in sorted(os.environ):
            if env_key.endswith("_DATABASE_URL") or env_key.endswith("_POSTGRES_URL"):
                candidate = _clean_env(env_key)
                if candidate:
                    explicit = candidate
                    break
    if explicit and "your_password" not in explicit:
        uses_pooler = ("pooler.supabase" in explicit) or ("pgbouncer=" in explicit) or (":6543/" in explicit)
        cleaned, ssl_on, ssl_ca = _split_database_url_and_ssl(explicit)
        return cleaned, ssl_on, ssl_ca, True, uses_pooler

    pg_host = _clean_env("POSTGRES_HOST")
    pg_user = _clean_env("POSTGRES_USER")
    pg_password = os.getenv("POSTGRES_PASSWORD", "")
    pg_db = _clean_env("POSTGRES_DATABASE", "postgres") or "postgres"
    pg_port = int(_clean_env("POSTGRES_PORT", "5432") or "5432")
    if pg_host or pg_user:
        uses_pooler = ("pooler.supabase" in pg_host) or (pg_port == 6543)
        return (
            URL.create(
                drivername="postgresql+pg8000",
                username=pg_user or "postgres",
                password=pg_password,
                host=pg_host or "127.0.0.1",
                port=pg_port,
                database=pg_db,
            ),
            "supabase" in pg_host or "neon.tech" in pg_host,
            None,
            True,
            uses_pooler,
        )

    mysql_user = _clean_env("MYSQL_USER")
    mysql_password = os.getenv("MYSQL_PASSWORD", "")
    mysql_host = _clean_env("MYSQL_HOST", "127.0.0.1") or "127.0.0.1"
    mysql_port = int(_clean_env("MYSQL_PORT", "3306") or "3306")
    mysql_db = _clean_env("MYSQL_DB", "club_connect") or "club_connect"
    if mysql_user or mysql_password or _clean_env("MYSQL_HOST"):
        return (
            URL.create(
                drivername="mysql+pymysql",
                username=mysql_user or "root",
                password=mysql_password,
                host=mysql_host,
                port=mysql_port,
                database=mysql_db,
            ),
            False,
            None,
            True,
            False,
        )
    return explicit or "mysql+pymysql://root:@127.0.0.1:3306/club_connect", False, None, False, False


def _resolve_upload_folder() -> str:
    if os.getenv("VERCEL"):
        return os.path.join(tempfile.gettempdir(), "club_connect_uploads")
    return os.path.abspath(
        os.path.join(BASE_DIR, os.getenv("UPLOAD_FOLDER", "uploads/certificates"))
    )


def _build_engine_options(
    db_url,
    url_ssl_enabled: bool = False,
    url_ssl_ca: str | None = None,
    uses_pooler: bool = False,
) -> dict:
    db_str = str(db_url)
    if (db_str.startswith("postgresql") and (uses_pooler or os.getenv("VERCEL"))) or (
        db_str.startswith("mysql") and os.getenv("VERCEL")
    ):
        options: dict = {"poolclass": NullPool}
    else:
        options = {
            "pool_pre_ping": True,
            "pool_recycle": 280,
        }
    if db_str.startswith("mysql"):
        connect_args: dict = {"connect_timeout": 10}
        ssl_ca = os.getenv("MYSQL_SSL_CA", "").strip() or (url_ssl_ca or "")
        ssl_env = os.getenv("MYSQL_SSL", "").strip().lower()
        ssl_enabled = url_ssl_enabled or (
            ssl_env in {"1", "true", "yes", "required", "require", "verify-ca", "verify-full"}
        )
        if ssl_ca:
            if "BEGIN CERTIFICATE" in ssl_ca:
                pem_text = ssl_ca.replace("\\n", "\n")
                connect_args["ssl"] = ssl.create_default_context(cadata=pem_text)
            else:
                connect_args["ssl"] = {"ca": ssl_ca}
        elif ssl_enabled:
            if ssl_env in {"verify-ca", "verify-full"}:
                connect_args["ssl"] = ssl.create_default_context()
            else:
                connect_args["ssl"] = {"check_hostname": False}
        options["connect_args"] = connect_args
    elif db_str.startswith("postgresql+pg8000"):
        connect_args = {"timeout": 15}
        ssl_ca = os.getenv("POSTGRES_SSL_CA", "").strip() or os.getenv("MYSQL_SSL_CA", "").strip() or (url_ssl_ca or "")
        ssl_env = (os.getenv("POSTGRES_SSL", "") or os.getenv("MYSQL_SSL", "")).strip().lower()
        is_managed_pg = ("supabase" in db_str) or ("neon.tech" in db_str)
        ssl_enabled = url_ssl_enabled or is_managed_pg or (
            ssl_env in {"1", "true", "yes", "required", "require", "verify-ca", "verify-full"}
        )
        if ssl_ca:
            if "BEGIN CERTIFICATE" in ssl_ca:
                pem_text = ssl_ca.replace("\\n", "\n")
                connect_args["ssl_context"] = ssl.create_default_context(cadata=pem_text)
            else:
                connect_args["ssl_context"] = ssl.create_default_context(cafile=ssl_ca)
        elif ssl_enabled:
            if ssl_env in {"verify-ca", "verify-full"}:
                connect_args["ssl_context"] = ssl.create_default_context()
            else:
                ctx = ssl.create_default_context()
                ctx.check_hostname = False
                ctx.verify_mode = ssl.CERT_NONE
                connect_args["ssl_context"] = ctx
        options["connect_args"] = connect_args
    return options


_DB_URI, _URL_SSL_ENABLED, _URL_SSL_CA, _DB_CONFIGURED, _USES_POOLER = _resolve_database_url()


class Config:
    ENV = os.getenv("FLASK_ENV", "production")
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-secret-key-in-production")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-only-change-jwt-secret-in-production")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=12)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=7)

    DATABASE_CONFIGURED = _DB_CONFIGURED
    SQLALCHEMY_DATABASE_URI = _DB_URI
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = _build_engine_options(
        SQLALCHEMY_DATABASE_URI, _URL_SSL_ENABLED, _URL_SSL_CA, _USES_POOLER
    )

    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "https://working-one-project.vercel.app,http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174",
        ).split(",")
        if origin.strip()
    ]
    ALLOW_VERCEL_PREVIEWS = parse_bool(_clean_env("ALLOW_VERCEL_PREVIEWS", "true"), default=True)
    AUTO_INIT_DB = parse_bool(
        _clean_env("AUTO_INIT_DB", "true" if os.getenv("VERCEL") else "false"),
        default=bool(os.getenv("VERCEL")),
    )

    UPLOAD_FOLDER = _resolve_upload_folder()
    MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH_MB", "5")) * 1024 * 1024
    ALLOWED_CERTIFICATE_EXTENSIONS = {"pdf", "jpg", "jpeg", "png"}

    # Outbound Email (SMTP)
    MAIL_SERVER = _clean_env("MAIL_SERVER", "")
    MAIL_PORT = int(_clean_env("MAIL_PORT", "587") or "587")
    MAIL_USE_TLS = parse_bool(_clean_env("MAIL_USE_TLS", "true"), default=True)
    MAIL_USE_SSL = parse_bool(_clean_env("MAIL_USE_SSL", "false"), default=False)
    MAIL_USERNAME = _clean_env("MAIL_USERNAME", "")
    MAIL_PASSWORD = os.getenv("MAIL_PASSWORD", "")
    MAIL_FROM = _clean_env("MAIL_FROM", "") or _clean_env("MAIL_DEFAULT_SENDER", "")
    MAIL_DEFAULT_SENDER = MAIL_FROM
    MAIL_TEST_MODE = parse_bool(_clean_env("MAIL_TEST_MODE", "false"), default=False)
    DEFAULT_COORDINATOR_EMAIL = _clean_env("DEFAULT_COORDINATOR_EMAIL", "")

    # Google Sign-In (OAuth 2.0 Web Client ID)
    GOOGLE_CLIENT_ID = _clean_env("GOOGLE_CLIENT_ID", "")

    PROPAGATE_EXCEPTIONS = False


class TestConfig(Config):
    TESTING = True
    AUTO_INIT_DB = False
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    SQLALCHEMY_ENGINE_OPTIONS = {}
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=1)
