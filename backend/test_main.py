from pathlib import Path
import sys
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from pydantic import ValidationError

sys.path.insert(0, str(Path(__file__).resolve().parent))
import main


def valid_payload(**overrides):
    payload = {
        "nome": "Pessoa Teste",
        "email": "pessoa@example.com",
        "telefone": "(11) 99999-9999",
        "modalidade": "online",
        "assunto": "agendamento",
        "mensagem": "No período da tarde",
        "consent": True,
        "website": "",
    }
    payload.update(overrides)
    return payload


class ContactTests(unittest.TestCase):
    def setUp(self):
        main.request_history.clear()
        self.client = TestClient(main.app)

    def test_contact_model_accepts_minimal_valid_data(self):
        form = main.ContactForm(**valid_payload(mensagem=""))
        self.assertTrue(form.consent)
        self.assertEqual(form.mensagem, "")

    def test_contact_model_rejects_invalid_data(self):
        for field, value in (
            ("consent", False),
            ("modalidade", "telefone"),
            ("telefone", "123"),
            ("mensagem", "x" * 301),
        ):
            with self.subTest(field=field), self.assertRaises(ValidationError):
                main.ContactForm(**valid_payload(**{field: value}))

    def test_honeypot_is_rejected(self):
        form = main.ContactForm(**valid_payload(website="spam.example"))
        with self.assertRaises(main.HTTPException) as raised:
            main.process_contact(form)
        self.assertEqual(raised.exception.status_code, 400)

    @patch.object(main, "send_email", return_value=True)
    def test_form_returns_success_when_email_is_sent(self, _send_email):
        response = self.client.post(
            "/api/contact/form",
            data={
                "nome": "Pessoa Teste",
                "email": "pessoa@example.com",
                "telefone": "(11) 99999-9999",
                "modalidade": "online",
                "assunto": "agendamento",
                "mensagem": "Tarde",
                "consent": "on",
                "website": "",
            },
            headers={"Accept": "application/json"},
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])

    @patch.object(main, "send_email", return_value=False)
    def test_form_does_not_fake_success_without_email(self, _send_email):
        response = self.client.post(
            "/api/contact/form",
            data={
                "nome": "Pessoa Teste",
                "email": "pessoa@example.com",
                "telefone": "(11) 99999-9999",
                "modalidade": "online",
                "consent": "on",
            },
        )
        self.assertEqual(response.status_code, 503)


if __name__ == "__main__":
    unittest.main()
