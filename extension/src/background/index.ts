import { initNetworkListener } from './network-listener'
import { initNavigationListener } from './navigation-listener'
import { initBadgeManager } from './badge-manager'
import { initScriptExecutor } from './script-executor'

initNetworkListener()
initNavigationListener()
initBadgeManager()
initScriptExecutor()

console.log('[Prompt Monkey] Background service worker initialized')
