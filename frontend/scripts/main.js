const API_URL = "http://172.30.3.99:5000";
import { io } from "socket.io-client";


// подключаемся к сокету
const socket = io(API_URL);
let peerUsername = null;
let peerUsernameId = null;
const msgInput = document.getElementById("msgInput");

socket.on("connect", () => {
  console.log("Connected to WebSocket");
});
const username = sessionStorage.getItem("username");
if (username) {
  socket.emit("join", { username });
}

socket.on("new_message", (msg) => {
  if (peerUsername) {
    if (msg.user !== peerUsername && msg.recipient !== peerUsername && msg.user !== username) return;
  }


  const date = new Date(msg.time); // ISO 8601
  const time = date.toLocaleTimeString("lv-LV", { hour: "2-digit", minute: "2-digit" });
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");

  if (msg.user === username) {
    div.className = "message mine";
    div.innerHTML = `${msg.text}<span class="message-time">${time}</span>`;
  } else {
    div.className = "message theirs";
    const showName = !peerUsername; // общий чат
    div.innerHTML = `${showName ? `<span class="sender">${msg.user}</span>` : ''}${msg.text}<span class="message-time">${time}</span>`;
  }

  messagesDiv.appendChild(div);
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
});



async function loadMessages() {
  const userId = sessionStorage.getItem("userId");
  if (!userId) return;

  const params = new URLSearchParams();
  params.append("user_id", userId);
  if (peerUsernameId) params.append("peer_id", peerUsernameId);
  console.log("loadMessages params:", userId, peerUsernameId);

  const res = await fetch(`${API_URL}/messages?${params.toString()}`);
  const data = await res.json();
  const messagesDiv = document.getElementById("messages");

  messagesDiv.innerHTML = data.map(m => {
    if (peerUsername && m.user !== peerUsername && m.recipient !== peerUsername && m.user !== username) return '';

    const isMine = m.user === username;
    const isGroup = !peerUsername; // если нет peerUsername, это общий чат
    const date = new Date(m.time);
    const time = date.toLocaleTimeString("lv-LV", { hour: "2-digit", minute: "2-digit" });

    if (isMine) {
      return `<div class="message mine">${m.text}<span class="message-time">${time}</span></div>`;
    } else if (isGroup) {
      return `<div class="message theirs"><span class="sender">${m.user}</span>${m.text}<span class="message-time">${time}</span></div>`;
    } else {
      return `<div class="message theirs">${m.text}<span class="message-time">${time}</span></div>`;
    }
  }).join('');

  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

async function sendMessage() {
  const input = document.getElementById("msgInput");
  const text = input.value.trim();
  if (!text) return;

  await fetch(`${API_URL}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, recipient: peerUsername, text })
  });

  input.value = "";
}

function updateChatHeader(name, status="был в сети недавно") {
  const chatUsername = document.getElementById("chatUsername");
  const chatStatus = document.getElementById("chatStatus");
  chatUsername.textContent = name;
  chatStatus.textContent = status;
}

async function loadUsers(activeUsername = peerUsername) {
  const res = await fetch(`${API_URL}/users`);
  const users = await res.json();
  const container = document.getElementById("usersList");
  container.innerHTML = "";

  // Создаём массив элементов с чатами
  const chatItems = [];

  // Общий чат
  const generalDiv = document.createElement("div");
  generalDiv.className = "user-item";
  generalDiv.innerHTML = `Общий <span class="chat-icon">💬</span>`;
  if (!activeUsername) generalDiv.classList.add("active-chat"); // подсветка активного
  generalDiv.addEventListener("click", () => selectChat(null, null, "Общий"));
  chatItems.push(generalDiv);

  // Пользователи
  users.forEach(user => {
    if (user.username === username) return; // не показываем себя

    const div = document.createElement("div");
    div.className = "user-item";
    div.innerHTML = `${user.username} <span class="chat-icon">💬</span>`;

    if (user.username === activeUsername) div.classList.add("active-chat"); // подсветка

    div.addEventListener("click", () => selectChat(user.username, user.id, user.username));

    chatItems.push(div);
  });

  // Сначала активный, затем остальные
  chatItems.sort((a, b) => b.classList.contains("active-chat") - a.classList.contains("active-chat"));

  chatItems.forEach(div => container.appendChild(div));
}

// Выбор чата — вынесем в отдельную функцию
function selectChat(peerName, peerId, headerName) {
  peerUsername = peerName;
  peerUsernameId = peerId;
  document.getElementById("messages").innerHTML = "";
  loadMessages();
  updateChatHeader(headerName);
  loadUsers(); // чтобы пересветить активный чат
}


// toggle кнопка
const toggleBtn = document.getElementById("toggleUsersBtn");
toggleBtn.addEventListener("click", () => {
  const list = document.getElementById("usersList");
  if(list.style.display === "flex") {
    list.style.display = "none";
    toggleBtn.textContent = "Показать дебилов";
  } else {
    list.style.display = "flex";
    toggleBtn.textContent = "Скрыть дебилов";
    loadUsers();
  }
});


document.addEventListener("DOMContentLoaded", () => {
  const username = sessionStorage.getItem("username");
  const myusernameSpan = document.getElementById("myusername");

  if (username && myusernameSpan) {
    myusernameSpan.textContent = username;  // подставляем реальный username
  } else {
    alert("User username not found, please log in again");
    window.location.href = "login";
  }
  
   // Logout
  const logoutBtn = document.getElementById("logoutBtn");
  logoutBtn.addEventListener("click", () => {
    sessionStorage.removeItem("username");
    window.location.href = "login";
  });

  loadMessages();
});

document.getElementById("sendBtn").addEventListener("click", sendMessage);
msgInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { // Enter без Shift
    e.preventDefault(); // предотвращаем перенос строки
    sendMessage();
  }
});