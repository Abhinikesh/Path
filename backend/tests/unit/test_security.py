from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import uuid4

import jwt
import pytest
from pydantic import SecretStr

from app.core.config import Settings
from app.core.errors import AppError
from app.core.security import decode_supabase_jwt


def test_cors_rejects_wildcard() -> None:
    with pytest.raises(ValueError, match="Wildcard"):
        Settings(cors_origins="*")


def test_jwt_fails_closed_when_unconfigured() -> None:
    settings = Settings(environment="test")
    with pytest.raises(AppError) as exc_info:
        decode_supabase_jwt("anything.at.all", settings)
    assert exc_info.value.status_code == 503
    assert exc_info.value.code == "auth_not_configured"


def test_jwt_decodes_valid_hs256_token() -> None:
    secret = "test-secret-with-at-least-thirty-two-bytes!"
    user_id = uuid4()
    token = jwt.encode(
        {
            "sub": str(user_id),
            "email": "user@example.com",
            "role": "authenticated",
            "aud": "authenticated",
            "exp": datetime.now(UTC) + timedelta(minutes=5),
        },
        secret,
        algorithm="HS256",
    )
    settings = Settings(environment="test", supabase_jwt_secret=SecretStr(secret))

    user = decode_supabase_jwt(token, settings)

    assert user.user_id == user_id
    assert user.email == "user@example.com"
    assert user.role == "authenticated"


def test_jwt_rejects_expired_token() -> None:
    secret = "test-secret-with-at-least-thirty-two-bytes!"
    token = jwt.encode(
        {
            "sub": str(uuid4()),
            "aud": "authenticated",
            "exp": datetime.now(UTC) - timedelta(minutes=1),
        },
        secret,
        algorithm="HS256",
    )
    settings = Settings(environment="test", supabase_jwt_secret=SecretStr(secret))

    with pytest.raises(AppError) as exc_info:
        decode_supabase_jwt(token, settings)
    assert exc_info.value.status_code == 401
    assert exc_info.value.code == "token_expired"
