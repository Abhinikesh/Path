from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated, Any
from uuid import UUID

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

from app.core.config import Settings, get_settings
from app.core.errors import AppError

_bearer_scheme = HTTPBearer(auto_error=False)
_jwks_clients: dict[str, PyJWKClient] = {}


@dataclass(frozen=True, slots=True)
class AuthenticatedUser:
    """Verified user identity extracted exclusively from a signed Supabase JWT."""

    user_id: UUID
    email: str | None
    role: str
    display_name: str | None = None
    avatar_url: str | None = None


def _get_jwks_client(jwks_url: str) -> PyJWKClient:
    client = _jwks_clients.get(jwks_url)
    if client is None:
        client = PyJWKClient(jwks_url, cache_keys=True)
        _jwks_clients[jwks_url] = client
    return client


def decode_supabase_jwt(token: str, settings: Settings) -> AuthenticatedUser:
    """Verify a Supabase bearer token and return the authenticated user identity.

    Always fails closed: never accepts unsigned tokens or client-supplied user IDs.
    """
    if not settings.auth_configured:
        raise AppError(
            status_code=503,
            code="auth_not_configured",
            title="Authentication Unavailable",
            detail="Server authentication verification is not configured.",
        )

    issuer = settings.resolved_jwt_issuer
    decode_kwargs: dict[str, Any] = {
        "audience": settings.supabase_jwt_audience,
        "options": {"require": ["sub", "exp"]},
    }
    if issuer is not None:
        decode_kwargs["issuer"] = issuer

    try:
        if settings.supabase_jwt_secret is not None:
            payload: dict[str, Any] = jwt.decode(
                token,
                settings.supabase_jwt_secret.get_secret_value(),
                algorithms=["HS256"],
                **decode_kwargs,
            )
        elif settings.supabase_jwks_url:
            signing_key = _get_jwks_client(settings.supabase_jwks_url).get_signing_key_from_jwt(
                token
            )
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=["RS256", "ES256"],
                **decode_kwargs,
            )
        else:
            raise AppError(
                status_code=503,
                code="auth_not_configured",
                title="Authentication Unavailable",
                detail="Server authentication verification is not configured.",
            )
    except AppError:
        raise
    except jwt.ExpiredSignatureError as exc:
        raise AppError(
            status_code=401,
            code="token_expired",
            title="Unauthorized",
            detail="Authentication token has expired.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise AppError(
            status_code=401,
            code="invalid_token",
            title="Unauthorized",
            detail="Authentication token is invalid.",
        ) from exc

    sub = payload.get("sub")
    if not isinstance(sub, str):
        raise AppError(
            status_code=401,
            code="invalid_subject",
            title="Unauthorized",
            detail="Authentication token is missing a valid subject claim.",
        )
    try:
        user_id = UUID(sub)
    except ValueError as exc:
        raise AppError(
            status_code=401,
            code="invalid_subject",
            title="Unauthorized",
            detail="Authentication token subject must be a valid UUID.",
        ) from exc

    email = payload.get("email")
    role = payload.get("role")
    user_metadata = payload.get("user_metadata")
    display_name: str | None = None
    avatar_url: str | None = None
    if isinstance(user_metadata, dict):
        raw_name = user_metadata.get("full_name") or user_metadata.get("name")
        raw_avatar = user_metadata.get("avatar_url") or user_metadata.get("picture")
        display_name = raw_name if isinstance(raw_name, str) and raw_name.strip() else None
        avatar_url = raw_avatar if isinstance(raw_avatar, str) and raw_avatar.strip() else None

    return AuthenticatedUser(
        user_id=user_id,
        email=email if isinstance(email, str) else None,
        role=role if isinstance(role, str) else "authenticated",
        display_name=display_name,
        avatar_url=avatar_url,
    )


async def require_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AuthenticatedUser:
    """FastAPI dependency enforcing verified bearer authentication on protected routes."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppError(
            status_code=401,
            code="missing_token",
            title="Unauthorized",
            detail="A valid Bearer authentication token is required.",
        )
    return decode_supabase_jwt(credentials.credentials, settings)
