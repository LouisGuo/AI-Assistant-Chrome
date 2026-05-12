export const SERVER_CONFIG = {
  url: 'https://improve-bath-unmanned.ngrok-free.dev',
  auth: {
    user: 'oword',
    pass: '1qaz2wsx@E',
  },
  get authHeader(): string {
    return 'Basic ' + btoa(this.auth.user + ':' + this.auth.pass)
  },
  get commonHeaders(): Record<string, string> {
    return {
      'ngrok-skip-browser-warning': 'true',
    }
  },
}

export const STORAGE_KEY = 'ai-assistant-scripts'
