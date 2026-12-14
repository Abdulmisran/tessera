"""Publish domain events to Redis; the Node WebSocket service (phase 3) fans them out."""
import json
import redis
from .config import REDIS_URL

_client = redis.Redis.from_url(REDIS_URL, decode_responses=True)
CHANNEL = "pm:events"


def publish(event_type: str, workspace_id: int, project_id: int | None = None, payload: dict | None = None,
            notify_user_ids: list[int] | None = None):
    msg = {
        "type": event_type,
        "workspace_id": workspace_id,
        "project_id": project_id,
        "payload": payload or {},
        "notify_user_ids": notify_user_ids or [],
    }
    try:
        _client.publish(CHANNEL, json.dumps(msg, default=str))
    except redis.RedisError:
        pass  # real-time is best-effort; the DB is the source of truth
