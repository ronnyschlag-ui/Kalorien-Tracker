import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' damit die App unter jeder GitHub-Pages-Adresse funktioniert
export default defineConfig({
  base: './',
  plugins: [react()],
})
