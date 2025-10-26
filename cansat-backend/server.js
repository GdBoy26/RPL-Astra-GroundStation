const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const WebSocket = require('ws');
const PORT_NAME = 'COM5'; // (e.g., 'COM3' on Windows or '/dev/ttyUSB0' on Linux)

const BAUD_RATE = 115200;  // This matches your ESP32's baud rate
const WSS_PORT = 8080;     // This is the port your React app will connect to

// --- 1. Set up WebSocket Server ---
const wss = new WebSocket.Server({ port: WSS_PORT });
const clients = new Set(); // Stores all connected React clients

console.log(`WebSocket Server started on ws://localhost:${WSS_PORT}`);

wss.on('connection', (ws) => {
    console.log('[WSS] Client connected.');
    clients.add(ws); // Add new client to our list

    ws.on('message', (message) => {
        const command = message.toString();
        
        // Log what we received from React
        console.log('[WSS] Received command from client:', command);

        // Check if the serial port is open and write the command
        if (serialPort.isOpen) {
            serialPort.write(command, (err) => {
                if (err) {
                    return console.error('[Serial] Error on write:', err.message);
                }
                console.log('[Serial] Command sent to ESP32:', command);
            });
        } else {
            console.error('[Serial] Port not open. Cannot send command.');
        }
    });

    ws.on('close', () => {
        console.log('[WSS] Client disconnected.');
        clients.delete(ws); // Remove client from list
    });

    ws.on('error', (err) => {
        console.error('[WSS] Client Error:', err.message);
    });
});

// Function to broadcast data to all connected clients
function broadcast(data) {
    clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(data);
        }
    });
}

// --- 2. Set up Serial Port Connection ---
const serialPort = new SerialPort({
    path: PORT_NAME,
    baudRate: BAUD_RATE,
});

// Use a parser to read data line by line
const parser = serialPort.pipe(new ReadlineParser({ delimiter: '\n' }));

serialPort.on('open', () => {
    console.log(`[Serial] Port ${PORT_NAME} opened at ${BAUD_RATE} bps.`);
});

// --- 3. The Bridge: Read Serial -> Broadcast to WebSocket ---
parser.on('data', (data) => {
    // We received a clean line of CSV data from the ESP32
    const csvString = data.trim();
    
    // Log it to the Node.js console
    console.log('[Serial] Data In:', csvString);
    
    // Send it to all connected React clients
    broadcast(csvString);
});

serialPort.on('error', (err) => {
    console.error('[Serial] Error: ', err.message);
    console.error('---');
    console.error('Did you remember to set the correct PORT_NAME in server.js?');
    console.error('---');
});

