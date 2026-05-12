import { defineConfig } from "plasmo"

export default defineConfig({
  manifest: {
    name: "Prompt Monkey",
    description: "AI脚本生成助手",
    permissions: [
      "activeTab",
      "scripting",
      "storage",
      "tabs",
      "webRequest",
      "webNavigation",
      "cookies"
    ],
    host_permissions: [
      "*://*/*",
      "https://improve-bath-unmanned.ngrok-free.dev/*"
    ],
    action: {
      default_title: "Prompt Monkey"
    }
  }
})