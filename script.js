/* ============================== script.js ============================== */

// Contact form – simple redirect (can replace with AJAX later)
document
  .getElementById("contactForm")
  .addEventListener("submit", (e) => {
    e.preventDefault();
    window.location.href = "thankyou.html";
  });

  document.getElementById('show-tech').addEventListener('click', () => {
    document.getElementById('technical-experience').style.display = 'block';
    document.getElementById('leadership-experience').style.display = 'none';
    document.getElementById('show-tech').classList.add('active');
    document.getElementById('show-lead').classList.remove('active');
  });
  
  document.getElementById('show-lead').addEventListener('click', () => {
    document.getElementById('technical-experience').style.display = 'none';
    document.getElementById('leadership-experience').style.display = 'block';
    document.getElementById('show-lead').classList.add('active');
    document.getElementById('show-tech').classList.remove('active');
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


