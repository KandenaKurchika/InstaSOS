// ============================================
// InstaSOS — Client-Side JavaScript
// Uses localStorage for SOS alerts (no backend needed)
// ============================================

// ----- Mobile Menu Toggle -----
document.addEventListener('DOMContentLoaded', () => {
  const menuToggle = document.getElementById('menuToggle');
  const mainNav = document.getElementById('mainNav');

  if (menuToggle && mainNav) {
    menuToggle.addEventListener('click', () => {
      mainNav.classList.toggle('open');
      menuToggle.classList.toggle('active');
    });

    // Close menu when clicking a link
    mainNav.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        mainNav.classList.remove('open');
        menuToggle.classList.remove('active');
      });
    });
  }

  // Load alerts on page load (only on home page)
  if (document.getElementById('sosList')) {
    loadSOSAlerts();
  }
});

// ----- SOS Alert Functions -----

function getAlerts() {
  try {
    const stored = localStorage.getItem('instaSOS_alerts');
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function saveAlerts(alerts) {
  localStorage.setItem('instaSOS_alerts', JSON.stringify(alerts));
}

async function sendSOS(trigger = 'Button') {
  const resultEl = document.getElementById('result');

  // Try to get real location
  let locationStr = 'Visakhapatnam, India';

  try {
    if (navigator.geolocation) {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout: 5000,
          maximumAge: 60000
        });
      });
      const lat = position.coords.latitude.toFixed(4);
      const lon = position.coords.longitude.toFixed(4);
      locationStr = `${lat}°N, ${lon}°E`;
    }
  } catch {
    // Use default location if geolocation fails
  }

  const alerts = getAlerts();
  const newAlert = {
    id: alerts.length + 1,
    user: 'User',
    location: locationStr,
    trigger: trigger,
    time: new Date().toISOString()
  };

  alerts.push(newAlert);
  saveAlerts(alerts);

  console.log('🚨 SOS Alert:', newAlert);

  if (resultEl) {
    resultEl.innerText = '✅ SOS Alert Sent Successfully!';
    resultEl.style.color = '#2ecc71';

    // Clear the message after 4 seconds
    setTimeout(() => {
      resultEl.innerText = '';
    }, 4000);
  }

  loadSOSAlerts();
}

function loadSOSAlerts() {
  const list = document.getElementById('sosList');
  if (!list) return;

  const alerts = getAlerts();

  if (alerts.length === 0) {
    list.innerHTML = '<li class="empty-state">No SOS alerts yet. Tap the button above to test.</li>';
    return;
  }

  list.innerHTML = '';

  alerts.slice(-5).reverse().forEach(alert => {
    const li = document.createElement('li');
    const timeAgo = getTimeAgo(alert.time);
    li.textContent = `#${alert.id} • ${alert.location} • ${alert.trigger} • ${timeAgo}`;
    list.appendChild(li);
  });
}

function getTimeAgo(isoString) {
  const now = new Date();
  const then = new Date(isoString);
  const diffMs = now - then;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${diffDay}d ago`;
}

// ----- SOS Button Click -----
const sosBtn = document.getElementById('sosBtn');
if (sosBtn) {
  sosBtn.addEventListener('click', () => {
    sendSOS('Button');
  });
}

// ----- Contact Form Handler -----
function handleContact(event) {
  event.preventDefault();

  const name = document.getElementById('contactName').value;
  const email = document.getElementById('contactEmail').value;
  const message = document.getElementById('contactMessage').value;
  const resultEl = document.getElementById('contactResult');

  if (name && email && message) {
    resultEl.innerText = '✅ Message sent! We\'ll get back to you soon.';
    resultEl.style.color = '#2ecc71';

    // Reset form
    document.getElementById('contactForm').reset();

    setTimeout(() => {
      resultEl.innerText = '';
    }, 5000);
  }

  return false;
}

// ----- Keyboard Shortcut: Press 'S' three times to send SOS -----
let keyBuffer = [];
document.addEventListener('keydown', (e) => {
  // Don't trigger when typing in input fields
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  if (e.key.toLowerCase() === 's') {
    keyBuffer.push(Date.now());
    // Keep only last 3 presses
    keyBuffer = keyBuffer.slice(-3);

    // If 3 'S' presses within 2 seconds
    if (keyBuffer.length === 3 && (keyBuffer[2] - keyBuffer[0]) < 2000) {
      sendSOS('Keyboard (SSS)');
      keyBuffer = [];
    }
  }
});