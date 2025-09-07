from flask import Flask
from flask_cors import CORS
from flask_socketio import SocketIO
from .models import db
from .routes import bp
from .config import DATABASE_URL
from .sockets import register_socket_events

socketio = SocketIO(cors_allowed_origins="*")

def create_app():
    app = Flask(__name__)
    app.config["SQLALCHEMY_DATABASE_URI"] = DATABASE_URL
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    CORS(app)
    db.init_app(app)
    app.register_blueprint(bp)
    socketio.init_app(app)

    # Регистрируем события
    register_socket_events(socketio)

    return app