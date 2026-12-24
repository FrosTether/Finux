(() => {
  const form = document.getElementById("ask-form");
  const chat = document.getElementById("chat");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const question = document.getElementById("question").value.trim();
    const models = [...form.querySelectorAll('input[name="model"]:checked')].map((el) => el.value);
    chat.replaceChildren();
    if (!question || !models.length) {
      const p = document.createElement("p");
      p.textContent = "Enter a question and pick at least one model.";
      chat.appendChild(p);
      return;
    }
    const you = document.createElement("div");
    you.className = "bubble";
    you.innerHTML = "<strong>You</strong>";
    const q = document.createElement("p");
    q.textContent = question;
    you.appendChild(q);
    chat.appendChild(you);
    models.forEach((model) => {
      const bubble = document.createElement("div");
      bubble.className = "bubble";
      const title = document.createElement("strong");
      title.textContent = model + " · not called";
      const body = document.createElement("p");
      body.textContent = "This preview has no " + model + " key and no LibreTY session, so it will not invent an answer. On the live LibreTY workspace, a signed-in person connects their own key and the selected models answer side by side.";
      bubble.append(title, body);
      chat.appendChild(bubble);
    });
  });
})();
