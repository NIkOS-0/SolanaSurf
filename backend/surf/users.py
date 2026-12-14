"""Operator CLI for username/password accounts (there is no public sign-up).

  python -m surf.users add <username>      # asks for the password twice (or reads one line from stdin)
  python -m surf.users list
  python -m surf.users remove <username>
In the container: docker exec -it surf-api python -m surf.users add tester
"""

import argparse
import getpass
import os
import re
import sys
import time
from pathlib import Path

from .passwords import hash_password
from .store import Store

USERNAME = re.compile(r"^[a-z0-9_.-]{3,32}$")


def normalize(username: str) -> str:
    return username.strip().lower()


def add_user(store: Store, username: str, password: str, clock=time.time) -> str:
    name = normalize(username)
    if not USERNAME.match(name):
        raise ValueError("username must be 3-32 characters: a-z, 0-9, '_', '.', '-'")
    if not 8 <= len(password) <= 128:
        raise ValueError("password must be 8-128 characters")
    with store.transaction() as db:
        db.execute(
            "INSERT INTO users(username, password_hash, created) VALUES(?,?,?) "
            "ON CONFLICT(username) DO UPDATE SET password_hash=excluded.password_hash",
            (name, hash_password(password), clock()),
        )
        db.execute("DELETE FROM login_failures WHERE username=?", (name,))
    return name


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(prog="python -m surf.users")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("add").add_argument("username")
    sub.add_parser("remove").add_argument("username")
    sub.add_parser("list")
    a = ap.parse_args(argv)
    store = Store(Path(os.getenv("SURF_DB", "./surf.sqlite")))
    if a.cmd == "add":
        if sys.stdin.isatty():
            pw = getpass.getpass("Password: ")
            if pw != getpass.getpass("Repeat: "):
                raise SystemExit("passwords do not match")
        else:
            pw = sys.stdin.readline().rstrip("\n")
        try:
            print("saved", add_user(store, a.username, pw))
        except ValueError as e:
            raise SystemExit(str(e)) from None
    elif a.cmd == "remove":
        name = normalize(a.username)
        with store.transaction() as db:
            db.execute("DELETE FROM users WHERE username=?", (name,))
            db.execute("DELETE FROM sessions WHERE pubkey=?", ("user:" + name,))
        print("removed", name)
    else:
        for r in store.rows("SELECT username, created FROM users ORDER BY username"):
            print(r["username"], time.strftime("%Y-%m-%d %H:%M", time.gmtime(r["created"])))


if __name__ == "__main__":
    main()
