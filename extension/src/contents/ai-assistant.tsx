import styleText from "data-text:../styles/panel.css"
import styleText2 from "data-text:../styles/network.css"
import styleText3 from "data-text:../styles/element-picker.css"
import styleText4 from "data-text:../styles/storage.css"
import styleText5 from "data-text:../styles/agent-panel.css"
import styleText6 from "data-text:../styles/markdown.css"
import styleText7 from "data-text:../styles/hljs-theme.css"
import AssistantPanel from "@/components/AssistantPanel"

export const config = {
  matches: ["<all_urls>"],
}

export const getStyle = () => {
  const style = document.createElement("style")
  style.textContent = styleText + styleText2 + styleText3 + styleText4 + styleText5 + styleText6 + styleText7
  return style
}

function ContentScript() {
  return <AssistantPanel />
}

export default ContentScript
