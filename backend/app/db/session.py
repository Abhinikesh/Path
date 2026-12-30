from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Protocol
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import Settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)


def normalize_async_database_url(raw_url: str) -> str:
    """Ensure PostgreSQL URLs use the ``postgresql+asyncpg://`` SQLAlchemy driver."""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        return "postgresql+asyncpg://" + url.removeprefix("postgres://")
    if url.startswith("postgresql://"):
        return "postgresql+asyncpg://" + url.removeprefix("postgresql://")
    return url


class TransactionProvider(Protocol):
    """Minimal session/transaction provider implemented by ``DatabaseManager``."""

    @asynccontextmanager
    def user_session(
        self, user_id: UUID, role: str = "authenticated"
    ) -> AsyncIterator[AsyncSession]: ...


class DatabaseManager:
    """Async SQLAlchemy 2.x engine and connection pool manager for PostgreSQL.

    - Supports pooled connections with ``pool_pre_ping`` and configurable recycle.
    - Wraps multi-step operations in explicit transactions (commit/rollback).
    - Sets transaction-local Supabase RLS claims (``request.jwt.claims``) so
      PostgreSQL Row-Level Security remains effective as defense in depth.
    """

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._engine: AsyncEngine | None = None
        self._session_factory: async_sessionmaker[AsyncSession] | None = None

    @property
    def is_configured(self) -> bool:
        return self._settings.sql_database_configured

    def _ensure_engine(self) -> async_sessionmaker[AsyncSession]:
        if not self.is_configured or self._settings.database_url is None:
            raise AppError(
                status_code=503,
                code="database_not_configured",
                title="Database Unavailable",
                detail="DATABASE_URL is not configured on the backend server.",
            )
        if self._session_factory is None:
            async_url = normalize_async_database_url(self._settings.database_url.get_secret_value())
            self._engine = create_async_engine(
                async_url,
                pool_pre_ping=True,
                pool_size=self._settings.db_pool_size,
                max_overflow=self._settings.db_max_overflow,
                pool_recycle=self._settings.db_pool_recycle_seconds,
                connect_args={"timeout": self._settings.db_connect_timeout_seconds},
            )
            self._session_factory = async_sessionmaker(
                bind=self._engine,
                expire_on_commit=False,
                autoflush=False,
            )
        return self._session_factory

    @asynccontextmanager
    async def session(self) -> AsyncIterator[AsyncSession]:
        """Yield a transactional async SQLAlchemy session."""
        factory = self._ensure_engine()
        try:
            async with factory() as session:
                try:
                    yield session
                    await session.commit()
                except AppError:
                    await session.rollback()
                    raise
                except SQLAlchemyError as exc:
                    await session.rollback()
                    logger.error("Database transaction failed: %s", type(exc).__name__)
                    raise AppError(
                        status_code=503,
                        code="database_error",
                        title="Database Error",
                        detail="A database error occurred while processing the request.",
                    ) from exc
                except Exception:
                    await session.rollback()
                    raise
        except AppError:
            raise
        except (OSError, SQLAlchemyError) as exc:
            logger.error("Database connection unavailable: %s", type(exc).__name__)
            raise AppError(
                status_code=503,
                code="database_unavailable",
                title="Database Unavailable",
                detail="Unable to connect to the database. Please try again later.",
            ) from exc

    @asynccontextmanager
    async def user_session(
        self,
        user_id: UUID,
        role: str = "authenticated",
    ) -> AsyncIterator[AsyncSession]:
        """Yield a transaction scoped to ``auth.uid()`` via local JWT claims.

        NOTE: Explicit ``WHERE user_id = :user_id`` filters are still enforced in every
        repository query for defense in depth alongside PostgreSQL RLS policies.
        """
        claims = json.dumps({"sub": str(user_id), "role": role})
        async with self.session() as session:
            await session.execute(
                text("select set_config('request.jwt.claims', :claims, true)"),
                {"claims": claims},
            )
            yield session

    async def dispose(self) -> None:
        if self._engine is not None:
            await self._engine.dispose()
            self._engine = None
            self._session_factory = None
