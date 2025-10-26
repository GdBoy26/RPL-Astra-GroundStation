import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // IMPORTANT: Allows Vite to handle .glb files as assets for 3D loading
  assetsInclude: ['**/*.glb'] 
})
