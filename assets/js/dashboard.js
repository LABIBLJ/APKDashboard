const BROKER_URL = 'wss://broker.emqx.io:8084/mqtt';
const TOPIC_GAS = 'iot/safety/gas';
const TOPIC_FLAME = 'iot/safety/flame';
const TOPIC_STATUS = 'iot/safety/status';
const THRESHOLD = 1500;
const MAX_POINTS = 20;
const MAX_LOGS = 30;

let logCount = 0;

const gasValue = document.getElementById('gasValue');
const gasBar = document.getElementById('gasBar');
const gasStateText = document.getElementById('gasStateText');
const gasStateDot = document.getElementById('gasStateDot');
const flameReading = document.querySelector('.flame-reading');
const statusBox = document.getElementById('statusBox');
const statusText = document.getElementById('statusText');
const statusCaption = document.getElementById('statusCaption');
const buzzerText = document.getElementById('buzzerText');
const logBody = document.getElementById('logBody');
const alertContainer = document.getElementById('alertContainer');
const sensorState = { gasHigh: false, flame: false, reported: 'safe' };
let currentAlertLevel = 'safe';

const chartContext = document.getElementById('gasChart').getContext('2d');
const gasChart = new Chart(chartContext, {
  type: 'line',
  data: {
    labels: [],
    datasets: [
      {
        label: 'Gas (ADC)',
        data: [],
        borderColor: '#5d9b78',
        backgroundColor: 'rgba(93, 155, 120, 0.12)',
        borderWidth: 2,
        pointRadius: 2,
        pointHoverRadius: 4,
        pointBackgroundColor: '#5d9b78',
        tension: 0.25,
        fill: true
      },
      {
        label: 'Batas (1500)',
        data: [],
        borderColor: '#d59833',
        borderWidth: 1,
        borderDash: [5, 5],
        pointRadius: 0,
        fill: false
      }
    ]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: {
      intersect: false,
      mode: 'index'
    },
    scales: {
      x: {
        grid: { color: 'rgba(91, 116, 99, 0.09)' },
        ticks: {
          color: '#89958d',
          maxRotation: 0,
          font: { family: 'DM Mono, Consolas, monospace', size: 9 }
        }
      },
      y: {
        min: 0,
        max: 4095,
        grid: { color: 'rgba(91, 116, 99, 0.09)' },
        ticks: {
          color: '#89958d',
          font: { family: 'DM Mono, Consolas, monospace', size: 9 }
        }
      }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#26342c',
        borderColor: '#dce7de',
        borderWidth: 1,
        titleColor: '#ffffff',
        bodyColor: '#c9e7d2',
        padding: 10
      }
    }
  }
});

function pushChart(value) {
  const time = new Date().toLocaleTimeString('id-ID', { hour12: false });
  gasChart.data.labels.push(time);
  gasChart.data.datasets[0].data.push(value);
  gasChart.data.datasets[1].data.push(THRESHOLD);

  if (gasChart.data.labels.length > MAX_POINTS) {
    gasChart.data.labels.shift();
    gasChart.data.datasets[0].data.shift();
    gasChart.data.datasets[1].data.shift();
  }

  gasChart.update();
}

function addLog(topic, payload) {
  if (logCount === 0) logBody.replaceChildren();

  const time = new Date().toLocaleTimeString('id-ID', { hour12: false });
  const row = document.createElement('tr');
  const timeCell = document.createElement('td');
  const topicCell = document.createElement('td');
  const payloadCell = document.createElement('td');

  timeCell.textContent = time;
  topicCell.textContent = topic;
  payloadCell.textContent = payload;
  row.append(timeCell, topicCell, payloadCell);
  logBody.prepend(row);
  logCount++;

  while (logBody.children.length > MAX_LOGS) {
    logBody.lastElementChild.remove();
  }
}

function clearLogs() {
  const row = document.createElement('tr');
  const cell = document.createElement('td');
  row.className = 'empty-row';
  cell.colSpan = 3;
  cell.textContent = 'Log dibersihkan.';
  row.appendChild(cell);
  logBody.replaceChildren(row);
  logCount = 0;
}

function updateGas(value) {
  gasValue.textContent = value;
  const percentage = Math.min(100, Math.max(0, (value / 4095) * 100));
  gasBar.style.width = percentage + '%';
  const gasHigh = value > THRESHOLD;
  gasBar.classList.toggle('is-warning', gasHigh);
  if (gasStateText) gasStateText.textContent = gasHigh ? 'Waspada' : 'Normal';
  if (gasStateDot) {
    gasStateDot.classList.toggle('safe-dot', !gasHigh);
    gasStateDot.classList.toggle('warning-dot', gasHigh);
  }
  gasBar.parentElement.setAttribute('aria-valuenow', Math.min(4095, Math.max(0, value)));
  sensorState.gasHigh = gasHigh;
  pushChart(value);
  updateOverallStatus();
}

function updateFlame(payload) {
  const text = document.getElementById('flameText');
  const description = document.getElementById('flameSub');
  const normalized = payload.toUpperCase();
  const isFire = /^(1|LOW|FIRE|FLAME|API)$/.test(normalized)
    || /API TERDETEKSI|FIRE DETECTED|FLAME DETECTED|DETECTED/.test(normalized);

  flameReading.classList.toggle('is-danger', isFire);
  sensorState.flame = isFire;
  if (isFire) {
    text.textContent = 'API TERDETEKSI';
    description.textContent = 'Segera periksa sumber api!';
  } else {
    text.textContent = 'AMAN';
    description.textContent = 'Tidak terdeteksi nyala api';
  }
  updateOverallStatus();
}

function updateStatus(payload) {
  const state = payload.toUpperCase();
  sensorState.reported = /API TERDETEKSI|BAHAYA|FIRE|DANGER|^API$/.test(state)
    ? 'danger'
    : /GAS TERDETEKSI|GAS TINGGI|WASPADA|WARNING|^GAS$/.test(state)
      ? 'warning'
      : 'safe';
  updateOverallStatus();
}

function updateOverallStatus() {
  const level = sensorState.flame || sensorState.reported === 'danger'
    ? 'danger'
    : sensorState.gasHigh || sensorState.reported === 'warning'
      ? 'warning'
      : 'safe';

  statusBox.dataset.state = level;
  if (level === 'danger') {
    statusText.textContent = 'BAHAYA API';
    if (statusCaption) statusCaption.textContent = 'Potensi kebakaran terdeteksi. Segera periksa kondisi ruangan.';
    buzzerText.innerHTML = 'BUZZER <strong>KONSTAN</strong>';
  } else if (level === 'warning') {
    statusText.textContent = 'WASPADA GAS';
    if (statusCaption) statusCaption.textContent = 'Kadar gas melewati batas aman. Periksa ventilasi ruangan.';
    buzzerText.innerHTML = 'BUZZER <strong>BEEP</strong>';
  } else {
    statusText.textContent = 'AMAN';
    if (statusCaption) statusCaption.textContent = 'Tidak ada ancaman terdeteksi. Ruangan dalam kondisi baik.';
    buzzerText.innerHTML = 'BUZZER <strong>MATI</strong>';
  }

  if (level !== currentAlertLevel && level !== 'safe') {
    const title = level === 'danger' ? 'Bahaya api terdeteksi' : 'Kadar gas melewati batas';
    const message = level === 'danger'
      ? 'Segera periksa sumber api dan utamakan keselamatan.'
      : 'Kadar gas melewati 1.500 ADC. Periksa ventilasi ruangan.';
    showAlert(level, title, message);
  }
  currentAlertLevel = level;
}

function showAlert(level, title, message) {
  let container = alertContainer;
  if (!container) {
    container = document.createElement('div');
    container.id = 'alertContainer';
    container.className = 'alert-container';
    container.setAttribute('aria-live', 'assertive');
    container.setAttribute('aria-atomic', 'false');
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = 'alert-toast';
  toast.dataset.level = level;

  const dot = document.createElement('span');
  dot.className = 'toast-dot';
  dot.setAttribute('aria-hidden', 'true');
  const copy = document.createElement('span');
  copy.className = 'toast-copy';
  const heading = document.createElement('strong');
  const description = document.createElement('span');
  heading.textContent = title;
  description.textContent = message;
  copy.append(heading, description);
  const time = document.createElement('time');
  time.className = 'toast-time';
  time.textContent = new Date().toLocaleTimeString('id-ID', { hour12: false });
  toast.append(dot, copy, time);
  container.prepend(toast);

  while (container.children.length > 3) {
    container.lastElementChild.remove();
  }
  window.setTimeout(() => toast.remove(), 7000);

  if ('Notification' in window && Notification.permission === 'granted') {
    const notification = new Notification(title, { body: message, tag: 'safehome-' + level });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  }
}

function setupNotifications() {
  const button = document.getElementById('notificationToggle');
  const label = document.getElementById('notificationLabel');

  if (!button || !label) return;

  if (!('Notification' in window)) {
    button.disabled = true;
    button.title = 'Browser ini tidak mendukung notifikasi desktop.';
    label.textContent = 'Notif tidak didukung';
    return;
  }

  function reflectPermission() {
    const enabled = Notification.permission === 'granted';
    button.classList.toggle('is-enabled', enabled);
    button.setAttribute('aria-label', enabled ? 'Notifikasi browser aktif' : 'Aktifkan notifikasi browser');
    label.textContent = enabled ? 'Notif aktif' : Notification.permission === 'denied' ? 'Notif diblokir' : 'Aktifkan notif';
  }

  reflectPermission();
  button.addEventListener('click', () => {
    if (Notification.permission === 'denied') {
      button.title = 'Ubah izin notifikasi SafeHome melalui pengaturan situs di browser.';
      label.textContent = 'Cek izin browser';
      return;
    }
    Notification.requestPermission().then(reflectPermission).catch((error) => {
      console.error('Gagal meminta izin notifikasi browser:', error);
      label.textContent = 'Izin notif gagal';
    });
  });
}

document.getElementById('clearLogs').addEventListener('click', clearLogs);
setupNotifications();

// Koneksi MQTT Langsung
const dot = document.getElementById('connDot');
const connText = document.getElementById('connText');

try {
  const client = mqtt.connect(BROKER_URL, {
    clientId: 'web-' + Math.random().toString(16).slice(2, 10),
    clean: true,
    reconnectPeriod: 3000
  });

  client.on('connect', () => {
    dot.className = 'connection-dot is-connected';
    connText.textContent = 'Terhubung';
    client.subscribe([TOPIC_GAS, TOPIC_FLAME, TOPIC_STATUS]);
  });

  client.on('message', (topic, message) => {
    const payload = message.toString().trim();
    document.getElementById('lastUpdate').textContent =
      new Date().toLocaleTimeString('id-ID', { hour12: false });

    if (topic === TOPIC_GAS) {
      const value = parseInt(payload, 10);
      if (!isNaN(value)) updateGas(value);
    } else if (topic === TOPIC_FLAME) {
      updateFlame(payload);
    } else if (topic === TOPIC_STATUS) {
      updateStatus(payload);
    }
    addLog(topic, payload);
  });

  client.on('close', () => {
    dot.className = 'connection-dot is-disconnected';
    connText.textContent = 'Terputus';
  });

  client.on('error', () => {
    dot.className = 'connection-dot is-disconnected';
    connText.textContent = 'Gagal terhubung';
  });
} catch (error) {
  dot.className = 'connection-dot is-disconnected';
  connText.textContent = 'Preview Mode';
}
