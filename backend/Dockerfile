FROM python:3.12-slim-bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
RUN python -m venv /opt/venv
WORKDIR /build
COPY requirements-core.txt pyproject.toml ./
COPY surf/ surf/
RUN /opt/venv/bin/pip install --no-cache-dir -r requirements-core.txt .

FROM python:3.12-slim-bookworm
ENV PATH="/opt/venv/bin:${PATH}" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 \
    PORT=8000 CACHE_PATH=/data/scope_cache.sqlite SURF_DB=/data/surf.sqlite
COPY --from=build /opt/venv /opt/venv
RUN groupadd --gid 10001 surf && useradd --uid 10001 --gid surf --no-create-home surf \
    && install -d -o surf -g surf /data
USER surf
WORKDIR /data
EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn surf.app:create_app --factory --host 0.0.0.0 --port \"$PORT\" --workers 1"]
