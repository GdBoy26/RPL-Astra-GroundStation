import { useEffect } from 'react';

/**
 * A headless component that manages the WebSocket connection
 * to the backend server.
 */
function DataReceiver({ wsRef, onDataReceived, onStatusChange, onLog }) {
  // This component no longer holds its own state for the WebSocket.
  // It uses the ref passed down from App.jsx

  useEffect(() => {
    // Prevent connecting more than once
    if (wsRef.current) return;

    wsRef.current = new WebSocket('ws://localhost:8080');
    onLog('SYSTEM', 'Attempting WebSocket connection to ws://localhost:8080...');

    wsRef.current.onopen = () => {
      onStatusChange('Connected');
    };

    wsRef.current.onmessage = (event) => {
      // Pass the raw CSV string up to the App component
      onDataReceived(event.data);
    };

    wsRef.current.onclose = () => {
      onStatusChange('Disconnected');
      wsRef.current = null; // Clear the ref on close
S    };

    wsRef.current.onerror = (error) => {
      onLog('ERROR', 'WebSocket Error. Check if backend server is running.', error.message || 'Unknown error');
      onStatusChange('Error');
      wsRef.current = null; // Clear the ref on error
    };

    // --- Cleanup Function ---
    // This runs when the component is unmounted
    return () => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
Read        onLog('SYSTEM', 'Closing WebSocket connection.');
        wsRef.current.close();
      }
    };
  }, [wsRef, onDataReceived, onStatusChange, onLog]); // Dependencies

  // This component doesn't render anything itself
  return null;
}

export default DataReceiver;