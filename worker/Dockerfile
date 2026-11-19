# Aitherly Blueprint analysis worker (Render background worker). Build context: the repository root.
# Python 3.12: the vendored rea-video uses 3.12 f-string syntax (it does not run on 3.11 despite its pyproject).
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 REA_VIDEO_HOME=/var/cache/rea
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz0b libfontconfig1 \
      fonts-dejavu-core ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY worker/requirements.txt worker/requirements.txt
RUN pip install -r worker/requirements.txt
COPY vendor/ vendor/
RUN pip install "./vendor/rea-video[ocr,asr]" ./vendor/rea-toon && pip uninstall -y opencv-python >/dev/null 2>&1; pip install --force-reinstall --no-deps opencv-python-headless
COPY worker/ worker/
# Warm the local speech-recognition and OCR models into the image (no download on the first job).
RUN cd /tmp && ffmpeg -v error -f lavfi -i "color=c=black:s=320x240:d=62:r=10" -f lavfi -i "sine=frequency=300:duration=62" -shortest -c:v libx264 -c:a aac warm.mp4 \
    && (rea-video decompose warm.mp4 -o warm --no-stems --no-vlm --lang en --workers 1 >/dev/null 2>&1 || true) && rm -rf /tmp/warm /tmp/warm.mp4
RUN useradd -m -u 10001 bp && mkdir -p /var/cache/rea && chown -R bp /app /var/cache/rea
USER bp
WORKDIR /app/worker
CMD ["python", "-m", "pipeline.main"]
