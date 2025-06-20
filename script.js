/* ============================== script.js ============================== */

// Contact form – simple redirect (can replace with AJAX later)
document
  .getElementById("contactForm")
  .addEventListener("submit", (e) => {
    e.preventDefault();
    window.location.href = "thankyou.html";
  });

// AOS init
AOS.init({
  duration: 1200,
  once: true,
});

// GSAP navbar animation
gsap.from(".navbar", {
  y: -50,
  opacity: 0,
  duration: 1,
});
