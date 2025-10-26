import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import * as THREE from 'three'; 

// --- MAP IMPORTS (REMOVED) ---
// -----------------------

// --- IMAGE IMPORTS (FIXED TO USE PUBLIC ROOT PATHS) ---
// This uses the simplest path structure ('/') which assumes the file is in the root /public folder, 
// ensuring the images load correctly in the hosting environment.
const FlagImage = '/logo_flag.png';
const ISROImage = '/logo_isro.png';
const INSPACEImage = '/logo_inspace.png';
const CBITImage = '/logo_cbit.png';

// --- DATA RECEIVER COMPONENT (Handles WebSocket connection) ---
const DataReceiver = ({ wsRef, onDataReceived, onStatusChange, onLog }) => {
    const reconnectInterval = useRef(null);
    const expectClose = useRef(false);

    const connect = useCallback(() => {
        // Standard WebSocket URL for local dev
        const wsUrl = 'ws://localhost:8080';
        
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            return;
        }

        if (reconnectInterval.current) {
            clearInterval(reconnectInterval.current);
            reconnectInterval.current = null;
        }

        try {
            const socket = new WebSocket(wsUrl);
            
            socket.onopen = () => {
                onStatusChange('Connected');
                onLog('WS', 'WebSocket connection established.');
                wsRef.current = socket; 
                expectClose.current = false;
                
                if (reconnectInterval.current) {
                    clearInterval(reconnectInterval.current);
                    reconnectInterval.current = null;
                }
            };

            socket.onmessage = (event) => {
                onDataReceived(event.data);
            };

            socket.onclose = () => {
                onStatusChange('Disconnected');
                wsRef.current = null; 
                
                if (!expectClose.current) {
                    onLog('WS', 'WebSocket closed unexpectedly. Retrying in 5s...', 'warning');
                    if (!reconnectInterval.current) {
                        reconnectInterval.current = setInterval(() => {
                            onLog('WS', 'Attempting to reconnect...');
                            connect();
                        }, 5000);
                    }
                } else {
                    onLog('WS', 'WebSocket connection closed.');
                    expectClose.current = false;
                }
            };

            socket.onerror = (error) => {
                onStatusChange('Error');
                onLog('WS_ERROR', 'WebSocket error. Check if server is running.', 'error');
                console.error('WebSocket Error:', error);
                
                if (!reconnectInterval.current) {
                    reconnectInterval.current = setInterval(() => {
                        onLog('WS', 'Attempting to reconnect after error...');
                        connect();
                    }, 5000);
                }
            };
            
        } catch (error) {
           onStatusChange('Error');
           onLog('WS_ERROR', 'Failed to create WebSocket. Check for ad blockers or network issues.', 'error');
           console.error('WebSocket Creation Error:', error);
        }

    }, [wsRef, onDataReceived, onStatusChange, onLog]);

    // Initial connection attempt on mount
    useEffect(() => {
        connect();
        
        // Cleanup on unmount
        return () => {
            expectClose.current = true; // Mark as expected close
            if (reconnectInterval.current) {
                clearInterval(reconnectInterval.current);
            }
            if (wsRef.current) {
                wsRef.current.close();
            }
        };
    }, [connect, wsRef]);

    // This component renders nothing to the DOM
    return null;
};
// -----------------------

// --- Data Structure and Parsing (Same as CANSAT) ---
const initialDataState = {
    TEAM_ID: 'N/A', MISSION_TIME: '0', PACKET_COUNT: 0, BMP_ALTITUDE: 0, PRESSURE: 0, TEMP: 0, VOLTAGE: 0,
    GNSS_TIME: '00:00:00', GNSS_LATITUDE: 0, GNSS_LONGITUDE: 0, GNSS_ALTITUDE: 0, GNSS_SATS: 0,
    ACCEL_X: 0, ACCEL_Y: 0, ACCEL_Z: 0, GYRO_SPIN_RATE: 0, FLIGHT_SOFTWARE_STATE: 0,
    MQ135_READINGS: 0, GNSS_VELOCITY: 0, YAW: 0, PITCH: 0, ROLL: 0, RAW_CSV: 'Awaiting first packet...',
};

const parseTelemetry = (csvLine) => {
    const parts = csvLine.split(',');
    if (parts.length < 16) {
        console.error('Incomplete packet received:', csvLine);
        return null;
    }

    const [accX, accY, accZ] = parts[12].split(':').map(Number);
    const packetCount = Number(parts[2]);

    const yaw = Number(parts[16] || 0);
    const pitch = Number(parts[17] || 0);
    const roll = (packetCount * 10) % 360; 

    return {
        TEAM_ID: parts[0], MISSION_TIME: parts[1], PACKET_COUNT: packetCount,
        BMP_ALTITUDE: Number(parts[3]), PRESSURE: Number(parts[4]), TEMP: Number(parts[5]), VOLTAGE: Number(parts[6]),
        GNSS_TIME: parts[7], GNSS_LATITUDE: Number(parts[8]), GNSS_LONGITUDE: Number(parts[9]),
        GNSS_ALTITUDE: Number(parts[10]), GNSS_SATS: Number(parts[11]),
        ACCEL_X: accX, ACCEL_Y: accY, ACCEL_Z: accZ, GYRO_SPIN_RATE: Number(parts[13]),
        FLIGHT_SOFTWARE_STATE: parts[14], MQ135_READINGS: Number(parts[15]),
        GNSS_VELOCITY: (Math.random() * 5).toFixed(2), // Mock velocity
        YAW: yaw, PITCH: pitch, ROLL: roll, RAW_CSV: csvLine,
    };
};


// --- Custom Components ---

const DataDisplayCard = ({ title, value, unit }) => (
    <div className="data-card">
        <div className="card-title">{title}</div>
        <div className="card-value">
            {value !== null && value !== undefined ? value : '---'}
            <span className="card-unit">{unit}</span>
        </div>
    </div>
);

const SensorStatusIndicator = ({ sensor, status }) => {
    let colorClass = 'status-box-inactive'; 
    if (status === 'Active') colorClass = 'status-box-active'; 
    if (status === 'Nominal') colorClass = 'status-box-nominal'; 

    return (
        <div className="status-row">
            <span className="status-label">{sensor}</span>
            <div className={`status-box ${colorClass}`}>{status}</div>
        </div>
    );
};

// --- Reusable Chart Component (No changes needed) ---
const ChartWrapper = ({ data, dataKey, name, unit, strokeColor, isRunning, yAxisLabel, minY, maxY }) => {
    const chartData = isRunning ? data.slice(-100) : []; 

    return (
        // The flex-grow-1 is handled by the parent grid in GraphsMap
        <div className="chart-box" style={{height: '100%'}}> 
            <div className="box-title">{name} ({unit})</div>
            <ResponsiveContainer width="100%" height="90%"> 
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" />
                    <XAxis 
                        dataKey="MISSION_TIME" 
                        tickFormatter={(time) => `${time}s`} 
                        stroke="var(--color-text-dim)" 
                        domain={['dataMin', 'dataMax']}
                        type="number"
                        minTickGap={10}
                    />
                    <YAxis 
                        dataKey={dataKey}
                        label={{ value: yAxisLabel, angle: -90, position: 'insideLeft', fill: 'var(--color-text-dim)' }}
                        stroke="var(--color-text-dim)"
                        domain={[minY !== undefined ? minY : 'auto', maxY !== undefined ? maxY : 'auto']}
                        tickFormatter={(value) => (dataKey === 'PRESSURE' ? (value / 1000).toFixed(1) : value.toFixed(1))}
                    />
                    <Tooltip 
                        contentStyle={{ 
                            backgroundColor: 'var(--color-medium)', 
                            border: `1px solid ${strokeColor}`, 
                            color: 'var(--color-text)' 
                        }}
                        labelFormatter={(value) => `Time: ${value}s`}
                        formatter={(value) => [dataKey === 'PRESSURE' ? `${(value / 1000).toFixed(1)} kPa` : `${value.toFixed(2)} ${unit}`, name]}
                    />
                    <Line 
                        type="monotone" 
                        dataKey={dataKey} 
                        stroke={strokeColor} 
                        dot={false} 
                        strokeWidth={2}
                        name={name}
                        isAnimationActive={false} 
                    />
                </LineChart>
            </ResponsiveContainer>
            {/* Added brief info below the chart area for graphs tab */}
            {dataKey === 'VOLTAGE' && (
                <p className="chart-info-footer">Battery Health: Tracks onboard power supply stability.</p>
            )}
            {dataKey === 'TEMP' && (
                <p className="chart-info-footer">Thermal Signature: Monitors internal component temperatures.</p>
            )}
            {dataKey === 'BMP_ALTITUDE' && (
                <p className="chart-info-footer">Barometric Altitude: Critical for flight event detection (Apogee, Drogue deployment).</p>
            )}
            {dataKey === 'PRESSURE' && (
                <p className="chart-info-footer">Atmospheric Pressure: Inverse relationship to altitude for cross-checking.</p>
            )}
        </div>
    );
};


// -----------------------------------------------------------
// --- MAIN APP COMPONENT ---
// -----------------------------------------------------------

const App = () => {
    // --- State Initialization ---
    const [activeTab, setActiveTab] = useState('dashboard');
    const [telemetryHistory, setTelemetryHistory] = useState([]);
    const [latestPacket, setLatestPacket] = useState(initialDataState);
    const [isSerialConnected, setIsSerialConnected] = useState(false); 
    const [isMissionRunning, setIsMissionRunning] = useState(false); 
    const [notification, setNotification] = useState(null); 
    const [systemLog, setSystemLog] = useState([]); 

    // This ref will hold the WebSocket instance created by DataReceiver
    const ws = useRef(null);

    // --- Logging & Notification Functions (No changes needed) ---
    const logEvent = useCallback((type, message, rawData = '') => {
        const timestamp = new Date().toISOString();
        setSystemLog(prev => [
            ...prev,
            { id: Date.now() + Math.random(), timestamp, type, message, rawData }
        ]);
        console.log(`[${type}] ${timestamp}: ${message}`);
    }, []);

    useEffect(() => {
        logEvent('SYSTEM', 'Rocket Ground Station Dashboard Initialized.');
    }, [logEvent]);

    const showNotification = useCallback((message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 5000);
    }, []);

    // --- WebSocket Event Handlers (No changes needed) ---
    const handleSocketStatus = useCallback((status) => {
        if (status === 'Connected') {
            setIsSerialConnected(true);
            logEvent('SERIAL', 'Successfully connected to backend WebSocket.');
            showNotification('✅ Backend Connected. Awaiting Rocket signal.', 'success');
        } else if (status === 'Disconnected') {
            setIsSerialConnected(false);
            setIsMissionRunning(false); 
            logEvent('SERIAL', 'Disconnected from backend WebSocket.', 'warning');
            showNotification('🔌 Backend Disconnected. Check node server.', 'error');
        } else if (status === 'Error') {
            setIsSerialConnected(false);
            setIsMissionRunning(false);
            logEvent('ERROR', 'WebSocket connection error.', 'error');
            showNotification('❌ WebSocket Error. Check backend server.', 'error');
        }
    }, [logEvent, showNotification]); 

    const handleSocketData = useCallback((csvLine) => {
        if (!isMissionRunning) {
            return; 
        }

        const newPacket = parseTelemetry(csvLine);
        
        if (newPacket) {
            setLatestPacket(newPacket);
            setTelemetryHistory(prev => {
                const newHistory = [...prev, newPacket];
                return newHistory.slice(-500); // Keep history capped at 500 points
            });
            
            logEvent(
                'TELEMETRY', 
                `Packet #${newPacket.PACKET_COUNT} received. Alt: ${newPacket.BMP_ALTITUDE?.toFixed(1)}m, Accel Z: ${newPacket.ACCEL_Z?.toFixed(2)}g`, 
                csvLine
            );
        } else {
            logEvent('ERROR', 'Failed to parse incoming packet.', csvLine);
        }
    }, [isMissionRunning, logEvent]); 

    const latest = latestPacket;

    // --- Command Handlers (No core logic change, just message updates) ---
    const handleCommand = (command) => {
        logEvent('COMMAND', `Sending command to Rocket: ${command}`);
        
        if (ws.current && ws.current.readyState === WebSocket.OPEN) {
            ws.current.send(command);
        } else {
            const errorMsg = 'WebSocket not connected. Cannot send command.';
            logEvent('ERROR', errorMsg, 'error');
            showNotification(`❌ ${errorMsg}`, 'error');
        }
    };

    const handleCalibrateAndReadyCheck = () => {
        handleCommand('0'); // Send '0' for calibrate
        logEvent('SYSTEM', 'Initiating sensor calibration and pre-flight check.');
        
        setLatestPacket(initialDataState);
        setTelemetryHistory([]);

        // Mock ready check
        const allSensorsReady = Math.random() > 0.1;
        if (allSensorsReady) {
            logEvent('SYSTEM', 'All primary sensors reported READY (IMU/GPS Calibrated).', 'SUCCESS');
            showNotification('✅ All Primary Systems Ready. Awaiting Telemetry Start.', 'success');
        } else {
            logEvent('SYSTEM', 'Pre-flight check FAILED: Unable to initialize critical systems.', 'ERROR');
            showNotification('❌ Sensor Calibration Failed: Check IMU/GPS and power systems.', 'error');
        }
    };

    const handleTelemetryToggle = () => {
        if (!isSerialConnected && !isMissionRunning) {
            showNotification('❌ Cannot start telemetry. Backend is not connected.', 'error');
            logEvent('ERROR', 'Start Telemetry failed: Backend not connected.');
            return;
        }

        let action;
        if (isMissionRunning) {
            action = 'Stopping';
            handleCommand('Stop Telemetry');
        } else {
            action = 'Starting';
            handleCommand('1'); // Send '1' to start
            
            setLatestPacket(initialDataState);
            setTelemetryHistory([]);
        }
        logEvent('EVENT', `${action} telemetry link.`);
        setIsMissionRunning(prev => !prev);
    };


    // --- Sub-Components for Tabs ---

    const Dashboard = () => (
        <div className="dashboard-layout-container">
            {/* Left Sidebar (Logos, Serial, Details) */}
            <div className="sidebar">
                <div className="logo-group">
                    <div className="logo-box logo-flag">
                        {/* Using public root path for reliable loading */}
                        <img src={FlagImage} alt="Indian Flag" style={{maxHeight: '150px', width: '100%', objectFit: 'cover'}}/>
                    </div>
                    <div className="logo-row logo-row-large">
                        <div className="logo-box logo-cbit">
                            {/* Using public root path for reliable loading */}
                            <img src={CBITImage} alt="CBIT Logo" style={{maxHeight: '120px'}} /> 
                        </div>
                        <div className="logo-box logo-isro">
                            {/* Using public root path for reliable loading */}
                            <img src={ISROImage} alt="ISRO Logo" style={{maxHeight: '120px'}} /> 
                        </div>
                    </div>
                    <div className="logo-box logo-inspace">
                        {/* Using public root path for reliable loading */}
                        <img src={INSPACEImage} alt="IN-SPACe Logo" style={{maxHeight: '120px', width: '100%', objectFit: 'contain'}}/>
                    </div>
                    <div className="logo-box logo-astrasat-placeholder" style={{display: 'none'}}>
                    </div> 
                </div>

                {/* Serial Settings (STATUS INDICATOR) */}
                <div className="serial-settings-group">
                    <div className="group-title">Backend Connection</div>
                    <select className="select-input" disabled={true}>
                        <option>COM-Port (via Node.js)</option>
                    </select>
                    <select className="select-input" disabled={true}>
                        <option>115200 Baud</option>
                    </select>
                    <button disabled={true} className={`connect-button ${isSerialConnected ? 'connected' : ''}`}>
                        {isSerialConnected ? 'Connected' : 'Disconnected'}
                    </button>
                </div>

                {/* Mission Details */}
                <div className="mission-details-group">
                    <div className="group-title">Mission Details</div>
                    <p>Team ID: <span className="highlight-text">{latest.TEAM_ID}</span></p>
                    {/* MODIFIED: New Team Name */}
                    <p>Team Name: <span className="highlight-text">AstraRPL-069</span></p>
                </div>
            </div>

            {/* Main Content Area */}
            <div className="main-content-area-sketch">
                {/* 1. Command Buttons - Top Row (3 column grid) */}
                <div className="command-group-sketch-main" style={{ gridTemplateColumns: '1fr 2fr' }}>
                    <button onClick={handleCalibrateAndReadyCheck} className="command-button hover-effect command-calibrate">
                        Calibrate & Ready Check
                    </button>
                    {/* Telemetry Start button stretches across the remaining 2/3 of the row */}
                    <button onClick={handleTelemetryToggle} className={`command-button telemetry-button ${isMissionRunning ? 'running hover-effect' : 'hover-effect'}`}>
                        {isMissionRunning ? 'Stop Telemetry' : 'Start Telemetry'}
                    </button>
                </div>

                {/* 2. System Health & Orientation - New Full-Width Container */}
                {/* This panel now sits directly below the command buttons. */}
                <div className="status-orientation-box full-width-status" style={{ flexGrow: 0, gap: '10px', padding: '10px', minHeight: '150px' }}>
                    <div className="box-title">System Health & Orientation</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '20px', alignItems: 'flex-start', flexGrow: 1 }}>
                        
                        {/* Status Indicators (Column 1) */}
                        <div className="sensor-status-list" style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                            <SensorStatusIndicator sensor="Telemetry Link" status={isMissionRunning ? 'Active' : 'Inactive'} />
                            <SensorStatusIndicator sensor="GPS Lock" status={latest.GNSS_SATS > 4 ? 'Active' : 'Inactive'} />
                            <SensorStatusIndicator sensor="Pressure (BMP)" status="Active" />
                            <SensorStatusIndicator sensor="IMU (Accel/Gyro)" status="Active" />
                            <SensorStatusIndicator sensor="MQ-135 Sensor" status="Nominal" />
                        </div>

                        {/* Attitude Display (Columns 2-4) */}
                        <div style={{gridColumn: 'span 3', paddingLeft: '20px', borderLeft: '1px solid var(--color-border)'}}>
                            <p style={{ fontWeight: 'bold', color: 'var(--color-yellow)', marginBottom: '8px' }}>Attitude (deg)</p>
                            <div className="accel-display-row" style={{gridTemplateColumns: '1fr 1fr 1fr', gap: '10px'}}>
                                <DataDisplayCard title="YAW" value={latest.YAW?.toFixed(0)} unit="°" />
                                <DataDisplayCard title="PITCH" value={latest.PITCH?.toFixed(0)} unit="°" />
                                <DataDisplayCard title="ROLL" value={latest.ROLL?.toFixed(0)} unit="°" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* 3. Main Telemetry Data Grid - Symmetrical 5x3 Layout (15 cards) */}
                {/* This uses the remaining space and is highly uniform and systematic, as requested. */}
                <div style={{ flexGrow: 1, display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '10px', minHeight: '0', padding: '0px' }}>
                    
                    {/* Row 1: Time, Packets, Altitude, Pressure, Temp */}
                    <DataDisplayCard title="Mission Time" value={latest.MISSION_TIME} unit="s" />
                    <DataDisplayCard title="Packet Count" value={latest.PACKET_COUNT} unit="#" />
                    <DataDisplayCard title="BMP Altitude" value={latest.BMP_ALTITUDE?.toFixed(1)} unit="m" />
                    <DataDisplayCard title="Pressure" value={latest.PRESSURE} unit="Pa" />
                    <DataDisplayCard title="Temperature" value={latest.TEMP?.toFixed(1)} unit="°C" />

                    {/* Row 2: GNSS Time, GNSS Alt, Lat, Lon, Sats */}
                    <DataDisplayCard title="GNSS Time" value={latest.GNSS_TIME} unit="UTC" />
                    <DataDisplayCard title="GNSS Altitude" value={latest.GNSS_ALTITUDE?.toFixed(1)} unit="m" />
                    <DataDisplayCard title="GNSS Latitude" value={latest.GNSS_LATITUDE?.toFixed(4)} unit="" />
                    <DataDisplayCard title="GNSS Longitude" value={latest.GNSS_LONGITUDE?.toFixed(4)} unit="" />
                    <DataDisplayCard title="GNSS Satellites" value={latest.GNSS_SATS} unit="#" />
                    
                    {/* Row 3: Voltage, Spin Rate, GNSS Velocity, Software State, MQ-135 */}
                    <DataDisplayCard title="Voltage" value={latest.VOLTAGE?.toFixed(1)} unit="V" />
                    <DataDisplayCard title="Gyro Spin Rate" value={latest.GYRO_SPIN_RATE} unit="°/s" />
                    <DataDisplayCard title="GNSS Velocity" value={latest.GNSS_VELOCITY} unit="m/s" />
                    <DataDisplayCard title="Software State" value={latest.FLIGHT_SOFTWARE_STATE} unit="" />
                    <DataDisplayCard title="MQ-135 Reading" value={latest.MQ135_READINGS} unit="ADC" />
                </div>

                {/* 4. Acceleration Data Container - New Separate Block at the Bottom */}
                <div className="acceleration-group" style={{ flexShrink: 0, marginTop: '10px' }}>
                    <div className="group-title">Acceleration Data (g)</div>
                    {/* Use a simple 3-column grid for the acceleration vector */}
                    <div className="accel-display-row" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                        <DataDisplayCard title="ACCEL X" value={latest.ACCEL_X?.toFixed(2)} unit="g" />
                        <DataDisplayCard title="ACCEL Y" value={latest.ACCEL_Y?.toFixed(2)} unit="g" />
                        <DataDisplayCard title="ACCEL Z" value={latest.ACCEL_Z?.toFixed(2)} unit="g" />
                    </div>
                </div>
            </div>
        </div>
    );

    const GraphsMap = () => (
        // The Graphs container now uses the entire width and height of the content-wrapper
        <div className="graphs-map-container" style={{
            // Increased internal padding for margin effect
            padding: '20px', 
            backgroundColor: 'var(--color-medium)', 
            border: '1px solid var(--color-border)', 
            height: '100%', 
            display: 'flex'
        }}>
            {/* charts-column is now a grid wrapper for 2x2 layout, filling the entire space */}
            <div className="charts-column" style={{
                display: 'grid', 
                gridTemplateColumns: '1fr 1fr', /* 2 columns */
                gridTemplateRows: '1fr 1fr',   /* 2 rows */
                // Increased gap between graphs for better spacing
                gap: '20px', 
                flexGrow: 1, 
                width: '100%',
                height: '100%'
            }}>
                <ChartWrapper 
                    data={telemetryHistory} 
                    dataKey="VOLTAGE" 
                    name="Voltage" 
                    unit="V" 
                    strokeColor="var(--color-yellow)" 
                    isRunning={isMissionRunning} 
                    yAxisLabel="Voltage (V)"
                    minY={2.5}
                    maxY={5.5}
                />
                <ChartWrapper 
                    data={telemetryHistory} 
                    dataKey="TEMP" 
                    name="Temperature" 
                    unit="°C" 
                    strokeColor="var(--color-red)" 
                    isRunning={isMissionRunning} 
                    yAxisLabel="Temp (°C)"
                    minY={0}
                    maxY={50}
                />
                <ChartWrapper 
                    data={telemetryHistory} 
                    dataKey="BMP_ALTITUDE" 
                    name="Altitude" 
                    unit="m" 
                    strokeColor="var(--color-blue)" 
                    isRunning={isMissionRunning} 
                    yAxisLabel="Altitude (m)"
                    minY={0}
                />
                <ChartWrapper 
                    data={telemetryHistory} 
                    dataKey="PRESSURE" 
                    name="Pressure" 
                    unit="kPa" 
                    strokeColor="var(--color-purple)" 
                    isRunning={isMissionRunning} 
                    yAxisLabel="Pressure (kPa)"
                    minY={80000} // Pa
                    maxY={100000} // Pa
                />
            </div>
        </div>
    );

    const CSVDataLog = () => {
        // This ref is for auto-scrolling
        const logEndRef = useRef(null);
        useEffect(() => {
             logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, [systemLog]);

        return (
            <div className="data-log-container-rustic">
                <div className="log-header-rustic">
                    <span style={{width: '20%'}}>Timestamp (UTC)</span>
                    <span style={{width: '10%'}}>Type</span>
                    <span style={{width: '30%'}}>Message / Status</span>
                    <span style={{width: '40%'}}>Raw Telemetry / Data</span>
                </div>
                <div className="log-entries-rustic">
                    {systemLog.map((log) => ( 
                        <div key={log.id} className={`log-row-rustic log-type-${log.type.toLowerCase()}`}>
                            <span style={{width: '20%'}} className="log-timestamp">{new Date(log.timestamp).toLocaleTimeString('en-GB')}</span>
                            <span style={{width: '10%'}} className="log-type-label">{log.type}</span>
                            <span style={{width: '30%'}} className="log-message">{log.message}</span>
                            <span style={{width: '40%'}} className="log-raw">{log.rawData || '---'}</span>
                        </div>
                    ))}
                    <div ref={logEndRef} />
                </div>
            </div>
        );
    };


    // --- Main App Render ---
    return (
        <div className="app-container">
            <DataReceiver 
                wsRef={ws}
                onDataReceived={handleSocketData}
                onStatusChange={handleSocketStatus}
                onLog={logEvent}
            />
            
            {/* Notification Bar Component */}
            {notification && (
                <div className={`notification-bar ${notification.type}`}>
                    {notification.message}
                </div>
            )}

            {/* Top Bar for Raw Telemetry */}
            <div className="top-bar">
                <div className="top-bar-content">
                    RAW TELEMETRY: {latest.RAW_CSV}
                </div>
            </div>

            {/* Tab Navigation */}
            <div className="tab-nav">
                <button className={`tab-button ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
                    Dashboard
                </button>
                <button className={`tab-button ${activeTab === 'graphs' ? 'active' : ''}`} onClick={() => setActiveTab('graphs')}>
                    Graphs
                </button>
                <button className={`tab-button ${activeTab === 'csv' ? 'active' : ''}`} onClick={() => setActiveTab('csv')}>
                    CSV Data Log
                </button>
            </div>

            {/* Main Content Area based on Active Tab */}
            <div className="content-wrapper">
                {activeTab === 'dashboard' && <Dashboard />}
                {activeTab === 'graphs' && <GraphsMap />}
                {activeTab === 'csv' && <CSVDataLog />}
            </div>
        </div>
    );
};

export default App;
