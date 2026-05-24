import { initNetworkListener } from './network-listener'
import { initNavigationListener } from './navigation-listener'
import { initBadgeManager } from './badge-manager'
import { initScriptExecutor } from './script-executor'
import { initLlmFetchBridge } from './llm-fetch-bridge'

initNetworkListener()
initNavigationListener()
initBadgeManager()
initScriptExecutor()
initLlmFetchBridge()

console.log('[Prompt Monkey] Background service worker initialized')
