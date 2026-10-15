Run the frontend from the project root:

```powershell
npm install
npm run dev
```

The frontend runs at `http://localhost:5173`.

The dashboard ships with demo fallback enabled by default so camera and vehicle data still appear when the live backend is empty or unavailable. If you want the live backend instead, update `VITE_API_BASE_URL`, `VITE_WS_URL`, and set `VITE_ENABLE_DEMO_FALLBACK=false` in `.env`.
