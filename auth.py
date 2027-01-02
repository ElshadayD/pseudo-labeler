"""Authentication: salted PBKDF2 password hashing and cookie session tokens."""
import hashlib, secrets, time
from store import app_q

SESSION_DAYS = 30


def _hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 200_000).hex()


def get_user_by_name(username):
    rows = app_q("SELECT * FROM users WHERE username=?", username)
    return rows[0] if rows else None


def create_user(username, password):
    salt = secrets.token_hex(16)
    app_q("INSERT INTO users(username,pass_hash,salt,created) VALUES(?,?,?,?)",
          username, _hash(password, salt), salt, time.time())
    return get_user_by_name(username)


def verify_user(username, password):
    u = get_user_by_name(username)
    if not u:
        return None
    return u if secrets.compare_digest(_hash(password, u["salt"]), u["pass_hash"]) else None


def new_session(user_id):
    token = secrets.token_urlsafe(32)
    app_q("INSERT INTO sessions(token,user_id,created,expires) VALUES(?,?,?,?)",
          token, user_id, time.time(), time.time() + SESSION_DAYS * 86400)
    return token


def user_for_token(token):
    if not token:
        return None
    rows = app_q("SELECT u.id,u.username,u.created FROM sessions s JOIN users u ON u.id=s.user_id "
                 "WHERE s.token=? AND s.expires>?", token, time.time())
    return rows[0] if rows else None


def delete_session(token):
    if token:
        app_q("DELETE FROM sessions WHERE token=?", token)