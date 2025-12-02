# Interactive Real Estate Display Table

Physical interaction table for real estate showcasing. Place miniatures with NFC tags on the table to display property information across multiple screens.

## Hardware Requirements

- Proxmark3 Easy (or ACR122U NFC readers for production)
- NFC tags (MIFARE Classic, NTAG, etc.)
- 3 display screens
- Optional: ESP32 + WS2812B LED rings for visual feedback
- Optional: Speakers for audio feedback

## Your Current Tags

| Tag | UID | Mapped Property |
|-----|-----|-----------------|
| Bambu Lab chip | `6A0383A9` | Villa Aurora |
| Card #1 | `CB2491B3` | Modern Loft |
| Card #2 | `BBC645B3` | Garden Townhouse |

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Proxmark3 Path

Edit `server/index.js` and update the `CONFIG.proxmarkPath` if needed:

```javascript
const CONFIG = {
  port: 3000,
  proxmarkPath: 'pm3',  // or full path like 'C:\\path\\to\\pm3.exe'
  pollInterval: 500,
  ledSerialPort: null,  // Set to 'COM3' if using ESP32 LEDs
};
```

### 3. Start the Server

```bash
npm start
```

### 4. Open Displays

Open these URLs in browsers (or on separate screens):

- **All screens combined:** http://localhost:3000
- **Screen 1 (3D Model):** http://localhost:3000?display=screen1
- **Screen 2 (Data):** http://localhost:3000?display=screen2
- **Screen 3 (Map):** http://localhost:3000?display=screen3

## Adding New Tags

1. Scan the tag with Proxmark3:
   ```
   hf search
   ```

2. Note the UID (e.g., `AA BB CC DD`)

3. Add to `server/properties.json`:
   ```json
   "AABBCCDD": {
     "id": 4,
     "name": "New Property",
     "type": "villa",
     "floors": 2,
     ...
   }
   ```

4. Restart the server

## Project Structure

```
interactive-table/
├── server/
│   ├── index.js           # Main server
│   ├── proxmarkReader.js  # Proxmark3 polling
│   ├── ledController.js   # ESP32 LED control
│   └── properties.json    # Tag → property mapping
├── display/
│   └── index.html         # Display interface
├── package.json
└── README.md
```

## API Endpoints

- `GET /api/state` - Current tag and property
- `GET /api/properties` - All properties

## WebSocket Events

### Server → Display

```json
{
  "event": "TAG_PLACED",
  "uid": "6A0383A9",
  "property": { ... },
  "playSound": "scanSuccess"
}
```

```json
{
  "event": "TAG_REMOVED",
  "uid": "6A0383A9",
  "playSound": "scanRemove"
}
```

## Troubleshooting

### Proxmark3 not detected

1. Make sure `pm3` is in your PATH, or set full path in config
2. Check USB connection
3. Test manually: `pm3 -c "hw ping"`

### Tags not reading

1. Position tag directly on Proxmark3 antenna
2. For HF tags: `pm3 -c "hf search"`
3. For LF tags: `pm3 -c "lf search"`

### Display not updating

1. Check browser console for WebSocket errors
2. Verify server is running on port 3000
3. Check that UID in properties.json matches exactly (uppercase, no spaces)

## Next Steps for Production

1. Replace Proxmark3 with multiple ACR122U readers (one per zone)
2. Add ESP32 + LED rings for visual feedback
3. Integrate real 3D models (Three.js or Unreal Pixel Streaming)
4. Add actual floor plan images
5. Connect to property database
