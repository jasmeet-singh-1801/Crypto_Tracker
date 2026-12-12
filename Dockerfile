FROM node:24-slim AS website
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts eslint.config.js index.html ./
COPY public public
COPY src src
# The tests, which the type check includes, read ml/parity.json.
COPY ml/parity.json ml/
ENV VITE_API=/api
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY ml/requirements.txt ml/
COPY server/requirements.txt server/
RUN pip install --no-cache-dir -r server/requirements.txt
COPY ml ml
COPY server server
COPY --from=website /app/dist dist
# A new volume takes over the owner of this folder, so the user without root rights can write to it.
RUN useradd --create-home app && mkdir /data && chown app /data
USER app
ENV DATABASE=/data/crypto.db BACKUP_DIR=/backups ML_CACHE=/data/cache PYTHONUNBUFFERED=1
EXPOSE 8000
CMD ["uvicorn", "server.app:app", "--host", "0.0.0.0", "--port", "8000"]
