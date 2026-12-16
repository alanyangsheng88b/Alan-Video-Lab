# CPU worker only. The operator mounts vetted TripoSR code and the checkpoint read-only.
FROM python:3.12-slim
WORKDIR /srv/alan
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    ALAN_TOKEN_FILE=/run/secrets/alan-token ALAN_JOB_ROOT=/tmp/alan-reconstruction-v3 \
    ALAN_TRIPOSR_WEIGHTS=/weights/model.ckpt \
    ALAN_PROVIDER_PYTHON=/usr/local/bin/python ALAN_PROVIDER=/provider/bin/triposr_cpu.py
COPY requirements.txt .
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 libstdc++6 \
 && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.8.0+cpu torchvision==0.23.0+cpu \
 && pip install --no-cache-dir -r requirements.txt trimesh==4.6.13 xatlas==0.0.11 transformers==4.41.2 \
    einops==0.8.1 omegaconf==2.3.0 imageio==2.37.0 scikit-image==0.25.2 numpy==2.5.5 scipy==1.18.1 onnxruntime==1.23.2
COPY assets.py guard.py worker.py studio.py providers.py result_store.py ./
USER 10001:10001
EXPOSE 8080
CMD ["python", "-m", "uvicorn", "worker:application", "--factory", "--workers", "1", "--no-access-log", "--no-proxy-headers", "--limit-concurrency", "12", "--host", "0.0.0.0", "--port", "8080"]
