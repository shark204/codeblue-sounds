FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    OMP_NUM_THREADS=2 \
    MKL_NUM_THREADS=2 \
    ORT_LOG_SEVERITY_LEVEL=3

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
    torch torchvision && \
    pip install --no-cache-dir \
    fastapi \
    "uvicorn[standard]" \
    python-multipart \
    pillow \
    numpy \
    scipy \
    timm \
    opencv-python-headless \
    pymupdf \
    rapidocr-onnxruntime \
    onnxruntime

COPY modal_app.py waveform_metrics.py av_block_detector.py lead_layout.py onnx_v2_engine.py onnx_v4_specialist_adapter.py cloudrun_app.py ./

EXPOSE 8080
CMD ["sh", "-c", "uvicorn cloudrun_app:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]
