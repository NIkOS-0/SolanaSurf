"""Durable Expo ticket/receipt delivery queue with bounded retry and token cleanup."""

import json
import time
import httpx

EXPO_URL = "https://exp.host/--/api/v2/push"


class Push:
    def __init__(self, store, access_token="", clock=time.time, client=None):
        self.store, self.clock = store, clock
        headers = {"Authorization": f"Bearer {access_token}"} if access_token else {}
        self.client = client or httpx.Client(timeout=15, headers=headers)

    def drop_token(self, token):
        with self.store.transaction() as db:
            db.execute("DELETE FROM devices WHERE token=?", (token,))
            db.execute("UPDATE deliveries SET state='expired' WHERE token=?", (token,))

    def tick(self):
        rows = self.store.rows(
            "SELECT d.*, n.payload, n.owner FROM deliveries d JOIN notifications n "
            "ON n.id=d.notification_id WHERE d.state IN ('pending','ticket') AND d.next_try<=? "
            "ORDER BY d.next_try LIMIT 100",
            (self.clock(),),
        )
        for row in rows:
            # Device ownership may change between account switch and queue delivery.
            if not self.store.rows("SELECT 1 FROM devices WHERE token=? AND owner=?", (row["token"], row["owner"])):
                self.update(row["id"], "cancelled")
                continue
            try:
                if row["state"] == "ticket":
                    response = self.client.post(EXPO_URL + "/getReceipts", json={"ids": [row["ticket"]]})
                    response.raise_for_status()
                    receipt = response.json()["data"].get(row["ticket"])
                    if receipt is None:
                        self.retry(row, "ticket", 15 * 60)
                    elif receipt["status"] == "ok":
                        self.update(row["id"], "delivered")
                    elif receipt.get("details", {}).get("error") == "DeviceNotRegistered":
                        self.drop_token(row["token"])
                    else:
                        self.update(row["id"], "failed")
                    continue
                # Persist the claim before sending. A crash after Expo accepts the request must
                # not replay it. The inbox remains authoritative if acceptance is ambiguous.
                with self.store.transaction() as db:
                    claimed = db.execute(
                        "UPDATE deliveries SET state='sending' WHERE id=? AND state='pending'", (row["id"],)
                    ).rowcount
                if not claimed:
                    continue
                payload = json.loads(row["payload"])
                similarity = payload["similarity"]
                body = (
                    f"New pattern match — {similarity:.0%} similarity."
                    if similarity is not None
                    else "New conditions match."
                )
                response = self.client.post(
                    EXPO_URL + "/send",
                    json={
                        "to": row["token"],
                        "title": f"{payload['agent_name']}: {payload['symbol']}",
                        "body": body + " via CoinGecko",
                        "sound": "default",
                        "channelId": "matches",
                        "data": {
                            k: payload[k]
                            for k in (
                                "notification_id",
                                "agent_id",
                                "pool_address",
                                "symbol",
                                "similarity",
                                "source",
                                "timeframe",
                            )
                        },
                    },
                )
                response.raise_for_status()
                ticket = response.json()["data"]
                if isinstance(ticket, list):
                    ticket = ticket[0]
                if ticket["status"] == "ok":
                    with self.store.transaction() as db:
                        db.execute(
                            "UPDATE deliveries SET state='ticket',ticket=?,next_try=?,attempts=0 WHERE id=? AND state='sending'",
                            (ticket["id"], self.clock() + 15 * 60, row["id"]),
                        )
                elif ticket.get("details", {}).get("error") == "DeviceNotRegistered":
                    self.drop_token(row["token"])
                else:
                    self.retry(row, "pending")
            except (httpx.ConnectError, httpx.ConnectTimeout, httpx.HTTPStatusError):
                self.retry(row, row["state"])
            except (httpx.HTTPError, KeyError, ValueError, TypeError, IndexError):
                if row["state"] == "ticket":
                    self.retry(row, "ticket")
                else:
                    self.update(row["id"], "unconfirmed")

    def update(self, delivery_id, state):
        with self.store.transaction() as db:
            db.execute("UPDATE deliveries SET state=? WHERE id=? AND state<>'cancelled'", (state, delivery_id))

    def retry(self, row, state, delay=None):
        attempts = row["attempts"] + 1
        with self.store.transaction() as db:
            db.execute(
                "UPDATE deliveries SET state=?,attempts=?,next_try=? WHERE id=? AND state<>'cancelled'",
                (
                    "failed" if attempts >= (90 if state == "ticket" else 10) else state,
                    attempts,
                    self.clock() + (delay or min(3600, 2**attempts * 15)),
                    row["id"],
                ),
            )
