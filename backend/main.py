"""Backend do formulário do Espaço VivênciaPsico."""

from __future__ import annotations

from collections import defaultdict, deque
from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from html import escape
import logging
import os
from pathlib import Path
import re
import smtplib
import ssl
import time
from typing import Optional
import urllib.parse

from dotenv import load_dotenv
from fastapi import FastAPI, Form, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, ValidationError, field_validator


BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = BASE_DIR.parent / "public"
load_dotenv(BASE_DIR / ".env")

APP_ENV = os.getenv("APP_ENV", "development").lower()
IS_PRODUCTION = APP_ENV == "production"
SITE_URL = os.getenv("SITE_URL", "http://localhost:8000").rstrip("/")
ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv("FRONTEND_URL", "http://localhost:8000").split(",")
    if origin.strip()
]

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("vivencia-psico")

app = FastAPI(
    title="Espaço VivênciaPsico API",
    description="API do formulário de solicitação de contato",
    version="2.0.0",
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Accept", "Content-Type"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if IS_PRODUCTION:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


class ContactForm(BaseModel):
    nome: str
    email: str
    telefone: str
    modalidade: str
    assunto: str = "agendamento"
    mensagem: str = ""
    consent: bool
    website: str = ""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    @field_validator("nome")
    @classmethod
    def validate_nome(cls, value: str) -> str:
        if not 2 <= len(value) <= 100:
            raise ValueError("Nome deve ter entre 2 e 100 caracteres")
        return value

    @field_validator("telefone")
    @classmethod
    def validate_telefone(cls, value: str) -> str:
        digits = re.sub(r"\D", "", value)
        if not 10 <= len(digits) <= 13:
            raise ValueError("Telefone inválido")
        return value

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        if len(value) > 254 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("E-mail inválido")
        return value

    @field_validator("modalidade")
    @classmethod
    def validate_modalidade(cls, value: str) -> str:
        if value not in {"presencial", "online"}:
            raise ValueError("Modalidade inválida")
        return value

    @field_validator("assunto")
    @classmethod
    def validate_assunto(cls, value: str) -> str:
        if value != "agendamento":
            raise ValueError("Assunto inválido")
        return value

    @field_validator("mensagem")
    @classmethod
    def validate_mensagem(cls, value: str) -> str:
        if len(value) > 300:
            raise ValueError("Preferência de horário deve ter no máximo 300 caracteres")
        return value

    @field_validator("consent")
    @classmethod
    def validate_consent(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError("É necessário autorizar o contato")
        return value


class ContactResponse(BaseModel):
    success: bool
    message: str
    data: Optional[dict] = None
    whatsapp_url: Optional[str] = None


SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
TO_EMAIL = os.getenv("TO_EMAIL", SMTP_USER)
WHATSAPP_NUMBER = re.sub(r"\D", "", os.getenv("WHATSAPP_NUMBER", "5511970174997"))

RATE_LIMIT_REQUESTS = int(os.getenv("RATE_LIMIT_REQUESTS", "5"))
RATE_LIMIT_WINDOW_SECONDS = int(os.getenv("RATE_LIMIT_WINDOW_SECONDS", "600"))
request_history: dict[str, deque[float]] = defaultdict(deque)


def client_key(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return forwarded or (request.client.host if request.client else "unknown")


def enforce_rate_limit(request: Request) -> None:
    now = time.monotonic()
    history = request_history[client_key(request)]
    while history and now - history[0] > RATE_LIMIT_WINDOW_SECONDS:
        history.popleft()
    if len(history) >= RATE_LIMIT_REQUESTS:
        raise HTTPException(status_code=429, detail="Muitas tentativas. Aguarde alguns minutos.")
    history.append(now)


def generate_whatsapp_url(form_data: ContactForm) -> Optional[str]:
    if not WHATSAPP_NUMBER:
        return None
    preference = form_data.mensagem or "a combinar"
    message = (
        "Olá! Enviei uma solicitação de contato pelo site.\n\n"
        f"Nome: {form_data.nome}\n"
        f"Modalidade: {form_data.modalidade}\n"
        f"Preferência de horário: {preference}"
    )
    return f"https://wa.me/{WHATSAPP_NUMBER}?text={urllib.parse.quote(message)}"


def send_email(form_data: ContactForm) -> bool:
    if not SMTP_USER or not SMTP_PASSWORD or not TO_EMAIL:
        logger.error("Envio indisponível: configuração SMTP incompleta")
        return False

    safe = {
        "nome": escape(form_data.nome),
        "email": escape(str(form_data.email)),
        "telefone": escape(form_data.telefone),
        "modalidade": escape(form_data.modalidade),
        "mensagem": escape(form_data.mensagem or "Não informada"),
    }
    body_html = f"""
    <html><body style="font-family:Arial,sans-serif;line-height:1.6;color:#333">
      <div style="max-width:600px;margin:0 auto;padding:20px">
        <h2 style="color:#4a7c7c">Nova solicitação de contato</h2>
        <table style="width:100%;border-collapse:collapse">
          <tr><th align="left" style="padding:8px">Nome</th><td style="padding:8px">{safe['nome']}</td></tr>
          <tr><th align="left" style="padding:8px">E-mail</th><td style="padding:8px">{safe['email']}</td></tr>
          <tr><th align="left" style="padding:8px">Telefone</th><td style="padding:8px">{safe['telefone']}</td></tr>
          <tr><th align="left" style="padding:8px">Modalidade</th><td style="padding:8px">{safe['modalidade']}</td></tr>
          <tr><th align="left" style="padding:8px">Horário</th><td style="padding:8px">{safe['mensagem']}</td></tr>
        </table>
      </div>
    </body></html>
    """

    message = MIMEMultipart("alternative")
    message["Subject"] = f"[VivênciaPsico] Solicitação de {form_data.nome}"
    message["From"] = SMTP_USER
    message["To"] = TO_EMAIL
    message["Reply-To"] = str(form_data.email)
    message.attach(MIMEText(body_html, "html", "utf-8"))

    try:
        context = ssl.create_default_context()
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.starttls(context=context)
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.send_message(message)
        logger.info("Solicitação de contato encaminhada com sucesso")
        return True
    except (OSError, smtplib.SMTPException):
        logger.exception("Falha ao encaminhar solicitação de contato")
        return False


def process_contact(form: ContactForm) -> ContactResponse:
    if form.website:
        raise HTTPException(status_code=400, detail="Solicitação inválida")
    if not send_email(form):
        raise HTTPException(
            status_code=503,
            detail="O formulário está temporariamente indisponível. Use o telefone ou e-mail direto.",
        )
    return ContactResponse(
        success=True,
        message="Solicitação enviada. Entrarei em contato para confirmar a disponibilidade.",
        data={"timestamp": datetime.now(timezone.utc).isoformat()},
        whatsapp_url=generate_whatsapp_url(form),
    )


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.post("/api/contact", response_model=ContactResponse)
async def contact_json(form: ContactForm, request: Request):
    enforce_rate_limit(request)
    return process_contact(form)


@app.post("/api/contact/form", response_model=ContactResponse)
async def contact_form(
    request: Request,
    nome: str = Form(...),
    email: str = Form(...),
    telefone: str = Form(...),
    modalidade: str = Form(...),
    assunto: str = Form("agendamento"),
    mensagem: str = Form(""),
    consent: Optional[str] = Form(None),
    website: str = Form(""),
):
    enforce_rate_limit(request)
    try:
        form = ContactForm(
            nome=nome,
            email=email,
            telefone=telefone,
            modalidade=modalidade,
            assunto=assunto,
            mensagem=mensagem,
            consent=consent is not None,
            website=website,
        )
    except ValidationError as exc:
        logger.info("Solicitação de contato rejeitada por validação")
        raise HTTPException(status_code=400, detail="Revise os campos informados.") from exc
    return process_contact(form)


@app.get("/robots.txt", response_class=PlainTextResponse)
async def robots():
    return f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n"


@app.get("/sitemap.xml")
async def sitemap():
    pages = ("", "/privacy.html", "/terms.html")
    urls = "".join(f"<url><loc>{escape(SITE_URL + page)}</loc></url>" for page in pages)
    xml = f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>'
    return Response(content=xml, media_type="application/xml")


if FRONTEND_DIR.joinpath("index.html").exists():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "8000")),
        reload=not IS_PRODUCTION,
    )
