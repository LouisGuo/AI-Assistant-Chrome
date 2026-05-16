const SERVER_URL = process.env.PLASMO_PUBLIC_SERVER_URL || ""
const SERVER_USER = process.env.PLASMO_PUBLIC_SERVER_USER || ""
const SERVER_PASS = process.env.PLASMO_PUBLIC_SERVER_PASS || ""

export const SERVER_CONFIG = {
  url: SERVER_URL,
  auth: {
    user: SERVER_USER,
    pass: SERVER_PASS,
  },
  get authHeader(): string {
    return "Basic " + btoa(SERVER_USER + ":" + SERVER_PASS)
  },
  commonHeaders: {
    "ngrok-skip-browser-warning":
      process.env.PLASMO_PUBLIC_NGROK_SKIP_WARNING || "true",
  },
}

export const STORAGE_KEY = "ai-assistant-scripts"