"""Windows host yönetimi — yalnızca admin JWT / API_KEY.

Oturum listesi, bağlantı kesme, oturum kapatma, yeniden başlatma,
yerel şifre, kurulu programlar, performans, Windows servisleri.
Yıkıcı işlemler confirm=true ister. Parola loglanmaz.
"""

from __future__ import annotations

import logging
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from pydantic import BaseModel, Field

from app.clients.windows_host import (
    HostAdminError,
    disconnect_session,
    is_api_self_service,
    is_critical_os_service,
    list_installed_programs,
    list_local_users,
    list_sessions,
    list_windows_services,
    logoff_session,
    performance_snapshot,
    restart_server,
    restart_windows_service,
    schedule_api_self_service_action,
    set_local_password,
    start_windows_service,
    status as host_status,
    stop_windows_service,
)
from app.middleware.host_admin import require_host_admin

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/host", tags=["host-admin"])


class ConfirmBody(BaseModel):
    confirm: bool = Field(False, description="Yıkıcı işlem için true zorunlu")


class RestartBody(BaseModel):
    confirm: bool = Field(False, description="true olmadan yeniden başlatılmaz")
    delay_sec: int = Field(15, ge=5, le=120)


class PasswordBody(BaseModel):
    new_password: str = Field(..., min_length=1, max_length=256)
    confirm: bool = Field(False, description="true olmadan şifre değişmez")


class ServiceActionBody(BaseModel):
    confirm: bool = Field(False, description="stop/restart için true zorunlu")
    confirm_critical: bool = Field(
        False, description="Kritik OS servisi için ek onay"
    )
    delay_sec: int = Field(3, ge=2, le=30)


def _raise_host(exc: HostAdminError) -> None:
    raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


def _need_confirm(body: ConfirmBody, action: str) -> None:
    if not body.confirm:
        raise HTTPException(
            status_code=400,
            detail=f"{action} için istek gövdesinde confirm=true gerekli.",
        )


@router.get("/status")
async def get_host_status(identity: dict = Depends(require_host_admin)) -> dict[str, Any]:
    out = host_status()
    out["actor"] = identity.get("sub")
    return out


@router.get("/sessions")
async def get_sessions(_: dict = Depends(require_host_admin)) -> dict[str, Any]:
    try:
        return list_sessions()
    except HostAdminError as e:
        _raise_host(e)
        raise


@router.post("/sessions/{session_id}/disconnect")
async def post_disconnect(
    session_id: int,
    body: ConfirmBody,
    identity: dict = Depends(require_host_admin),
) -> dict[str, Any]:
    _need_confirm(body, "Oturum kesme")
    try:
        result = disconnect_session(session_id)
        logger.info(
            "host_admin disconnect session_id=%s actor=%s",
            session_id,
            identity.get("sub"),
        )
        return result
    except HostAdminError as e:
        _raise_host(e)
        raise


@router.post("/sessions/{session_id}/logoff")
async def post_logoff(
    session_id: int,
    body: ConfirmBody,
    identity: dict = Depends(require_host_admin),
) -> dict[str, Any]:
    _need_confirm(body, "Oturum kapatma")
    try:
        result = logoff_session(session_id)
        logger.info(
            "host_admin logoff session_id=%s actor=%s",
            session_id,
            identity.get("sub"),
        )
        return result
    except HostAdminError as e:
        _raise_host(e)
        raise


@router.post("/restart")
async def post_restart(
    body: RestartBody,
    identity: dict = Depends(require_host_admin),
) -> dict[str, Any]:
    if not body.confirm:
        raise HTTPException(
            status_code=400,
            detail="Yeniden başlatma için istek gövdesinde confirm=true gerekli.",
        )
    try:
        result = restart_server(delay_sec=body.delay_sec)
        logger.warning(
            "host_admin restart delay_sec=%s actor=%s",
            body.delay_sec,
            identity.get("sub"),
        )
        return result
    except HostAdminError as e:
        _raise_host(e)
        raise


@router.get("/users")
async def get_local_users(_: dict = Depends(require_host_admin)) -> dict[str, Any]:
    try:
        return list_local_users()
    except HostAdminError as e:
        _raise_host(e)
        raise


@router.post("/users/{username}/password")
async def post_password(
    body: PasswordBody,
    username: str = Path(..., min_length=1, max_length=80),
    identity: dict = Depends(require_host_admin),
) -> dict[str, Any]:
    if not body.confirm:
        raise HTTPException(
            status_code=400,
            detail="Şifre değişimi için istek gövdesinde confirm=true gerekli.",
        )
    try:
        result = set_local_password(username, body.new_password)
        logger.info(
            "host_admin password user=%s actor=%s",
            result.get("username"),
            identity.get("sub"),
        )
        return result
    except HostAdminError as e:
        _raise_host(e)
        raise


@router.get("/programs")
async def get_programs(_: dict = Depends(require_host_admin)) -> dict[str, Any]:
    try:
        return list_installed_programs()
    except HostAdminError as e:
        _raise_host(e)
        raise


@router.get("/performance")
async def get_performance(
    top: Optional[int] = Query(12, ge=0, le=50),
    _: dict = Depends(require_host_admin),
) -> dict[str, Any]:
    try:
        return performance_snapshot(top=int(top or 0))
    except HostAdminError as e:
        _raise_host(e)
        raise


@router.get("/services")
async def get_services(_: dict = Depends(require_host_admin)) -> dict[str, Any]:
    try:
        return list_windows_services()
    except HostAdminError as e:
        _raise_host(e)
        raise


def _service_mutate_guards(name: str, body: ServiceActionBody, action: str) -> None:
    if action in ("stop", "restart") and not body.confirm:
        raise HTTPException(
            status_code=400,
            detail=f"Servis {action} için istek gövdesinde confirm=true gerekli.",
        )
    if action in ("stop", "restart") and is_critical_os_service(name) and not body.confirm_critical:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Kritik OS servisi '{name}' için confirm_critical=true gerekli."
            ),
        )


@router.post("/services/{service_name}/start")
async def post_service_start(
    service_name: str = Path(..., min_length=1, max_length=256),
    identity: dict = Depends(require_host_admin),
) -> dict[str, Any]:
    try:
        result = start_windows_service(service_name)
        logger.info(
            "host_admin service start name=%s actor=%s",
            service_name,
            identity.get("sub"),
        )
        return result
    except HostAdminError as e:
        _raise_host(e)
        raise


@router.post("/services/{service_name}/stop")
async def post_service_stop(
    body: ServiceActionBody,
    service_name: str = Path(..., min_length=1, max_length=256),
    identity: dict = Depends(require_host_admin),
) -> dict[str, Any]:
    _service_mutate_guards(service_name, body, "stop")
    try:
        if is_api_self_service(service_name):
            result = schedule_api_self_service_action(
                service_name, "stop", delay_sec=body.delay_sec
            )
        else:
            result = stop_windows_service(
                service_name, confirm_critical=body.confirm_critical
            )
        logger.warning(
            "host_admin service stop name=%s actor=%s scheduled=%s",
            service_name,
            identity.get("sub"),
            bool(result.get("scheduled")),
        )
        return result
    except HostAdminError as e:
        _raise_host(e)
        raise


@router.post("/services/{service_name}/restart")
async def post_service_restart(
    body: ServiceActionBody,
    service_name: str = Path(..., min_length=1, max_length=256),
    identity: dict = Depends(require_host_admin),
) -> dict[str, Any]:
    _service_mutate_guards(service_name, body, "restart")
    try:
        if is_api_self_service(service_name):
            result = schedule_api_self_service_action(
                service_name, "restart", delay_sec=body.delay_sec
            )
        else:
            result = restart_windows_service(
                service_name, confirm_critical=body.confirm_critical
            )
        logger.warning(
            "host_admin service restart name=%s actor=%s scheduled=%s",
            service_name,
            identity.get("sub"),
            bool(result.get("scheduled")),
        )
        return result
    except HostAdminError as e:
        _raise_host(e)
        raise
