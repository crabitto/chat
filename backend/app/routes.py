from flask import Blueprint, request, jsonify
from .models import db, User, Message
from flask_mail import Message as MailMessage
from .mail_config import mail
from flask_socketio import emit, join_room, leave_room
import re, random, string, time

bp = Blueprint("routes", __name__)

temp_users = {}  # временное хранение данных до проверки кода
TTL_SECONDS = 600  # 10 минут

def generate_code(length=6):
    return ''.join(random.choices(string.digits, k=length))

@bp.route("/register", methods=["POST"])
def register():
    data = request.json
    email = data.get("email")
    username = data.get("username")
    password = data.get("password")

    # Убираем просроченные временные учётки
    if email in temp_users and time.time() > temp_users[email]["expires_at"]:
        del temp_users[email]

    if User.query.filter_by(email=email).first() or email in temp_users:
        return jsonify({"status":"fail", "message":"Email already taken"}), 400

    if User.query.filter_by(username=username).first() or username in temp_users:
        return jsonify({"status":"fail", "message":"Username already taken"}), 400
    
    if not re.match(r"^[\w\.\-]+@[\w\.\-]+\.\w+$", email):
        return jsonify({"status": "fail", "message": "Invalid email"}), 400

    if len(password) < 6:
        return jsonify({"status": "fail", "message": "Password must be atleast 6 characters"}), 400
    
    if len(username) < 2:
        return jsonify({"status": "fail", "message": "Username too short"}), 400

    code = generate_code()
    # temp_users[email] = {"password": password, "code": code, "expires_at": time.time() + TTL_SECONDS}
    temp_users[email] = {"password": password, "code": code, "username": username, "expires_at": time.time() + TTL_SECONDS}

    # Попытка отправки письма
    email_msg = f"Verification code for {email}: {code}"
    try:
        msg = MailMessage(subject="Your verification code",
                          sender=None,
                          recipients=[email],
                          body=f"Your verification code: {code}")
        mail.send(msg)
        email_msg += " (email sent)"
    except Exception as e:
        email_msg += f" (could not send email: {e})"

    return jsonify({"status": "success", "message": f"Enter code to verify your email.", "code": code})

@bp.route("/verify-temp", methods=["POST"])
def verify_temp():
    data = request.json
    email = data.get("email")
    username = data.get("username")
    code = data.get("code")

    temp = temp_users.get(email)

    if not temp:
        return jsonify({"status": "fail", "message": "No pending registration"}), 404

    # TTL check
    if time.time() > temp["expires_at"]:
        del temp_users[email]
        return jsonify({"status": "fail", "message": "Verification code expired"}), 400

    # создаём пользователя в БД
    user = User(username=temp["username"], email=email)
    user.set_password(temp["password"])
    db.session.add(user)
    db.session.commit()

    # удаляем временные данные
    del temp_users[email]

    return jsonify({"status": "success", "message": "Registration complete!"})

@bp.route("/login", methods=["POST"])
def login():
    data = request.json
    email = data.get("email")
    username = data.get("username")
    password = data.get("password")

    user = User.query.filter_by(email=email).first()

    if not user or not user.check_password(password):
        return jsonify({"status": "fail", "message": "Invalid credentials"}), 401

    if not email or not password:
        return jsonify({"status": "fail", "message": "Email and password required"}), 400

    if not re.match(r"^[\w\.\-]+@[\w\.\-]+\.\w+$", email):
        return jsonify({"status": "fail", "message": "Invalid email"}), 400

    return jsonify({
        "status": "success",
        "message": "Logged in!",
        "email": user.email,
        "username": user.username,
        "id": user.id   # <- добавляем сюда
    })



# @bp.route("/messages", methods=["GET"])
# def get_messages():
#     msgs = db.session.query(Message, User.username).join(User).all()
#     return jsonify([{"user": username, "text": msg.text} for msg, username in msgs])

# @bp.route("/messages", methods=["POST"])
# def post_message():
#     data = request.json
#     username = User.query.filter_by(username=data.get("username")).first()
#     if not username:
#         return jsonify({"status": "fail", "message": "User not found"}), 404

#     msg = Message(user_id=username.id, text=data.get("text"))
#     db.session.add(msg)
#     db.session.commit()

#     # импортируем socketio только тут, чтобы избежать циклов
#     from . import socketio
#     socketio.emit("new_message", {"user": username.username, "text": msg.text})

#     return jsonify({"status": "success"})

@bp.route("/messages", methods=["GET"])
def get_messages():
    # user и peer передаются как query params
    user_id = request.args.get("user_id", type=int)
    peer_id = request.args.get("peer_id", type=int)

    if peer_id:  
        # Личный чат между user_id и peer_id
        msgs = Message.query.filter(
            ((Message.user_id == user_id) & (Message.recipient_id == peer_id)) |
            ((Message.user_id == peer_id) & (Message.recipient_id == user_id))
        ).order_by(Message.id).all()
    else:
        # Общий чат (recipient_id == None)
        msgs = Message.query.filter_by(recipient_id=None).order_by(Message.id).all()

    return jsonify([
        {
            "user": msg.sender.username,
            "recipient": msg.recipient.username if msg.recipient else None,
            "text": msg.text,
            "time": msg.created_at.isoformat()
        } for msg in msgs
    ])

@bp.route("/messages", methods=["POST"])
def post_message():
    from . import socketio
    data = request.json
    sender = User.query.filter_by(username=data.get("username")).first()
    if not sender:
        return jsonify({"status": "fail", "message": "User not found"}), 404

    recipient_username = data.get("recipient")
    recipient = User.query.filter_by(username=recipient_username).first() if recipient_username else None

    msg = Message(
        user_id=sender.id,
        recipient_id=recipient.id if recipient else None,
        text=data.get("text")
    )
    db.session.add(msg)
    db.session.commit()

    if recipient:
        # Личный чат: отправляем только отправителю и получателю
        socketio.emit(
            "new_message",
            {"user": sender.username, "recipient": recipient.username, "text": msg.text},
            room=recipient.username
        )
        socketio.emit(
            "new_message",
            {"user": sender.username, "recipient": recipient.username, "text": msg.text},
            room=sender.username
        )
    else:
        # Общий чат: отправка всем (включая отправителя)
        socketio.emit(
            "new_message",
            {"user": sender.username, "recipient": None, "text": msg.text},
            to=None  # заменили broadcast=True
        )

    return jsonify({"status": "success"})
# def post_message():
#     from . import socketio
#     data = request.json
#     sender = User.query.filter_by(username=data.get("username")).first()
#     if not sender:
#         return jsonify({"status": "fail", "message": "User not found"}), 404

#     recipient_username = data.get("recipient")
#     recipient = User.query.filter_by(username=recipient_username).first() if recipient_username else None

#     msg = Message(user_id=sender.id, recipient_id=recipient.id if recipient else None, text=data.get("text"))
#     db.session.add(msg)
#     db.session.commit()

#     # отправляем в комнату получателя
#     socketio.emit(
#         "new_message",
#         {"user": sender.username, "recipient": recipient.username if recipient else None, "text": msg.text},
#         room=recipient.username if recipient else None
#     )
#     # и самому отправителю тоже
#     socketio.emit(
#         "new_message",
#         {"user": sender.username, "recipient": recipient.username if recipient else None, "text": msg.text},
#         room=sender.username
#     )

#     return jsonify({"status": "success"})

@bp.route("/verify", methods=["POST"])
def verify():
    data = request.json
    email = data.get("email")
    code = data.get("code")

    user = User.query.filter_by(email=email).first()
    if not user:
        return jsonify({"status": "fail", "message": "User not found"}), 404

    if user.is_verified:
        return jsonify({"status": "fail", "message": "User already verified"}), 400

    if user.verification_code != code:
        return jsonify({"status": "fail", "message": "Invalid verification code"}), 400

    user.is_verified = True
    user.verification_code = None
    db.session.commit()

    return jsonify({"status": "success", "message": "Email verified!"})

@bp.route("/users", methods=["GET"])
def list_users():
    users = User.query.all()
    return jsonify([
        {"id": u.id, "username": u.username, "verified": getattr(u, "is_verified", True)}
        for u in users
    ])
