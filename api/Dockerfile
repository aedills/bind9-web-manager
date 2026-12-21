FROM python:3.9-slim

WORKDIR /app

COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY . /app/api

ENV PYTHONPATH=/app

CMD ["gunicorn", "-b", "0.0.0.0:5000", "api.app:create_app()"]
