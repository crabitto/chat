from app import create_app, db, socketio
from app.mail_config import init_mail, mail

app = create_app()

# Инициализируем Mail
init_mail(app)
with app.app_context():
    db.create_all()

if __name__ == "__main__":
    # app.run(host="0.0.0.0", port=5000, debug=True)
    socketio.run(app, host="0.0.0.0", port=5000)