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
      "*://*/*"
    ],
    action: {
      default_title: "Prompt Monkey"
    }
  }
})