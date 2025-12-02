// Interactive Real Estate Table - Main Server
// Polls Proxmark3 for NFC tags and broadcasts to displays

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const ProxmarkReader = require('./proxmarkReader');
const LEDController = require('./ledController');
const properties = require('./properties.json');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Configuration
const CONFIG = {
  port: 3000,
  proxmarkPath: '/Users/rokasambrazaitis/proxmark3/client/proxmark3',
  proxmarkPort: '/dev/tty.usbmodem1301',  // Proxmark3 serial port on macOS
  pollInterval: 300,    // ms between tag reads
  ledSerialPort: null,   // Set to '/dev/tty.usbserial-XXX' if using ESP32 LEDs
};

// State
let currentTag = null;
let connectedDisplays = new Map();

// Initialize Proxmark reader
const reader = new ProxmarkReader(CONFIG.proxmarkPath, CONFIG.proxmarkPort);

// Initialize LED controller (optional)
let ledController = null;
if (CONFIG.ledSerialPort) {
  ledController = new LEDController(CONFIG.ledSerialPort);
}

// Serve static files for displays
app.use(express.static(path.join(__dirname, '../display')));

// Serve content files (videos, images, floor plans)
app.use('/content', express.static(path.join(__dirname, '../content')));

// API endpoint to get current state
app.get('/api/state', (req, res) => {
  res.json({
    currentTag,
    property: currentTag ? properties.tags[currentTag] : null,
  });
});

// API endpoint to list all properties
app.get('/api/properties', (req, res) => {
  res.json(properties);
});

// WebSocket connection handler
wss.on('connection', (ws, req) => {
  const displayId = new URL(req.url, 'http://localhost').searchParams.get('display') || 'unknown';
  console.log(`Display connected: ${displayId}`);
  connectedDisplays.set(ws, displayId);

  // Send current state on connect
  ws.send(JSON.stringify({
    event: 'CONNECTED',
    displayId,
    currentTag,
    property: currentTag ? properties.tags[currentTag] : null,
  }));

  ws.on('close', () => {
    console.log(`Display disconnected: ${displayId}`);
    connectedDisplays.delete(ws);
  });

  ws.on('error', (err) => {
    console.error(`WebSocket error (${displayId}):`, err.message);
  });
});

// Broadcast to all connected displays
function broadcast(message) {
  const payload = JSON.stringify(message);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

// Handle tag detection
reader.on('tag_detected', (data) => {
  const uid = data.uid.replace(/\s/g, '').toUpperCase();
  
  if (uid !== currentTag) {
    console.log(`\n✅ Tag detected: ${uid}`);
    currentTag = uid;

    const property = properties.tags[uid] || {
      name: 'Unknown Property',
      description: 'This tag is not mapped to a property',
      uid: uid,
    };

    console.log(`   Property: ${property.name}`);

    // Trigger LED success animation
    if (ledController) {
      ledController.activate(0);
    }

    // Broadcast to displays
    broadcast({
      event: 'TAG_PLACED',
      uid,
      property,
      timestamp: Date.now(),
    });
  }
});

reader.on('tag_removed', () => {
  if (currentTag) {
    console.log(`\n❌ Tag removed: ${currentTag}`);
    console.log(`   Returning to waiting screen...`);
    const previousTag = currentTag;
    currentTag = null;

    // Deactivate LED
    if (ledController) {
      ledController.deactivate(0);
    }

    // Broadcast to displays
    broadcast({
      event: 'TAG_REMOVED',
      uid: previousTag,
      timestamp: Date.now(),
    });
  }
});

reader.on('error', (err) => {
  console.error('Proxmark reader error:', err.message);
});

// Start everything
async function start() {
  console.log('');
  console.log('╔══════════════════════════════════════════════════════╗');
  console.log('║     Interactive Real Estate Table Server             ║');
  console.log('╚══════════════════════════════════════════════════════╝');
  console.log('');

  // Start Proxmark polling
  try {
    await reader.startPolling(CONFIG.pollInterval);
    console.log(`✅ Proxmark3 connected and polling (${CONFIG.pollInterval}ms interval)`);
  } catch (err) {
    console.error('❌ Failed to start Proxmark reader:', err.message);
    console.log('   Server will run without tag detection (demo mode)');
  }

  // Start HTTP/WebSocket server on all interfaces (0.0.0.0)
  server.listen(CONFIG.port, '0.0.0.0', () => {
    // Get local IP for display
    const { networkInterfaces } = require('os');
    const nets = networkInterfaces();
    let localIP = 'localhost';
    for (const name of Object.keys(nets)) {
      for (const net of nets[name]) {
        if (net.family === 'IPv4' && !net.internal) {
          localIP = net.address;
          break;
        }
      }
    }

    console.log('');
    console.log(`🌐 Server running on:`);
    console.log(`   Local:   http://localhost:${CONFIG.port}`);
    console.log(`   Network: http://${localIP}:${CONFIG.port}`);
    console.log('');
    console.log('📺 Display URLs (use network IP for other devices):');
    console.log(`   All Screens:    http://${localIP}:${CONFIG.port}`);
    console.log(`   Screen 1 (3D):  http://${localIP}:${CONFIG.port}?display=screen1`);
    console.log(`   Screen 2 (Data):http://${localIP}:${CONFIG.port}?display=screen2`);
    console.log(`   Screen 3 (Map): http://${localIP}:${CONFIG.port}?display=screen3`);
    console.log('');
    console.log('📍 Registered Tags:');
    Object.entries(properties.tags).forEach(([uid, prop]) => {
      console.log(`   ${uid} → ${prop.name}`);
    });
    console.log('');
    console.log('🔍 Waiting for NFC tags...');
    console.log('   Place a tag on the Proxmark3 antenna');
    console.log('');
  });
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\nShutting down...');
  reader.stopPolling();
  if (ledController) {
    ledController.close();
  }
  server.close();
  process.exit(0);
});

start();