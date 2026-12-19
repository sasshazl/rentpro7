import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// SINGLE=1 pravi jedan HTML fajl (za otvaranje bez servera)
export default defineConfig({
  base: './',
  plugins: process.env.SINGLE ? [react(), viteSingleFile()] : [react()],
  build: { outDir: process.env.SINGLE ? 'dist-single' : 'dist' },
})
