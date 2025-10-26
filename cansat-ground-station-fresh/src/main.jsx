import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App'; // or './App'
import './index.css';     // ⬅️ CRITICAL: Import your global base/reset styles (index.css)
import './App.css';       // ⬅️ CRITICAL: Import your application-specific dashboard styles (App.css)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);