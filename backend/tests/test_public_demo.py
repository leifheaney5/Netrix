"""Isolation and permissions for the synthetic public demo."""

from __future__ import annotations

from typing import Any

import pytest
from pydantic import ValidationError
from sqlalchemy import select

from observenet.api.app import bootstrap, create_app
from observenet.auth import service
from observenet.core.config import get_config
from observenet.core.db import session_scope
from observenet.models import DataSource, Session, User
from tests.conftest import ADMIN_PASSWORD, _client


@pytest.mark.parametrize(
    "config",
    [
        {"demo_mode": "false"},
        {"admin_password": "a-password-that-is-not-used"},
        {"bootstrap_agent_token": "unused-token"},
        {"alert_webhook_url": "https://example.net/webhook"},
        {"otel_exporter_otlp_endpoint": "https://example.net/otlp"},
        {"neo4j_uri": "bolt://example.net"},
    ],
)
def test_config_rejects_unsafe_public_demo(set_config: Any, config: dict[str, str]) -> None:
    set_config(**({"demo_mode": "true", "public_demo_mode": "true"} | config))
    with pytest.raises(ValidationError):
        get_config()


async def test_public_demo_is_read_only(set_config: Any) -> None:
    set_config(demo_mode="true", public_demo_mode="true")
    await bootstrap()
    await bootstrap()  # a restart must preserve the same guest account
    async with _client(create_app()) as client:
        meta = (await client.get("/api/v1/meta")).json()
        assert meta["public_demo_mode"] is True
        assert meta["setup_required"] is False
        assert (await client.get("/api/v1/status")).status_code == 401
        response = await client.post("/api/v1/auth/demo")
        assert response.status_code == 200
        body = response.json()
        assert body["user"]["role"] == "viewer"
        client.headers["x-csrf-token"] = body["csrf_token"]
        assert (await client.get("/api/v1/status")).status_code == 200
        assert (await client.get("/api/v1/users")).status_code == 403
        for path in (
            "/api/v1/auth/login",
            "/api/v1/auth/password",
            "/api/v1/users",
            "/api/v1/ingest/agent",
            "/api/v1/demo/fix",
        ):
            assert (await client.post(path, json={})).status_code == 403
        async with session_scope() as db:
            users = list((await db.execute(select(User))).scalars())
            sessions = list((await db.execute(select(Session))).scalars())
            assert len(users) == 1 and users[0].username == service.PUBLIC_DEMO_USERNAME
            assert len(sessions) == 1 and sessions[0].ip is None and sessions[0].user_agent is None
        assert (await client.post("/api/v1/auth/logout")).status_code == 204
        assert (await client.get("/api/v1/status")).status_code == 401


async def test_public_demo_refuses_existing_real_source(set_config: Any) -> None:
    async with session_scope() as db:
        db.add(DataSource(kind="linux_agent", name="private source", is_demo=False))
    set_config(demo_mode="true", public_demo_mode="true")
    with pytest.raises(RuntimeError, match="synthetic-only"):
        await bootstrap()


async def test_public_demo_refuses_existing_account(set_config: Any) -> None:
    async with session_scope() as db:
        await service.create_user(db, username="admin", password=ADMIN_PASSWORD, role="admin")
    set_config(demo_mode="true", public_demo_mode="true")
    with pytest.raises(RuntimeError, match="existing accounts"):
        await bootstrap()
