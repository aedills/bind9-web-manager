FROM python:3.9-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends bind9-utils && rm -rf /var/lib/apt/lists/* && mkdir -p /var/cache/bind

COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY . /app/api

ENV PYTHONPATH=/app

CMD ["gunicorn", "-b", "0.0.0.0:5000", "api.app:create_app()"]
