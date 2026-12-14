from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sol_core.dsl.models import Query
import base58


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class NonceIn(Strict):
    pubkey: str = Field(min_length=32, max_length=44)

    @field_validator("pubkey")
    @classmethod
    def public_key(cls, value):
        try:
            if len(base58.b58decode(value)) != 32:
                raise ValueError()
        except ValueError:
            raise ValueError("Expected a Base58 Solana public key") from None
        return value


class LoginIn(Strict):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class VerifyIn(NonceIn):
    nonce: str = Field(min_length=16, max_length=128)
    signature: str = Field(max_length=200)


class AgentIn(Strict):
    name: str = Field(min_length=1, max_length=80)
    query: Query
    interval_min: Literal[5, 15, 60] = 15
    cooldown_min: int = Field(default=30, ge=1, le=10080, strict=True)

    @field_validator("name")
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError("Name cannot be blank")
        return value.strip()


class AgentPatch(Strict):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    query: Query | None = None
    interval_min: Literal[5, 15, 60] | None = None
    cooldown_min: int | None = Field(default=None, ge=1, le=10080, strict=True)
    active: bool | None = None
    push_enabled: bool | None = None


class DeviceIn(Strict):
    expo_token: str = Field(pattern=r"^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$", max_length=256)
