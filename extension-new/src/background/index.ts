import { initNetworkListener } from './network-listener'
import { initNavigationListener } from './navigation-listener'
import { initBadgeManager } from './badge-manager'
import { initScriptExecutor } from './script-executor'
import { initMessageHandlers } from './message-handlers'

initNetworkListener()
initNavigationListener()
initBadgeManager()
initScriptExecutor()
initMessageHandlers()

console.log('[Prompt Monkey] Background service worker initialized')
