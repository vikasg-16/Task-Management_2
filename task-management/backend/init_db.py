"""Initialize the database with the OOTB administrator."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from sqlalchemy.orm import Session
from app.database import SessionLocal, engine
from app.models import User
from app.services.auth import get_password_hash
from app.config import get_settings

settings = get_settings()


def init_admin():
    db = SessionLocal()
    try:
        # Check if admin already exists
        admin = db.query(User).filter(User.username == settings.ADMIN_USERNAME).first()
        if not admin:
            admin = User(
                username=settings.ADMIN_USERNAME,
                hashed_password=get_password_hash(settings.ADMIN_PASSWORD),
                full_name="System Administrator",
                is_admin=True,
                is_active=True
            )
            db.add(admin)
            db.commit()
            print(f"Created admin user: {settings.ADMIN_USERNAME}")
        else:
            print(f"Admin user already exists: {settings.ADMIN_USERNAME}")
    finally:
        db.close()


if __name__ == "__main__":
    init_admin()
