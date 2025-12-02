// LED Controller Module
// Communicates with ESP32 via serial to control LED rings

const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const EventEmitter = require('events');

class LEDController extends EventEmitter {
  constructor(portPath, baudRate = 115200) {
    super();
    this.portPath = portPath;
    this.baudRate = baudRate;
    this.port = null;
    this.connected = false;

    if (portPath) {
      this.connect();
    }
  }

  async connect() {
    try {
      this.port = new SerialPort({
        path: this.portPath,
        baudRate: this.baudRate,
      });

      const parser = this.port.pipe(new ReadlineParser({ delimiter: '\n' }));

      this.port.on('open', () => {
        console.log(`LED Controller connected on ${this.portPath}`);
        this.connected = true;
        this.emit('connected');
      });

      parser.on('data', (data) => {
        console.log(`LED Controller: ${data.trim()}`);
        this.emit('data', data.trim());
      });

      this.port.on('error', (err) => {
        console.error('LED Controller error:', err.message);
        this.connected = false;
        this.emit('error', err);
      });

      this.port.on('close', () => {
        console.log('LED Controller disconnected');
        this.connected = false;
        this.emit('disconnected');
      });
    } catch (err) {
      console.error('Failed to connect LED Controller:', err.message);
      this.connected = false;
    }
  }

  sendCommand(command) {
    if (this.port && this.connected) {
      this.port.write(`${command}\n`);
    }
  }

  // Activate a zone with success animation (green pulsing)
  activate(zone) {
    this.sendCommand(`ZONE:${zone}:SUCCESS`);
  }

  // Deactivate a zone (back to idle blue)
  deactivate(zone) {
    this.sendCommand(`ZONE:${zone}:DEACTIVATE`);
  }

  // Set zone to specific color
  setColor(zone, hue, brightness = 255) {
    this.sendCommand(`ZONE:${zone}:COLOR:${hue}:${brightness}`);
  }

  // Flash a zone
  flash(zone, times = 3) {
    this.sendCommand(`ZONE:${zone}:FLASH:${times}`);
  }

  // Set all zones to idle state
  allIdle() {
    for (let i = 0; i < 6; i++) {
      this.deactivate(i);
    }
  }

  close() {
    if (this.port && this.port.isOpen) {
      this.port.close();
    }
  }
}

module.exports = LEDController;
