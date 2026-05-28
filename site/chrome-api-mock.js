(function () {
  'use strict';

  var SALT = 'pm.k3y/2026.xor!';
  function xorString(input, key) {
    var out = '';
    for (var i = 0; i < input.length; i++) {
      out += String.fromCharCode(input.charCodeAt(i) ^ key.charCodeAt(i % key.length));
    }
    return out;
  }
  function encodeUtf8ToBase64(text) {
    var bytes = new TextEncoder().encode(text);
    var binary = '';
    for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  function obfuscate(plain) {
    if (!plain) return '';
    return encodeUtf8ToBase64(xorString(plain, SALT));
  }

  var DEMO_API_KEY = 'sk-demo-key-for-preview-only';
  var SETTINGS_KEY = 'pm_options_settings';
  var SECURE_KEY = 'pm_agent_secure';

  var defaultSettings = {
    editor_list_sort: 'nameAsc',
    editor_list_descriptions: true,
    editor_autoCloseBrackets: true,
    editor_autoHint: true,
    editor_javascriptLint: true,
    editor_showWhitespace: false,
    editor_tabSize: 2,
    theme_mode: 'auto',
    agent_enabled: true,
    agent_provider: 'openai',
    agent_transport: 'direct',
    agent_providers: {
      openai: { baseURL: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o-mini' },
      anthropic: { baseURL: 'https://api.anthropic.com', apiKey: '', model: 'claude-3-5-sonnet-latest' },
      gemini: { baseURL: 'https://generativelanguage.googleapis.com/v1beta', apiKey: '', model: 'gemini-1.5-flash' },
      custom: { baseURL: '', apiKey: '', model: '' },
    },
    agent_max_steps: 25,
    agent_temperature: 0.2,
    agent_token_budget: 80000,
    agent_auto_approve: [],
  };

  var secureBag = {};
  secureBag['agent_apiKey_openai'] = obfuscate(DEMO_API_KEY);
  secureBag['agent_apiKey_anthropic'] = obfuscate('');
  secureBag['agent_apiKey_gemini'] = obfuscate('');
  secureBag['agent_apiKey_custom'] = obfuscate('');

  var mockStorage = {};
  mockStorage[SETTINGS_KEY] = defaultSettings;
  mockStorage[SECURE_KEY] = secureBag;

  var onMessageListeners = [];
  var onConnectListeners = [];

  var mockPort = {
    name: 'llm-fetch',
    onMessage: { addListener: function () {}, removeListener: function () {} },
    onDisconnect: { addListener: function (cb) { setTimeout(function () { cb(mockPort); }, 100); }, removeListener: function () {} },
    postMessage: function () {},
    disconnect: function () {},
  };

  var messageResponseMap = {
    executeInMainWorld: { success: true, result: 'Demo: script executed' },
    evaluateInMainWorld: { success: true, result: 'Demo: evaluation result' },
    injectNetworkMonitor: { success: true },
    removeNetworkMonitor: { success: true },
    updateBadge: { success: true },
    getCookies: { cookies: [] },
    getPageStorage: { data: [] },
    getLocalScripts: { scripts: [], totalCount: 0 },
    readLocalScript: { content: '' },
    checkFsConfigured: { configured: false },
    saveLocalScript: { success: true },
    openOptionsPage: { success: true },
  };

  function getSendMessageResponse(message) {
    if (!message || !message.name) return {};
    return messageResponseMap[message.name] || {};
  }

  window.chrome = {
    runtime: {
      id: 'demo-extension-prompt-monkey',
      getURL: function (path) {
        return 'extension-build/' + path;
      },
      sendMessage: function () {
        var args = Array.prototype.slice.call(arguments);
        var extensionId = null;
        var message = null;
        var callback = null;

        if (args.length === 1) {
          message = args[0];
        } else if (args.length === 2) {
          if (typeof args[1] === 'function') {
            message = args[0];
            callback = args[1];
          } else {
            extensionId = args[0];
            message = args[1];
          }
        } else if (args.length === 3) {
          extensionId = args[0];
          message = args[1];
          if (typeof args[2] === 'function') callback = args[2];
        } else if (args.length === 4) {
          extensionId = args[0];
          message = args[1];
          callback = args[3];
        }

        var response = getSendMessageResponse(message);

        if (callback) {
          setTimeout(function () { callback(response); }, 0);
          return;
        }
        return Promise.resolve(response);
      },
      onMessage: {
        addListener: function (listener) {
          onMessageListeners.push(listener);
        },
        removeListener: function (listener) {
          var idx = onMessageListeners.indexOf(listener);
          if (idx !== -1) onMessageListeners.splice(idx, 1);
        },
      },
      onConnect: {
        addListener: function (listener) {
          onConnectListeners.push(listener);
        },
        removeListener: function (listener) {
          var idx = onConnectListeners.indexOf(listener);
          if (idx !== -1) onConnectListeners.splice(idx, 1);
        },
      },
      connect: function (connectInfo) {
        return mockPort;
      },
    },
    storage: {
      local: {
        get: function (keys, callback) {
          var result = {};
          if (typeof keys === 'string') {
            if (keys in mockStorage) result[keys] = mockStorage[keys];
          } else if (Array.isArray(keys)) {
            keys.forEach(function (k) {
              if (k in mockStorage) result[k] = mockStorage[k];
            });
          } else if (keys === null || keys === undefined) {
            result = Object.assign({}, mockStorage);
          }
          if (callback) {
            setTimeout(function () { callback(result); }, 0);
          }
          return Promise.resolve(result);
        },
        set: function (items, callback) {
          Object.assign(mockStorage, items);
          if (callback) {
            setTimeout(function () { callback(); }, 0);
          }
          return Promise.resolve();
        },
      },
      onChanged: {
        addListener: function () {},
        removeListener: function () {},
      },
    },
    tabs: {
      sendMessage: function (tabId, message) {
        return Promise.resolve();
      },
    },
  };

  window._chromeMock = {
    togglePanel: function () {
      var msg = { type: 'togglePanel' };
      onMessageListeners.forEach(function (listener) {
        try {
          listener(msg, { tab: { id: -1 } }, function () {});
        } catch (e) {
          console.warn('[chrome-mock] togglePanel listener error:', e);
        }
      });
    },
    hidePanel: function () {
      onMessageListeners.forEach(function (listener) {
        try {
          listener({ type: 'togglePanel' }, { tab: { id: -1 } }, function () {});
        } catch (e) {
          console.warn('[chrome-mock] hidePanel listener error:', e);
        }
      });
    },
  };
})();
