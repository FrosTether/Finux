FROM python:3.12-alpine
WORKDIR /app
COPY index.html /app/index.html
COPY research /app/research
USER 65534:65534
CMD ["python","-m","http.server","8080","--directory","/app"]
