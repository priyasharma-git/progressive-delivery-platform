FROM python:3.12-alpine
ARG RELEASE_VERSION=unknown
ENV RELEASE_VERSION=${RELEASE_VERSION}
WORKDIR /app
COPY server.py .
EXPOSE 80
CMD ["python", "server.py"]
