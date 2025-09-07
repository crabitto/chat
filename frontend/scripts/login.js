const API_URL = "http://172.30.3.99:5000";

document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  const loginCard = document.getElementById("loginCard");
  const registerCard = document.getElementById("registerCard");

  const loginError = document.getElementById("loginError");
  const registerMessage = document.getElementById("registerMessage");

  function toggleForms() {
    if (loginCard.style.display === "none") {
      loginCard.style.display = "block";
      registerCard.style.display = "none";
      loginError.classList.remove("show");
    } else {
      loginCard.style.display = "none";
      registerCard.style.display = "block";
      registerMessage.classList.remove("show", "success", "error");
    }
  }

  document.querySelectorAll(".link-btn").forEach(btn => {
    btn.addEventListener("click", toggleForms);
  });

  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    registerMessage.classList.remove("show", "error", "success");

    const formData = new FormData(registerForm);
    const data = Object.fromEntries(formData.entries());

    try {
      const res = await fetch(`${API_URL}/register`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(data)
      });
      const result = await res.json();

      if (result.status === "success") {
        registerMessage.textContent = `${result.message} (Your code: ${result.code})`;
        registerMessage.classList.add("show", "success");

        // Создаём поле для кода и кнопку Check
        if (!document.getElementById("verifyCode")) {
          const codeInput = document.createElement("input");
          codeInput.id = "verifyCode";
          codeInput.placeholder = "Enter verification code";
          codeInput.classList.add("input-field"); // используем существующие стили
          registerForm.appendChild(codeInput);

          const checkBtn = document.createElement("button");
          checkBtn.id = "checkCodeBtn";
          checkBtn.type = "button";
          checkBtn.textContent = "Check";
          checkBtn.classList.add("link-btn"); // стилизуем как обычную кнопку
          registerForm.appendChild(checkBtn);

          checkBtn.addEventListener("click", async () => {
            const code = codeInput.value.trim();
            if (!code) return;

            try {
              registerMessage.classList.remove("success", "error");
              const verifyRes = await fetch(`${API_URL}/verify-temp`, {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({ email: data.email, username: data.username, code })
              });
              const verifyResult = await verifyRes.json();

              if (verifyResult.status === "success") {
                registerMessage.textContent = verifyResult.message;
                registerMessage.classList.add("show", "success");
                codeInput.remove();
                checkBtn.remove();
              } else {
                registerMessage.textContent = verifyResult.message;
                registerMessage.classList.add("show", "error");
              }
            } catch (err) {
              registerMessage.textContent = "Error verifying code";
              registerMessage.classList.add("show", "error");
            }
          });
        }

      } else {
        registerMessage.textContent = result.message;
        registerMessage.classList.add("show", "error");
      }
    } catch (err) {
      registerMessage.textContent = "Ошибка соединения с сервером";
      registerMessage.classList.add("show", "error");
    }
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.classList.remove("show", "error", "success");

    const formData = new FormData(loginForm);
    const data = Object.fromEntries(formData.entries());

    try {
      const res = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(data)
      });
      const result = await res.json();

      if (result.status === "success") {
        sessionStorage.setItem("username", result.username);
        sessionStorage.setItem("userId", result.id);
        console.log(result.id, result.username)
        window.location.href = "main.html";
      } else {
        loginError.textContent = result.message;
        loginError.classList.add("show", "error");
      }
    } catch (err) {
      loginError.textContent = "Ошибка соединения с сервером";
      loginError.classList.add("show", "error");
    }
  });
});
