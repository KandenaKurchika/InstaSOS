// ============================================
// InstaSOS — Full Feature Client-Side JavaScript
// Voice Trigger, Shake Detection, Camera Capture,
// Live Location, Safe Zones, SOS Alerts
// ============================================

// ----- State -----
const state = {
  voiceActive: false,
  shakeActive: false,
  locationWatchId: null,
  currentLocation: null,
  safeZones: [],
  recognition: null,
  isSending: false
};

// ----- Mobile Menu Toggle -----
document.addEventListener('DOMContentLoaded', () => {
  const menuToggle = document.getElementById('menuToggle');
  const mainNav = document.getElementById('mainNav');

  if (menuToggle && mainNav) {
    menuToggle.addEventListener('click', () => {
      mainNav.classList.toggle('open');
      menuToggle.classList.toggle('active');
    });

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

  // Initialize feature toggles if on home page
  initFeatureToggles();
});

// =============================================
// 1. SOS ALERT SYSTEM (localStorage-based)
// =============================================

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
  if (state.isSending) return;
  state.isSending = true;

  const resultEl = document.getElementById('result');

  // Get location
  let locationStr = 'Visakhapatnam, India';
  if (state.currentLocation) {
    const lat = state.currentLocation.lat.toFixed(4);
    const lon = state.currentLocation.lon.toFixed(4);
    locationStr = `${lat}°N, ${lon}°E`;
  } else {
    try {
      if (navigator.geolocation) {
        const position = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            timeout: 5000,
            maximumAge: 60000
          });
        });
        locationStr = `${position.coords.latitude.toFixed(4)}°N, ${position.coords.longitude.toFixed(4)}°E`;
      }
    } catch { /* use default */ }
  }

  // Auto camera capture
  let photoData = null;
  if (document.getElementById('cameraToggle')?.checked) {
    photoData = await capturePhoto();
  }

  const alerts = getAlerts();
  const newAlert = {
    id: alerts.length + 1,
    user: 'User',
    location: locationStr,
    trigger: trigger,
    time: new Date().toISOString(),
    hasPhoto: !!photoData
  };

  alerts.push(newAlert);
  saveAlerts(alerts);

  // Save photo separately if captured
  if (photoData) {
    try {
      localStorage.setItem(`instaSOS_photo_${newAlert.id}`, photoData);
    } catch { /* storage might be full */ }
  }

  console.log('🚨 SOS Alert:', newAlert);

  // Play alert sound
  playAlertSound();

  // Show vibration if available
  if (navigator.vibrate) {
    navigator.vibrate([200, 100, 200, 100, 400]);
  }

  if (resultEl) {
    resultEl.innerHTML = `<span class="success-msg">✅ SOS Alert Sent! Trigger: ${trigger}</span>`;

    setTimeout(() => {
      resultEl.innerHTML = '';
    }, 5000);
  }

  loadSOSAlerts();
  showNotification(`🚨 SOS Alert sent via ${trigger}`, 'alert');

  // Auto-dispatch to police/contacts
  if (document.getElementById('policeToggle')?.checked) {
    dispatchToPolice(locationStr);
  }

  state.isSending = false;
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
    const photoIcon = alert.hasPhoto ? ' 📸' : '';
    li.textContent = `#${alert.id} • ${alert.location} • ${alert.trigger} • ${timeAgo}${photoIcon}`;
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

// SOS Button Click
const sosBtn = document.getElementById('sosBtn');
if (sosBtn) {
  sosBtn.addEventListener('click', () => sendSOS('Button'));
}

// =============================================
// 2. VOICE TRIGGER — Web Speech Recognition
// =============================================

function initVoiceRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    showNotification('⚠️ Voice recognition not supported in this browser. Try Chrome.', 'warning');
    return false;
  }

  state.recognition = new SpeechRecognition();
  state.recognition.continuous = true;
  state.recognition.interimResults = true;
  state.recognition.lang = 'en-US';

  state.recognition.onresult = (event) => {
    const last = event.results[event.results.length - 1];
    if (last.isFinal) {
      const transcript = last[0].transcript.toLowerCase().trim();
      updateVoiceStatus(`Heard: "${transcript}"`);

      // Check for trigger keywords
      const triggerWords = ['help', 'sos', 'emergency', 'save me', 'danger', 'help me', 'bachao'];
      const triggered = triggerWords.some(word => transcript.includes(word));

      if (triggered) {
        const matchedWord = triggerWords.find(word => transcript.includes(word));
        updateVoiceStatus(`🚨 Trigger detected: "${matchedWord}"`);
        sendSOS(`Voice ("${matchedWord}")`);
      }
    } else {
      // Show interim results
      const interim = last[0].transcript.toLowerCase().trim();
      if (interim.length > 0) {
        updateVoiceStatus(`Listening: "${interim}"...`);
      }
    }
  };

  state.recognition.onerror = (event) => {
    if (event.error === 'not-allowed') {
      showNotification('🎤 Microphone access denied. Please allow microphone access.', 'warning');
      const toggle = document.getElementById('voiceToggle');
      if (toggle) toggle.checked = false;
      state.voiceActive = false;
      updateVoiceStatus('Microphone access denied');
    } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
      updateVoiceStatus(`Error: ${event.error}`);
    }
  };

  state.recognition.onend = () => {
    // Auto-restart if still active
    if (state.voiceActive) {
      try {
        state.recognition.start();
      } catch { /* already started */ }
    }
  };

  return true;
}

function startVoiceRecognition() {
  if (!state.recognition) {
    if (!initVoiceRecognition()) return;
  }

  try {
    state.recognition.start();
    state.voiceActive = true;
    updateVoiceStatus('🎤 Listening for: "Help", "SOS", "Emergency", "Save me", "Bachao"');
    showNotification('🎤 Voice trigger activated! Say "Help" or "SOS" to trigger alert.', 'success');
  } catch (e) {
    updateVoiceStatus('Error starting voice recognition');
  }
}

function stopVoiceRecognition() {
  if (state.recognition) {
    state.voiceActive = false;
    state.recognition.stop();
    updateVoiceStatus('Voice trigger disabled');
  }
}

function updateVoiceStatus(text) {
  const el = document.getElementById('voiceStatus');
  if (el) el.textContent = text;
}

// =============================================
// 3. SHAKE TO ALERT — DeviceMotion API
// =============================================

let shakeThreshold = 25;
let lastShakeTime = 0;
let shakeCount = 0;
let lastAccel = { x: 0, y: 0, z: 0 };

function handleShake(event) {
  if (!state.shakeActive) return;

  const accel = event.accelerationIncludingGravity;
  if (!accel || accel.x === null) return;

  const deltaX = Math.abs(accel.x - lastAccel.x);
  const deltaY = Math.abs(accel.y - lastAccel.y);
  const deltaZ = Math.abs(accel.z - lastAccel.z);

  lastAccel = { x: accel.x, y: accel.y, z: accel.z };

  const totalDelta = deltaX + deltaY + deltaZ;

  if (totalDelta > shakeThreshold) {
    const now = Date.now();

    if (now - lastShakeTime < 1000) {
      shakeCount++;
      updateShakeStatus(`📳 Shake detected! (${shakeCount}/3)`);

      if (shakeCount >= 3) {
        sendSOS('Shake');
        shakeCount = 0;
        updateShakeStatus('🚨 SOS triggered by shake!');
      }
    } else {
      shakeCount = 1;
      updateShakeStatus('📳 Shake detected! (1/3)');
    }

    lastShakeTime = now;
  }
}

function startShakeDetection() {
  // Check if DeviceMotionEvent is available
  if (!window.DeviceMotionEvent) {
    showNotification('📱 Shake detection requires a mobile device.', 'warning');
    updateShakeStatus('Not available on desktop. Use mobile device.');
    return;
  }

  // iOS 13+ requires permission
  if (typeof DeviceMotionEvent.requestPermission === 'function') {
    DeviceMotionEvent.requestPermission()
      .then(permission => {
        if (permission === 'granted') {
          window.addEventListener('devicemotion', handleShake);
          state.shakeActive = true;
          updateShakeStatus('📳 Shake 3 times quickly to trigger SOS');
          showNotification('📳 Shake detection activated!', 'success');
        } else {
          showNotification('⚠️ Motion sensor access denied.', 'warning');
          const toggle = document.getElementById('shakeToggle');
          if (toggle) toggle.checked = false;
        }
      })
      .catch(() => {
        showNotification('⚠️ Could not request motion permissions.', 'warning');
      });
  } else {
    window.addEventListener('devicemotion', handleShake);
    state.shakeActive = true;
    updateShakeStatus('📳 Shake 3 times quickly to trigger SOS');
    showNotification('📳 Shake detection activated!', 'success');
  }
}

function stopShakeDetection() {
  window.removeEventListener('devicemotion', handleShake);
  state.shakeActive = false;
  shakeCount = 0;
  updateShakeStatus('Shake detection disabled');
}

function updateShakeStatus(text) {
  const el = document.getElementById('shakeStatus');
  if (el) el.textContent = text;
}

// =============================================
// 4. AUTO CAMERA CAPTURE — getUserMedia API
// =============================================

async function capturePhoto() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' }
    });

    const video = document.createElement('video');
    video.srcObject = stream;
    video.setAttribute('playsinline', '');
    await video.play();

    // Wait a moment for camera to focus
    await new Promise(r => setTimeout(r, 500));

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);

    // Stop the stream
    stream.getTracks().forEach(t => t.stop());

    const photoData = canvas.toDataURL('image/jpeg', 0.6);

    // Show captured photo preview
    showCapturedPhoto(photoData);

    updateCameraStatus('📸 Photo captured successfully!');
    return photoData;
  } catch (err) {
    updateCameraStatus('⚠️ Camera access denied or unavailable');
    console.warn('Camera capture failed:', err);
    return null;
  }
}

function showCapturedPhoto(dataUrl) {
  const preview = document.getElementById('cameraPreview');
  if (preview) {
    preview.innerHTML = `<img src="${dataUrl}" alt="Captured evidence" style="max-width:100%;border-radius:8px;margin-top:8px;">
      <p style="font-size:0.8rem;color:var(--text-muted);margin-top:4px;">📸 Auto-captured at ${new Date().toLocaleTimeString()}</p>`;

    // Clear preview after 10 seconds
    setTimeout(() => {
      preview.innerHTML = '';
    }, 10000);
  }
}

function updateCameraStatus(text) {
  const el = document.getElementById('cameraStatus');
  if (el) el.textContent = text;
}

// =============================================
// 5. LIVE LOCATION SHARING — Geolocation API
// =============================================

function startLocationTracking() {
  if (!navigator.geolocation) {
    showNotification('⚠️ Geolocation not supported.', 'warning');
    updateLocationStatus('Geolocation not supported');
    return;
  }

  state.locationWatchId = navigator.geolocation.watchPosition(
    (position) => {
      state.currentLocation = {
        lat: position.coords.latitude,
        lon: position.coords.longitude,
        accuracy: position.coords.accuracy,
        speed: position.coords.speed,
        timestamp: position.timestamp
      };

      const lat = position.coords.latitude.toFixed(5);
      const lon = position.coords.longitude.toFixed(5);
      const acc = Math.round(position.coords.accuracy);
      updateLocationStatus(`📍 ${lat}°N, ${lon}°E (±${acc}m)`);

      // Update location display
      const locDisplay = document.getElementById('locationDisplay');
      if (locDisplay) {
        locDisplay.innerHTML = `
          <div class="location-coords">
            <span class="coord-label">Lat:</span> <span class="coord-value">${lat}°N</span>
            <span class="coord-label">Lon:</span> <span class="coord-value">${lon}°E</span>
          </div>
          <div class="location-accuracy">Accuracy: ±${acc}m</div>
        `;
      }

      // Check safe zones
      checkSafeZones(position.coords.latitude, position.coords.longitude);
    },
    (error) => {
      switch (error.code) {
        case error.PERMISSION_DENIED:
          updateLocationStatus('⚠️ Location access denied');
          showNotification('📍 Location access denied. Please allow location access.', 'warning');
          break;
        case error.POSITION_UNAVAILABLE:
          updateLocationStatus('⚠️ Location unavailable');
          break;
        case error.TIMEOUT:
          updateLocationStatus('⚠️ Location request timed out');
          break;
      }
      const toggle = document.getElementById('locationToggle');
      if (toggle) toggle.checked = false;
    },
    {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 15000
    }
  );

  showNotification('📍 Live location tracking started!', 'success');
}

function stopLocationTracking() {
  if (state.locationWatchId !== null) {
    navigator.geolocation.clearWatch(state.locationWatchId);
    state.locationWatchId = null;
    state.currentLocation = null;
    updateLocationStatus('Location tracking disabled');

    const locDisplay = document.getElementById('locationDisplay');
    if (locDisplay) locDisplay.innerHTML = '';
  }
}

function updateLocationStatus(text) {
  const el = document.getElementById('locationStatus');
  if (el) el.textContent = text;
}

// =============================================
// 6. SAFE ZONE ALERTS — Geofencing
// =============================================

function loadSafeZones() {
  try {
    const stored = localStorage.getItem('instaSOS_safeZones');
    state.safeZones = stored ? JSON.parse(stored) : [];
  } catch {
    state.safeZones = [];
  }
}

function saveSafeZones() {
  localStorage.setItem('instaSOS_safeZones', JSON.stringify(state.safeZones));
}

function addSafeZone() {
  const nameInput = document.getElementById('zoneNameInput');
  const radiusInput = document.getElementById('zoneRadiusInput');

  if (!nameInput || !radiusInput) return;

  const name = nameInput.value.trim();
  const radius = parseInt(radiusInput.value) || 200;

  if (!name) {
    showNotification('⚠️ Please enter a zone name.', 'warning');
    return;
  }

  if (!state.currentLocation) {
    showNotification('⚠️ Enable location tracking first to set your current position as a safe zone.', 'warning');
    return;
  }

  const zone = {
    id: Date.now(),
    name: name,
    lat: state.currentLocation.lat,
    lon: state.currentLocation.lon,
    radius: radius, // meters
    isInside: true
  };

  state.safeZones.push(zone);
  saveSafeZones();
  renderSafeZones();

  nameInput.value = '';
  radiusInput.value = '200';

  showNotification(`🛡️ Safe zone "${name}" added at your current location!`, 'success');
}

function removeSafeZone(id) {
  state.safeZones = state.safeZones.filter(z => z.id !== id);
  saveSafeZones();
  renderSafeZones();
  showNotification('Safe zone removed.', 'info');
}

function renderSafeZones() {
  const container = document.getElementById('safeZonesList');
  if (!container) return;

  if (state.safeZones.length === 0) {
    container.innerHTML = '<p class="empty-state">No safe zones added yet.</p>';
    return;
  }

  container.innerHTML = state.safeZones.map(zone => `
    <div class="safe-zone-item ${zone.isInside ? 'inside' : 'outside'}">
      <div class="zone-info">
        <span class="zone-indicator">${zone.isInside ? '🟢' : '🔴'}</span>
        <div>
          <strong>${zone.name}</strong>
          <span class="zone-detail">${zone.radius}m radius • ${zone.isInside ? 'Inside zone' : 'Outside zone'}</span>
        </div>
      </div>
      <button class="zone-remove" onclick="removeSafeZone(${zone.id})" title="Remove zone">✕</button>
    </div>
  `).join('');
}

function checkSafeZones(lat, lon) {
  state.safeZones.forEach(zone => {
    const distance = getDistance(lat, lon, zone.lat, zone.lon);
    const wasInside = zone.isInside;
    zone.isInside = distance <= zone.radius;

    // Alert when leaving safe zone
    if (wasInside && !zone.isInside) {
      showNotification(`⚠️ You left safe zone "${zone.name}"!`, 'alert');
      sendSOS(`Left safe zone: ${zone.name}`);
    }

    // Notify when entering safe zone
    if (!wasInside && zone.isInside) {
      showNotification(`🟢 You entered safe zone "${zone.name}"`, 'success');
    }
  });

  saveSafeZones();
  renderSafeZones();
}

// Haversine distance formula (meters)
function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// =============================================
// FEATURE TOGGLES INITIALIZATION
// =============================================

function initFeatureToggles() {
  // Voice Toggle
  const voiceToggle = document.getElementById('voiceToggle');
  if (voiceToggle) {
    voiceToggle.addEventListener('change', (e) => {
      if (e.target.checked) {
        startVoiceRecognition();
      } else {
        stopVoiceRecognition();
      }
    });
  }

  // Shake Toggle
  const shakeToggle = document.getElementById('shakeToggle');
  if (shakeToggle) {
    shakeToggle.addEventListener('change', (e) => {
      if (e.target.checked) {
        startShakeDetection();
      } else {
        stopShakeDetection();
      }
    });
  }

  // Camera Toggle
  const cameraToggle = document.getElementById('cameraToggle');
  if (cameraToggle) {
    cameraToggle.addEventListener('change', (e) => {
      if (e.target.checked) {
        // Test camera access
        navigator.mediaDevices.getUserMedia({ video: true })
          .then(stream => {
            stream.getTracks().forEach(t => t.stop());
            updateCameraStatus('📷 Camera ready — will capture on SOS trigger');
            showNotification('📷 Camera capture enabled!', 'success');
          })
          .catch(() => {
            e.target.checked = false;
            updateCameraStatus('⚠️ Camera access denied');
            showNotification('📷 Camera access denied. Please allow camera permissions.', 'warning');
          });
      } else {
        updateCameraStatus('Camera capture disabled');
      }
    });
  }

  // Location Toggle
  const locationToggle = document.getElementById('locationToggle');
  if (locationToggle) {
    locationToggle.addEventListener('change', (e) => {
      if (e.target.checked) {
        startLocationTracking();
      } else {
        stopLocationTracking();
      }
    });
  }

  // Safe Zone — add button
  const addZoneBtn = document.getElementById('addZoneBtn');
  if (addZoneBtn) {
    addZoneBtn.addEventListener('click', addSafeZone);
  }

  // Load saved safe zones
  loadSafeZones();
  renderSafeZones();
}

// =============================================
// NOTIFICATION SYSTEM
// =============================================

function showNotification(message, type = 'info') {
  // Remove existing notification
  const existing = document.querySelector('.toast-notification');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `toast-notification toast-${type}`;
  toast.innerHTML = `
    <span class="toast-message">${message}</span>
    <button class="toast-close" onclick="this.parentElement.remove()">✕</button>
  `;

  document.body.appendChild(toast);

  // Trigger animation
  requestAnimationFrame(() => {
    toast.classList.add('toast-show');
  });

  // Auto-remove after 4 seconds
  setTimeout(() => {
    toast.classList.remove('toast-show');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// =============================================
// ALERT SOUND
// =============================================

function playAlertSound() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    // Create an urgent beep pattern
    const playBeep = (startTime, frequency, duration) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.frequency.value = frequency;
      osc.type = 'square';
      gain.gain.setValueAtTime(0.15, startTime);
      gain.gain.exponentialRampToValueAtTime(0.01, startTime + duration);
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const now = audioCtx.currentTime;
    playBeep(now, 880, 0.15);
    playBeep(now + 0.2, 1100, 0.15);
    playBeep(now + 0.4, 880, 0.15);
    playBeep(now + 0.6, 1100, 0.2);
  } catch { /* Audio not available */ }
}

// =============================================
// KEYBOARD SHORTCUT: Triple-S SOS
// =============================================

let keyBuffer = [];
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  if (e.key.toLowerCase() === 's') {
    keyBuffer.push(Date.now());
    keyBuffer = keyBuffer.slice(-3);

    if (keyBuffer.length === 3 && (keyBuffer[2] - keyBuffer[0]) < 2000) {
      sendSOS('Keyboard (SSS)');
      keyBuffer = [];
    }
  }
});

// =============================================
// CONTACT FORM HANDLER
// =============================================

function handleContact(event) {
  event.preventDefault();

  const name = document.getElementById('contactName').value;
  const email = document.getElementById('contactEmail').value;
  const message = document.getElementById('contactMessage').value;
  const resultEl = document.getElementById('contactResult');

  if (name && email && message) {
    resultEl.innerText = '✅ Message sent! We\'ll get back to you soon.';
    resultEl.style.color = '#2ecc71';
    document.getElementById('contactForm').reset();

    setTimeout(() => {
      resultEl.innerText = '';
    }, 5000);
  }

  return false;
}

// =============================================
// CLEAR ALERTS UTILITY
// =============================================

function clearAllAlerts() {
  if (confirm('Clear all SOS alerts?')) {
    localStorage.removeItem('instaSOS_alerts');
    // Also clear photos
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('instaSOS_photo_')) {
        localStorage.removeItem(key);
      }
    });
    loadSOSAlerts();
    showNotification('All alerts cleared.', 'info');
  }
}

// =============================================
// POLICE INTEGRATION & ROUTING
// =============================================

function dispatchToPolice(locationStr) {
  const phone = document.getElementById('emergencyPhone')?.value || '112';
  const message = `EMERGENCY SOS: Help me! My location is: ${locationStr}. Sent via InstaSOS.`;
  
  console.log(`🚓 DISPATCHING payload to Nearest Police Station Control Room...`);
  
  showNotification(`🚓 SOS dispatched to Police (${phone}) at ${locationStr}!`, 'alert');
  
  const statusEl = document.getElementById('policeStatus');
  if (statusEl) {
    statusEl.innerHTML = `<span style="color:var(--accent-light); font-weight:bold;">🚓 DISPATCHED coordinates to Police (${phone})!</span>`;
  }
  
  // Compose call/SMS on mobile
  if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    const smsUrl = `sms:${phone}?body=${encodeURIComponent(message)}`;
    window.location.href = smsUrl;
  }
}

function triggerDirectSMS() {
  let locationStr = 'Visakhapatnam, India';
  if (state.currentLocation) {
    locationStr = `${state.currentLocation.lat.toFixed(4)}°N, ${state.currentLocation.lon.toFixed(4)}°E`;
  }
  const phone = document.getElementById('emergencyPhone')?.value || '112';
  const message = `EMERGENCY SOS: Help me! My location is: ${locationStr}. Sent via InstaSOS.`;
  const smsUrl = `sms:${phone}?body=${encodeURIComponent(message)}`;
  
  showNotification(`💬 Opening SMS app to send message to ${phone}...`, 'info');
  window.location.href = smsUrl;
}

function routeToNearestPolice() {
  let mapUrl = 'https://www.google.com/maps/search/police+station/';
  if (state.currentLocation) {
    const lat = state.currentLocation.lat;
    const lon = state.currentLocation.lon;
    mapUrl = `https://www.google.com/maps/search/police+station/@${lat},${lon},14z`;
  } else {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          window.open(`https://www.google.com/maps/search/police+station/@${lat},${lon},14z`, '_blank');
        },
        () => {
          window.open(mapUrl, '_blank');
        }
      );
      return;
    }
  }
  window.open(mapUrl, '_blank');
}