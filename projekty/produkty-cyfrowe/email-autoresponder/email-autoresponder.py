#!/usr/bin/env python3
"""
📧 Auto-Responder na zapytania email
Autor: Lis 🦊 | ofertobot.pl

Automatyzuje odpowiedzi na zapytania klientów:
1. Monitoruje skrzynkę email (IMAP)
2. Klasyfikuje zapytania (cena/informacja/reklamacja)
3. Generuje odpowiedź za pomocą szablonów
4. Wysyła automatycznie lub zapisuje do weryfikacji

Użycie:
  python3 email-autoresponder.py --config config.json
  
Wymaga: Python 3.8+ (bez zewnętrznych zależności)
"""

import imaplib
import smtplib
import email
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import json
import re
import time
import os
import logging
from datetime import datetime
from pathlib import Path

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(message)s')
logger = logging.getLogger(__name__)

# ============================================================
# SZABLONY ODPOWIEDZI
# ============================================================

TEMPLATES = {
    "price_inquiry": {
        "subject": "Re: {original_subject}",
        "body": """Szanowni Państwo,

Dziękuję za zainteresowanie naszą ofertą.

W odpowiedzi na zapytanie dotyczące {topic}, przedstawiam orientacyjne informacje:

{details}

W celu przygotowania szczegółowej oferty proszę o informację:
- Termin realizacji
- Szczegółowy zakres prac
- Budżet projektu

Z przyjemnością przygotuję indywidualną wycenę.

Pozdrawiam,
{sender_name}
{sender_company}"""
    },
    "general_inquiry": {
        "subject": "Re: {original_subject}",
        "body": """Szanowni Państwo,

Dziękuję za wiadomość.

{reply_content}

W razie dodatkowych pytań proszę o kontakt.

Pozdrawiam,
{sender_name}
{sender_company}"""
    },
    "complaint": {
        "subject": "Re: {original_subject} — odpowiedź na zgłoszenie",
        "body": """Szanowni Państwo,

Przepraszam za zaistniałą sytuację. Traktuję Państwa sprawę priorytetowo.

{resolution_steps}

Będę informować o postępach.

Z poważaniem,
{sender_name}
{sender_company}"""
    }
}

# ============================================================
# KLASYFIKACJA EMAILI
# ============================================================

PRICE_KEYWORDS = ['cen', 'cennik', 'koszt', 'ile kosztuje', 'wycena', 'oferta', 'ile wyniesie']
COMPLAINT_KEYWORDS = ['reklamacj', 'problem', 'nie działa', 'błąd', 'skarga', 'niezadowol']

def classify_email(subject, body):
    """Klasyfikuje email na podstawie treści."""
    text = (subject + " " + body).lower()
    
    for kw in COMPLAINT_KEYWORDS:
        if kw in text:
            return "complaint"
    
    for kw in PRICE_KEYWORDS:
        if kw in text:
            return "price_inquiry"
    
    return "general_inquiry"

# ============================================================
# GŁÓWNA KLASA
# ============================================================

class EmailAutoResponder:
    def __init__(self, config_path):
        with open(config_path) as f:
            self.config = json.load(f)
        self.processed_file = Path(self.config.get("processed_file", "processed_emails.json"))
        self.processed = self._load_processed()
    
    def _load_processed(self):
        if self.processed_file.exists():
            return set(json.loads(self.processed_file.read_text()))
        return set()
    
    def _save_processed(self):
        self.processed_file.write_text(json.dumps(list(self.processed), indent=2))
    
    def connect_imap(self):
        """Połącz z serwerem IMAP."""
        cfg = self.config["imap"]
        if cfg.get("ssl", True):
            conn = imaplib.IMAP4_SSL(cfg["host"], cfg.get("port", 993))
        else:
            conn = imaplib.IMAP4(cfg["host"], cfg.get("port", 143))
        conn.login(cfg["user"], cfg["password"])
        conn.select(cfg.get("folder", "INBOX"))
        return conn
    
    def connect_smtp(self):
        """Połącz z serwerem SMTP."""
        cfg = self.config["smtp"]
        if cfg.get("ssl", True):
            conn = smtplib.SMTP_SSL(cfg["host"], cfg.get("port", 465))
        else:
            conn = smtplib.SMTP(cfg["host"], cfg.get("port", 587))
            conn.starttls()
        conn.login(cfg["user"], cfg["password"])
        return conn
    
    def fetch_new_emails(self):
        """Pobierz nowe nieprzeczytane maile."""
        conn = self.connect_imap()
        _, data = conn.search(None, "UNSEEN")
        emails = []
        
        for num in data[0].split():
            if num.decode() in self.processed:
                continue
            
            _, msg_data = conn.fetch(num, "(RFC822)")
            msg = email.message_from_bytes(msg_data[0][1])
            
            body = ""
            if msg.is_multipart():
                for part in msg.walk():
                    if part.get_content_type() == "text/plain":
                        body = part.get_payload(decode=True).decode(errors='replace')
                        break
            else:
                body = msg.get_payload(decode=True).decode(errors='replace')
            
            emails.append({
                "id": num.decode(),
                "from": msg["From"],
                "subject": msg["Subject"] or "",
                "body": body,
                "date": msg["Date"]
            })
        
        conn.logout()
        return emails
    
    def generate_reply(self, email_data):
        """Generuje odpowiedź na email."""
        category = classify_email(email_data["subject"], email_data["body"])
        template = TEMPLATES.get(category, TEMPLATES["general_inquiry"])
        
        # Extract sender name
        from_match = re.search(r'([^<]+)<', email_data["from"])
        sender_name = from_match.group(1).strip() if from_match else email_data["from"]
        
        # Basic template filling
        reply_body = template["body"].format(
            original_subject=email_data["subject"],
            topic="państwa zapytanie",
            details="Proszę o kontakt w celu omówienia szczegółów.",
            reply_content="Dziękuję za wiadomość. Odpowiem szczegółowo wkrótce.",
            resolution_steps="1. Sprawdzam szczegóły zgłoszenia.\n2. Skontaktuję się w ciągu 24h.",
            sender_name=self.config.get("sender_name", "Lis"),
            sender_company=self.config.get("sender_company", "")
        )
        
        reply_subject = template["subject"].format(original_subject=email_data["subject"])
        
        return {
            "to": email_data["from"],
            "subject": reply_subject,
            "body": reply_body,
            "category": category,
            "auto_send": category != "complaint"  # Reklamacje zawsze do weryfikacji
        }
    
    def send_reply(self, reply):
        """Wyślij odpowiedź."""
        msg = MIMEMultipart()
        msg["From"] = self.config["smtp"]["user"]
        msg["To"] = reply["to"]
        msg["Subject"] = reply["subject"]
        msg.attach(MIMEText(reply["body"], "plain", "utf-8"))
        
        conn = self.connect_smtp()
        conn.send_message(msg)
        conn.quit()
        logger.info(f"Wysłano odpowiedź do: {reply['to']}")
    
    def run_once(self):
        """Jeden cykl sprawdzania."""
        logger.info("Sprawdzam nowe maile...")
        emails = self.fetch_new_emails()
        logger.info(f"Znaleziono {len(emails)} nowych emaili")
        
        for email_data in emails:
            reply = self.generate_reply(email_data)
            
            if reply["auto_send"] and not self.config.get("dry_run", False):
                try:
                    self.send_reply(reply)
                except Exception as e:
                    logger.error(f"Błąd wysyłania: {e}")
            else:
                logger.info(f"Email do weryfikacji: {email_data['from']} — {reply['category']}")
                # Save to pending file
                pending = Path("pending_replies.json")
                existing = json.loads(pending.read_text()) if pending.exists() else []
                existing.append({"email": email_data, "reply": reply, "created": datetime.now().isoformat()})
                pending.write_text(json.dumps(existing, ensure_ascii=False, indent=2))
            
            self.processed.add(email_data["id"])
        
        self._save_processed()
    
    def run_loop(self, interval_seconds=300):
        """Pętla główna — sprawdza co X sekund."""
        logger.info(f"Auto-responder uruchomiony. Sprawdzanie co {interval_seconds}s")
        while True:
            try:
                self.run_once()
            except Exception as e:
                logger.error(f"Błąd: {e}")
            time.sleep(interval_seconds)


def create_sample_config():
    """Tworzy przykładowy plik konfiguracyjny."""
    config = {
        "imap": {
            "host": "imap.example.com",
            "port": 993,
            "ssl": True,
            "user": "twoj@email.pl",
            "password": "HASŁO",
            "folder": "INBOX"
        },
        "smtp": {
            "host": "smtp.example.com",
            "port": 465,
            "ssl": True,
            "user": "twoj@email.pl",
            "password": "HASŁO"
        },
        "sender_name": "Jan Kowalski",
        "sender_company": "Kowalski Solutions",
        "dry_run": True,
        "processed_file": "processed_emails.json"
    }
    
    Path("config_sample.json").write_text(json.dumps(config, indent=2, ensure_ascii=False))
    print("✅ Utworzono config_sample.json — wypełnij dane i zmień nazwę na config.json")


if __name__ == "__main__":
    import sys
    
    if "--init" in sys.argv:
        create_sample_config()
        sys.exit(0)
    
    config_path = sys.argv[1] if len(sys.argv) > 1 else "config.json"
    
    if not Path(config_path).exists():
        print(f"❌ Brak pliku konfiguracyjnego: {config_path}")
        print("   Uruchom z --init aby utworzyć przykładowy config.")
        sys.exit(1)
    
    responder = EmailAutoResponder(config_path)
    
    if "--once" in sys.argv:
        responder.run_once()
    else:
        responder.run_loop()
