// Proxmark3 Reader Module
// Polls Proxmark3 for HF (13.56MHz) NFC tags

const { execSync } = require('child_process');
const EventEmitter = require('events');

class ProxmarkReader extends EventEmitter {
  constructor(pm3Path = '/usr/local/bin/proxmark3', pm3Port = '/dev/tty.usbmodem1301') {
    super();
    this.pm3Path = pm3Path;
    this.pm3Port = pm3Port;
    this.polling = false;
    this.lastUID = null;
    this.consecutiveEmpty = 0;
    this.emptyThreshold = 1; // Trigger removal after just 1 empty read for faster response
  }

  async startPolling(intervalMs = 500) {
    // Test connection first
    const connected = await this.testConnection();
    if (!connected) {
      throw new Error('Cannot connect to Proxmark3');
    }

    this.polling = true;
    this.poll(intervalMs);
    return true;
  }

  stopPolling() {
    this.polling = false;
  }

  async testConnection() {
    try {
      const result = this.runCommand('hw ping');
      // Different PM3 versions output different messages
      return result.includes('Ping successful') || result.includes('Ping response received');
    } catch (err) {
      console.error('Proxmark test failed:', err.message);
      return false;
    }
  }

  async poll(intervalMs) {
    while (this.polling) {
      try {
        const uid = await this.readHFTag();

        if (uid) {
          this.consecutiveEmpty = 0;
          
          if (uid !== this.lastUID) {
            this.lastUID = uid;
            this.emit('tag_detected', { 
              uid, 
              zone: 0,
              timestamp: Date.now() 
            });
          }
        } else {
          this.consecutiveEmpty++;
          
          if (this.lastUID && this.consecutiveEmpty >= this.emptyThreshold) {
            this.emit('tag_removed', { 
              zone: 0,
              timestamp: Date.now() 
            });
            this.lastUID = null;
          }
        }
      } catch (err) {
        // Read errors are normal when no tag present
        this.consecutiveEmpty++;
        
        if (this.lastUID && this.consecutiveEmpty >= this.emptyThreshold) {
          this.emit('tag_removed', { 
            zone: 0,
            timestamp: Date.now() 
          });
          this.lastUID = null;
        }
      }

      await this.sleep(intervalMs);
    }
  }

  async readHFTag() {
    // Use 'hf 14a info' - faster than 'hf search' for MIFARE/ISO14443A tags
    const output = this.runCommand('hf 14a info');

    // Parse UID from output
    // Expected format: " UID : 8a 66 ee ac" (with spaces between bytes)
    const uidMatch = output.match(/UID\s*:\s*([a-f0-9]{2}(?:\s+[a-f0-9]{2})*)/i);

    if (uidMatch) {
      const uid = uidMatch[1].trim().replace(/\s+/g, '').toUpperCase();
      return uid;
    }

    return null;
  }

  async readLFTag() {
    // Alternative: read LF tags (125kHz)
    const output = this.runCommand('lf em 410x reader');
    
    const idMatch = output.match(/EM410x\s+ID\s*:\s*([A-F0-9]+)/i);
    
    if (idMatch) {
      return idMatch[1].trim();
    }
    
    return null;
  }

  runCommand(command) {
    try {
      // On macOS/Linux, proxmark3 takes the port as first arg and -c for commands
      const result = execSync(`"${this.pm3Path}" ${this.pm3Port} -c "${command}"`, {
        encoding: 'utf8',
        timeout: 10000,
        shell: true,
      });
      return result;
    } catch (err) {
      // execSync throws on non-zero exit, but output may still be useful
      if (err.stdout) {
        return err.stdout;
      }
      throw err;
    }
  }

  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

module.exports = ProxmarkReader;