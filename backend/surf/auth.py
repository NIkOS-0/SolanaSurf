import base64
import hashlib
import secrets
import time
from datetime import UTC, datetime
import base58
from fastapi import HTTPException
from nacl.signing import VerifyKey
from nacl.exceptions import BadSignatureError

from .passwords import DUMMY_HASH, verify_password

LOCKOUT_FAILURES, LOCKOUT_WINDOW_S = 5, 15 * 60
PASSWORD_PREFIX = "user:"


def iso(ts):
    return datetime.fromtimestamp(ts, UTC).isoformat() if ts is not None else None


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


class Auth:
    def __init__(self, store, domain, uri, clock=time.time):
        self.store, self.domain, self.uri, self.clock = store, domain, uri, clock

    def nonce(self, pubkey):
        now = self.clock()
        nonce = secrets.token_urlsafe(24)
        message = (
            f"{self.domain} wants you to sign in with your Solana account:\n{pubkey}\n\n"
            f"Sign in to Solana Surf. No transaction or spending permission.\n\n"
            f"URI: {self.uri}\nVersion: 1\nNonce: {nonce}\nIssued At: {iso(now)}\nExpiration Time: {iso(now + 300)}"
        )
        with self.store.transaction() as db:
            db.execute("DELETE FROM nonces WHERE expires < ?", (now,))
            if db.execute("SELECT count(*) FROM nonces WHERE pubkey=?", (pubkey,)).fetchone()[0] >= 5:
                raise HTTPException(429, "too_many_sign_in_attempts")
            db.execute("INSERT INTO nonces VALUES(?,?,?,?)", (nonce, pubkey, message, now + 300))
        return {"nonce": nonce, "message": message, "expires_at": iso(now + 300)}

    def verify(self, req):
        now = self.clock()
        with self.store.transaction() as db:
            row = db.execute(
                "SELECT * FROM nonces WHERE nonce=? AND pubkey=? AND expires>?", (req.nonce, req.pubkey, now)
            ).fetchone()
            if row is None:
                raise HTTPException(401, "invalid_or_expired_nonce")
            try:
                signature = base64.b64decode(req.signature, validate=True)
                VerifyKey(base58.b58decode(req.pubkey)).verify(row["message"].encode(), signature)
            except (ValueError, BadSignatureError):
                raise HTTPException(401, "invalid_signature") from None
            db.execute("DELETE FROM nonces WHERE nonce=?", (req.nonce,))
            token = secrets.token_urlsafe(32)
            expires = now + 7 * 86400
            db.execute("DELETE FROM sessions WHERE expires < ?", (now,))
            db.execute("INSERT INTO sessions VALUES(?,?,?)", (token_hash(token), req.pubkey, expires))
        return {"token": token, "expires_at": iso(expires), "pubkey": req.pubkey, "kind": "wallet"}

    def login(self, username, password):
        """Username/password sign-in. The account id is "user:<name>", so it never collides with a wallet key."""
        now, name = self.clock(), username.strip().lower()
        with self.store.transaction() as db:
            db.execute("DELETE FROM login_failures WHERE at < ?", (now - LOCKOUT_WINDOW_S,))
            fails = db.execute("SELECT count(*) FROM login_failures WHERE username=?", (name,)).fetchone()[0]
            if fails >= LOCKOUT_FAILURES:
                raise HTTPException(429, "too_many_sign_in_attempts")
            row = db.execute("SELECT password_hash FROM users WHERE username=?", (name,)).fetchone()
        ok = verify_password(password, row["password_hash"] if row else DUMMY_HASH) and row is not None
        if not ok:
            with self.store.transaction() as db:  # committed before raising: the context rolls back on exceptions
                db.execute("INSERT INTO login_failures VALUES(?,?)", (name, now))
            raise HTTPException(401, "invalid_credentials")
        with self.store.transaction() as db:
            db.execute("DELETE FROM login_failures WHERE username=?", (name,))
            token = secrets.token_urlsafe(32)
            expires = now + 7 * 86400
            db.execute("DELETE FROM sessions WHERE expires < ?", (now,))
            db.execute("INSERT INTO sessions VALUES(?,?,?)", (token_hash(token), PASSWORD_PREFIX + name, expires))
        return {"token": token, "expires_at": iso(expires), "pubkey": PASSWORD_PREFIX + name, "username": name,
                "kind": "password"}

    def owner(self, authorization):
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(401, "sign_in_required")
        rows = self.store.rows(
            "SELECT pubkey FROM sessions WHERE hash=? AND expires>?", (token_hash(authorization[7:]), self.clock())
        )
        if not rows:
            raise HTTPException(401, "session_expired")
        return rows[0]["pubkey"]
