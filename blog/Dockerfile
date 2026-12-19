# The blog service: Python standard library and SQLite, nothing to install.
FROM python:3.15-alpine
WORKDIR /app
COPY app.py page.html ./
COPY posts/ posts/
# A new named volume mounted on /data inherits this ownership.
RUN mkdir /data && chown 1000:1000 /data
USER 1000
EXPOSE 8000
CMD ["python", "-u", "app.py"]
