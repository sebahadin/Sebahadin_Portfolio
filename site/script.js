const nav = document.querySelector("nav");
const menu = document.querySelector(".menu");
function showMenu(open) {
  nav.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
menu.addEventListener("click", () => showMenu(!nav.classList.contains("open")));
document.addEventListener("click", (event) => {
  if (!menu.contains(event.target)) showMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && nav.classList.contains("open")) {
    showMenu(false);
    menu.focus();
  }
});

const links = [...nav.querySelectorAll("a")];
const sections = [...document.querySelectorAll("main > section")];
function markSection() {
  const active = sections.findLast(
    (section) => section.getBoundingClientRect().top <= 160,
  );
  for (const link of links) {
    if (link.hash === "#" + active?.id)
      link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
window.addEventListener("scroll", markSection, { passive: true });
markSection();

const cards = document.querySelectorAll(".grid article");
const filters = document.querySelectorAll("[data-filter]");
for (const filter of filters) {
  filter.addEventListener("click", () => {
    for (const button of filters)
      button.setAttribute("aria-pressed", String(button === filter));
    const choice = filter.dataset.filter;
    for (const card of cards) {
      card.hidden =
        choice !== "all" && !card.dataset.category.split(" ").includes(choice);
    }
  });
}
const dialog = document.querySelector("dialog");
for (const card of cards) {
  const button = card.querySelector("button");
  button.addEventListener("click", () => {
    document.querySelector("#project-title").textContent = button.textContent;
    const details = card.querySelector(".details").cloneNode(true);
    details.hidden = false;
    document.querySelector("#project-content").replaceChildren(details);
    dialog.showModal();
    dialog.scrollTop = 0;
  });
}
dialog.addEventListener("click", (event) => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    dialog.close();
});

const form = document.querySelector("#contactForm");
const submit = form.querySelector("button");
const statusText = form.querySelector('[role="status"]');
if (form.dataset.api) {
  submit.disabled = false;
} else {
  form.hidden = true;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  const data = Object.fromEntries(new FormData(form));
  if (
    !data.name.trim() ||
    !data.message.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)
  ) {
    statusText.textContent =
      "Please check your name, email address and message.";
    return;
  }
  submit.disabled = true;
  statusText.textContent = "Sending…";
  try {
    const response = await fetch(form.dataset.api + "/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 400) {
      statusText.textContent =
        "Check your name and message, and enter a single email address.";
      return;
    }
    if (response.status === 429) {
      statusText.textContent = "Please wait one minute before trying again.";
      return;
    }
    if (response.status !== 201 || (await response.json()).ok !== true)
      throw new Error();
    form.reset();
    statusText.textContent = "";
    location.assign("thankyou.html");
  } catch {
    statusText.textContent =
      "I couldn’t confirm delivery. Please try again or email sad9798@nyu.edu.";
  } finally {
    submit.disabled = false;
  }
});

// Load the existing Chatbase widget only when a visitor requests it.
const chat = document.querySelector(".chat");
chat.addEventListener("click", () => {
  const status = document.querySelector(".chat-status");
  if (!window.chatbase) {
    window.chatbase = (...args) => window.chatbase.q.push(args);
    window.chatbase.q = [];
    const script = document.createElement("script");
    script.src = "https://www.chatbase.co/embed.min.js";
    script.id = "r1Rx5cFH97ZOr2GdKKmPK";
    script.domain = "www.chatbase.co";
    status.textContent = "Loading assistant…";
    script.onload = () => {
      status.textContent = "";
    };
    script.onerror = () => {
      delete window.chatbase;
      script.remove();
      status.textContent = "Assistant unavailable. Please email me instead.";
    };
    document.body.append(script);
  }
  window.chatbase("open");
});
