import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import os

def send_email(to_email: str, subject: str, body: str):
    """Sends transactional email via SMTP, falling back to local simulated stdout logging."""
    
    # Check if SMTP configurations are present in env
    smtp_host = os.environ.get("SMTP_HOST")
    smtp_port = os.environ.get("SMTP_PORT")
    smtp_user = os.environ.get("SMTP_USER")
    smtp_password = os.environ.get("SMTP_PASSWORD")
    smtp_from = os.environ.get("SMTP_FROM", "noreply@sparda.ai")

    print("\n" + "="*50)
    print(" [SMTP MOCK DISPATCHER] Transactional Email Triggered")
    print(f" To:      {to_email}")
    print(f" From:    {smtp_from}")
    print(f" Subject: {subject}")
    print(f" Message:\n{body}")
    print("="*50 + "\n")

    # Write to a persistent local log for verification
    try:
        with open("emails.log", "a") as f:
            f.write(f"--- EMAIL AT {to_email} : {subject} ---\n{body}\n\n")
    except Exception as e:
        print(f"Failed to write to local emails.log: {e}")

    # If active SMTP settings exist, perform the real SMTP transmission
    if smtp_host and smtp_port and smtp_user and smtp_password:
        try:
            msg = MIMEMultipart()
            msg["From"] = smtp_from
            msg["To"] = to_email
            msg["Subject"] = subject
            msg.attach(MIMEText(body, "plain"))

            server = smtplib.SMTP(smtp_host, int(smtp_port))
            server.starttls()
            server.login(smtp_user, smtp_password)
            server.sendmail(smtp_from, to_email, msg.as_string())
            server.quit()
            print("[SMTP] Email successfully transmitted to mailserver.")
        except Exception as e:
            print(f"[SMTP ERROR] Failed to send email via SMTP server: {e}")
