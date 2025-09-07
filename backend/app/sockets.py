from flask_socketio import join_room, leave_room

def register_socket_events(socketio):
    @socketio.on("join")
    def on_join(data):
        username = data.get("username")
        join_room(username)
        print(f"{username} joined their room")

    @socketio.on("leave")
    def on_leave(data):
        username = data.get("username")
        leave_room(username)
        print(f"{username} left their room")