"""Sliding one-minute windows for Surf's single API worker."""

from collections import OrderedDict, deque
from math import ceil
from threading import Lock

from fastapi import HTTPException


class RequestLimit:
    def __init__(self, per_minute, clock):
        self.limit = per_minute
        self.clock = clock
        self.windows = OrderedDict()
        self.lock = Lock()

    def check(self, key):
        with self.lock:
            now = self.clock()
            cutoff = now - 60
            # Keys are ordered by last accepted request. Drop idle clients without a timer.
            while self.windows and next(iter(self.windows.values()))[-1] <= cutoff:
                self.windows.popitem(last=False)
            window = self.windows.setdefault(key, deque())
            while window and window[0] <= cutoff:
                window.popleft()
            if len(window) >= self.limit:
                raise HTTPException(
                    429, "rate_limit_exceeded", headers={"Retry-After": str(ceil(window[0] + 60 - now))}
                )
            window.append(now)
            self.windows.move_to_end(key)
