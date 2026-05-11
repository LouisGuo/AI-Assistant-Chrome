(function () {
  'use strict';

  if (document.getElementById('ai-assistant-container')) {
    const existing = document.getElementById('ai-assistant-container');
    const panel = existing.querySelector('#ai-panel');
    if (panel) panel.classList.toggle('show');
    return;
  }

  const STORAGE_KEY = 'ai-assistant-scripts';

  function getScriptLibrary() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([STORAGE_KEY], (result) => {
          try {
            resolve(JSON.parse(result[STORAGE_KEY] || '[]'));
          } catch {
            resolve([]);
          }
        });
      } catch {
        try { resolve(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')); } catch { resolve([]); }
      }
    });
  }

  function saveScriptLibrary(scripts) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set({ [STORAGE_KEY]: JSON.stringify(scripts) }, resolve);
      } catch {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(scripts)); resolve(); } catch { resolve(); }
      }
    });
  }

  const scriptLibraryPromise = getScriptLibrary();
  let scriptLibrary = [];
  scriptLibraryPromise.then(s => { scriptLibrary = s; });

  function executeInMainWorld(code) {
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage({ type: 'executeInMainWorld', code }, (response) => {
          if (chrome.runtime.lastError || !response || !response.success) {
            reject(new Error(chrome.runtime.lastError?.message || (response && response.error) || 'Extension context invalidated, please reload the page'));
            return;
          }
          resolve();
        });
      } catch (e) {
        reject(new Error('Extension context invalidated, please reload the page'));
      }
    });
  }

const refMarkers = new Map();
    
    function createRefMarker(element, label, refId) {
        const marker = document.createElement('div');
        marker.className = 'ai-ref-marker';
        marker.dataset.refId = refId;
        marker.style.cssText = 'position:fixed;background:#4caf50;color:white;padding:2px 6px;border-radius:3px;font-size:11px;font-weight:500;z-index:999996;white-space:nowrap;pointer-events:none;box-shadow:0 1px 3px rgba(0,0,0,0.2);';
        marker.textContent = label;
        
        element.style.outline = '2px solid #4caf50';
        element.style.outlineOffset = '-2px';
        
        let rafId = null;
        let lastTop = 0, lastLeft = 0;
        
        function updatePosition() {
            const rect = element.getBoundingClientRect();
            const markerTop = rect.top - 20;
            const markerLeft = rect.left;
            
            if (Math.abs(markerTop - lastTop) > 0.5 || Math.abs(markerLeft - lastLeft) > 0.5) {
                marker.style.top = markerTop + 'px';
                marker.style.left = markerLeft + 'px';
                lastTop = markerTop;
                lastLeft = markerLeft;
            }
            
            rafId = requestAnimationFrame(updatePosition);
        }
        
        document.body.appendChild(marker);
        updatePosition();
        
        marker._stopUpdate = () => {
            if (rafId) cancelAnimationFrame(rafId);
        };
        refMarkers.set(refId, { marker, element });
    }
    
    function removeRefMarker(refId) {
        const data = refMarkers.get(refId);
        if (data) {
            if (data.marker && data.marker._stopUpdate) {
                data.marker._stopUpdate();
            }
            if (data.marker) data.marker.remove();
            if (data.element) {
                data.element.style.outline = '';
                data.element.removeAttribute('data-ai-ref-id');
            }
            refMarkers.delete(refId);
        }
    }

    const container = document.createElement('div');
    container.id = 'ai-assistant-container';
    container.innerHTML = `
        <style>
            #ai-assistant-container {
                position: fixed;
                top: 40px;
                right: 42px;
                z-index: 999999;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            }
            #ai-panel {
                display: none;
                position: fixed;
                top: 80px;
                right: 20px;
                width: 400px;
                background: white;
                border-radius: 12px;
                box-shadow: 0 10px 40px rgba(0,0,0,0.2);
                overflow: hidden;
                z-index: 999997;
            }
            #ai-panel.show {
                display: block;
            }
            #ai-header {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                padding: 8px 15px;
                font-weight: 600;
                font-size: 14px;
                cursor: grab;
                user-select: none;
            }
            #ai-header:active {
                cursor: grabbing;
            }
            #ai-content {
                padding: 15px;
            }
            #ai-input {
                width: 100%;
                height: 94px;
                border: 1px solid #e0e0e0;
                border-radius: 8px;
                padding: 10px;
                font-size: 13px;
                resize: none;
                box-sizing: border-box;
                font-family: inherit;
            }
            #ai-input:focus {
                outline: none;
                border-color: #667eea;
            }
            #ai-btn-group {
                display: flex;
                gap: 8px;
                margin-top: 10px;
            }
            #ai-view-dom-btn {
                padding: 10px;
                background: #607d8b;
                color: white;
                border: none;
                border-radius: 8px;
                cursor: pointer;
                transition: opacity 0.2s;
                display: flex;
                align-items: center;
                justify-content: center;
                position: relative;
            }
            #ai-view-dom-btn:hover {
                opacity: 0.9;
            }
            #ai-view-dom-btn.picking {
                animation: ai-btn-pulse 1s ease-in-out infinite;
                background: #e91e63;
            }
            #ai-view-dom-btn.monitoring {
                animation: ai-btn-monitor 1.5s ease-in-out infinite;
                background: #ff9800;
            }
            @keyframes ai-btn-monitor {
                0%, 100% { box-shadow: 0 0 0 0 rgba(255, 152, 0, 0.7); }
                50% { box-shadow: 0 0 0 8px rgba(255, 152, 0, 0); }
            }
            #ai-view-dom-btn .btn-state-label {
                position: absolute;
                bottom: -16px;
                left: 50%;
                transform: translateX(-50%);
                font-size: 9px;
                white-space: nowrap;
                color: #666;
                pointer-events: none;
            }
            @keyframes ai-btn-pulse {
                0%, 100% { box-shadow: 0 0 0 0 rgba(233, 30, 99, 0.7); }
                50% { box-shadow: 0 0 0 8px rgba(233, 30, 99, 0); }
            }
            #ai-generate-btn {
                flex: 1;
                padding: 10px;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                border: none;
                border-radius: 8px;
                cursor: pointer;
                font-weight: 600;
                font-size: 13px;
                transition: opacity 0.2s;
            }
            #ai-generate-btn:hover {
                opacity: 0.9;
            }
            #ai-generate-btn:disabled {
                opacity: 0.6;
                cursor: not-allowed;
            }
            #ai-output {
                margin-top: 15px;
                padding: 12px;
                background: #f5f5f5;
                border-radius: 8px;
                font-size: 13px;
                display: none;
                max-height: 300px;
                overflow: auto;
                white-space: nowrap;
            }
            #ai-output.show {
                display: block;
            }
            #ai-output pre {
                white-space: pre;
                word-wrap: normal;
                margin: 0;
            }
            .ai-action-btn {
                flex: 1;
                padding: 8px;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                font-size: 12px;
                font-weight: 500;
            }
            #save-script-btn {
                background: #4caf50;
                color: white;
            }
            #view-library-btn {
                background: #9c27b0;
                color: white;
            }
            #script-library {
                margin-top: 15px;
                display: none;
                max-height: 120px;
                overflow-y: auto;
            }
            #script-library.show {
                display: block;
            }
            #script-library::-webkit-scrollbar {
                width: 4px;
            }
            #script-library::-webkit-scrollbar-track {
                background: #f5f5f5;
                border-radius: 2px;
            }
            #script-library::-webkit-scrollbar-thumb {
                background: #ccc;
                border-radius: 2px;
            }
            #script-library::-webkit-scrollbar-thumb:hover {
                background: #aaa;
            }
            .script-item {
                padding: 10px;
                background: #f9f9f9;
                border-radius: 6px;
                margin-bottom: 8px;
                font-size: 12px;
            }
            .script-item-name {
                transition: transform 0.2s;
            }
            .script-item:hover .script-item-name {
                transform: translateX(3px);
            }
            .script-item-header {
                font-weight: 600;
                margin-bottom: 5px;
            }
            .script-item-actions {
                margin-top: 8px;
                display: flex;
                gap: 5px;
            }
            .script-item-btn {
                padding: 4px 8px;
                border: none;
                border-radius: 4px;
                cursor: pointer;
                font-size: 11px;
            }
            .ai-history-tab {
                padding: 4px 8px;
                background: transparent;
                border: none;
                cursor: pointer;
                font-size: 11px;
                color: #888;
                border-bottom: 2px solid transparent;
                transition: all 0.2s;
                white-space: nowrap;
                flex-shrink: 0;
                display: inline-flex;
                align-items: center;
                gap: 4px;
                vertical-align: middle;
            }
            .ai-history-tab:hover {
                background: #f0f0f0;
            }
            .ai-history-tab.active {
                background: white;
                color: #667eea;
                border-bottom-color: #667eea;
                font-weight: 500;
            }
            .ai-history-status-dot {
                width: 6px;
                height: 6px;
                border-radius: 50%;
                flex-shrink: 0;
                position: relative;
            }
            .ai-history-status-dot.success {
                background: #4caf50;
            }
            .ai-history-status-dot.error {
                background: #f44336;
            }
            .ai-history-status-dot.loading {
                background: #667eea;
                animation: ai-status-pulse 1.5s ease-in-out infinite;
            }
            @keyframes ai-status-pulse {
                0%, 100% { 
                    opacity: 1;
                    background: #667eea;
                }
                50% { 
                    opacity: 0.4;
                    background: #9fa8da;
                }
            }
            #ai-history-tabs {
                overflow-x: auto;
                overflow-y: hidden;
            }
            #ai-history-tabs::-webkit-scrollbar {
                height: 4px;
            }
            #ai-history-tabs::-webkit-scrollbar-track {
                background: #f5f5f5;
                border-radius: 2px;
            }
            #ai-history-tabs::-webkit-scrollbar-thumb {
                background: #ddd;
                border-radius: 2px;
            }
            #ai-history-tabs::-webkit-scrollbar-thumb:hover {
                background: #bbb;
            }
            .ai-history-row {
                display: flex;
                align-items: center;
                justify-content: flex-start;
                gap: 6px;
                overflow-x: auto;
                overflow-y: hidden;
                white-space: nowrap;
                padding: 0;
                height: 100%;
            }
            .ai-history-row::-webkit-scrollbar {
                height: 4px;
            }
            .ai-history-row::-webkit-scrollbar-track {
                background: #f5f5f5;
                border-radius: 2px;
            }
            .ai-history-row::-webkit-scrollbar-thumb {
                background: #ddd;
                border-radius: 2px;
            }
            .ai-history-row::-webkit-scrollbar-thumb:hover {
                background: #bbb;
            }
            .ai-history-text {
                font-size: 11px;
                color: #666;
                line-height: 16px;
                flex-shrink: 0;
            }
            .ai-history-refs {
                display: flex;
                align-items: center;
                gap: 4px;
                flex-shrink: 0;
            }
            .ai-history-ref-tag {
                display: inline-flex;
                align-items: center;
                gap: 2px;
                padding: 1px 4px;
                background: #e8f4fd;
                color: #1976d2;
                border-radius: 2px;
                font-size: 10px;
                cursor: pointer;
                transition: background 0.2s;
                flex-shrink: 0;
            }
            .ai-history-ref-tag:hover {
                background: #bbdefb;
            }
            .ai-history-ref-icon {
                font-size: 8px;
            }
            #ai-input::placeholder {
                color: #999;
            }
            .delete-btn {
                background: #f44336;
                color: white;
            }
            .ai-net-dialog-overlay {
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0,0,0,0.5);
                z-index: 999999;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .ai-net-dialog {
                width: 85%;
                max-width: 1100px;
                height: 80%;
                background: white;
                border-radius: 12px;
                box-shadow: 0 10px 40px rgba(0,0,0,0.3);
                display: flex;
                flex-direction: column;
                overflow: hidden;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            }
            .ai-net-dialog-header {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                padding: 12px 16px;
                font-weight: 600;
                display: flex;
                justify-content: space-between;
                align-items: center;
                flex-shrink: 0;
            }
            .ai-net-tabs {
                display: flex;
                background: #f5f5f5;
                border-bottom: 1px solid #e0e0e0;
                flex-shrink: 0;
                overflow-x: auto;
            }
            .ai-net-tab {
                padding: 8px 14px;
                border: none;
                background: transparent;
                cursor: pointer;
                font-size: 12px;
                color: #666;
                border-bottom: 2px solid transparent;
                transition: all 0.2s;
                white-space: nowrap;
                position: relative;
            }
            .ai-net-tab:hover { background: #eee; }
            .ai-net-tab.active {
                background: white;
                color: #667eea;
                border-bottom-color: #667eea;
            }
            .ai-net-tab-count {
                display: inline-block;
                margin-left: 4px;
                font-size: 10px;
                background: #e0e0e0;
                color: #666;
                border-radius: 8px;
                padding: 1px 5px;
            }
            .ai-net-tab.active .ai-net-tab-count {
                background: #e8eaf6;
                color: #667eea;
            }
            .ai-net-dialog-body {
                flex: 1;
                overflow: hidden;
                padding: 0;
                display: flex;
            }
            .ai-net-list-pane {
                flex: 1;
                min-width: 200px;
                overflow-y: auto;
            }
            .ai-net-resizer {
                width: 4px;
                cursor: col-resize;
                background: #e0e0e0;
                flex-shrink: 0;
                transition: background 0.15s;
            }
            .ai-net-resizer:hover,
            .ai-net-resizer.dragging {
                background: #667eea;
            }
            .ai-net-detail-pane {
                width: 45%;
                min-width: 200px;
                max-width: 70%;
                flex-shrink: 0;
                display: none;
                flex-direction: column;
                overflow: hidden;
                background: #fafafa;
            }
            .ai-net-detail-pane.open {
                display: flex;
            }
            .ai-net-detail-pane-header {
                padding: 8px 12px;
                display: flex;
                justify-content: flex-start;
                align-items: center;
                flex-shrink: 0;
            }
            .ai-net-detail-pane-body {
                flex: 1;
                overflow: auto;
                padding: 12px;
            }
            .ai-net-item {
                display: flex;
                align-items: center;
                padding: 8px 16px;
                border-bottom: 1px solid #f0f0f0;
                cursor: pointer;
                transition: background 0.15s;
                gap: 10px;
            }
            .ai-net-item:hover {
                background: #fafafa;
            }
            .ai-net-item.selected {
                background: #e8eaf6;
            }
            .ai-net-item.active {
                background: #e8eaf6;
            }
            .ai-net-item input[type="checkbox"] {
                flex-shrink: 0;
                width: 16px;
                height: 16px;
                cursor: pointer;
            }
            .ai-net-method {
                font-size: 11px;
                font-weight: 700;
                padding: 2px 6px;
                border-radius: 3px;
                flex-shrink: 0;
                min-width: 36px;
                text-align: center;
            }
            .ai-net-method.GET { background: #e3f2fd; color: #1565c0; }
            .ai-net-method.POST { background: #e8f5e9; color: #2e7d32; }
            .ai-net-method.PUT { background: #fff3e0; color: #e65100; }
            .ai-net-method.DELETE { background: #ffebee; color: #c62828; }
            .ai-net-method.PATCH { background: #f3e5f5; color: #6a1b9a; }
            .ai-net-url {
                font-size: 12px;
                font-family: Monaco, Menlo, Consolas, monospace;
                color: #333;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                flex: 1;
            }
            .ai-net-status {
                font-size: 11px;
                font-weight: 600;
                flex-shrink: 0;
                min-width: 28px;
                text-align: center;
            }
            .ai-net-status.s2xx { color: #2e7d32; }
            .ai-net-status.s3xx { color: #f57c00; }
            .ai-net-status.s4xx { color: #c62828; }
            .ai-net-status.s5xx { color: #c62828; }
            .ai-net-status.spending { color: #667eea; }
            .ai-net-resourcetype {
                font-size: 10px;
                padding: 2px 6px;
                border-radius: 3px;
                flex-shrink: 0;
                font-weight: 500;
            }
            .ai-net-size {
                font-size: 11px;
                font-weight: 600;
                color: #666;
                flex-shrink: 0;
                min-width: 50px;
                text-align: right;
            }
            .ai-net-duration {
                font-size: 11px;
                font-weight: 600;
                color: #666;
                flex-shrink: 0;
                min-width: 50px;
                text-align: right;
            }
            .ai-net-toolbar {
                padding: 8px 16px;
                background: #fafafa;
                border-bottom: 1px solid #e0e0e0;
                display: flex;
                align-items: center;
                gap: 10px;
                flex-shrink: 0;
            }

            .ai-net-detail-section {
                margin-bottom: 12px;
            }
            .ai-net-detail-section-title {
                font-size: 12px;
                font-weight: 600;
                color: #667eea;
                margin-bottom: 4px;
            }
            .ai-net-detail-section pre {
                background: #f5f5f5;
                padding: 8px;
                border-radius: 6px;
                font-size: 11px;
                font-family: Monaco, Menlo, Consolas, monospace;
                white-space: pre-wrap;
                word-break: break-all;
                margin: 0;
                max-height: 200px;
                overflow: auto;
            }
            .ai-storage-popup {
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                width: 70%;
                max-width: 800px;
                height: 70%;
                background: white;
                border-radius: 12px;
                box-shadow: 0 10px 40px rgba(0,0,0,0.3);
                z-index: 1000000;
                display: flex;
                flex-direction: column;
                overflow: hidden;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            }
            .ai-storage-popup-header {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                padding: 12px 16px;
                font-weight: 600;
                display: flex;
                justify-content: space-between;
                align-items: center;
                flex-shrink: 0;
            }
            .ai-storage-popup-body {
                flex: 1;
                overflow-y: auto;
                padding: 16px;
            }
            .ai-storage-section {
                margin-bottom: 16px;
                border: 1px solid #e8e8e8;
                border-radius: 8px;
                overflow: hidden;
            }
            .ai-storage-section-header {
                background: #f5f5f5;
                padding: 10px 14px;
                cursor: pointer;
                display: flex;
                justify-content: space-between;
                align-items: center;
                font-weight: 600;
                font-size: 13px;
                color: #333;
                user-select: none;
            }
            .ai-storage-section-header:hover {
                background: #eee;
            }
            .ai-storage-section-header .arrow {
                transition: transform 0.2s;
                font-size: 12px;
                color: #999;
            }
            .ai-storage-section-header.collapsed .arrow {
                transform: rotate(-90deg);
            }
            .ai-storage-section-body {
                max-height: 300px;
                overflow-y: auto;
            }
            .ai-storage-section-body.collapsed {
                display: none;
            }
            .ai-storage-table {
                width: 100%;
                border-collapse: collapse;
                font-size: 12px;
            }
            .ai-storage-table th {
                background: #fafafa;
                padding: 6px 10px;
                text-align: left;
                font-weight: 600;
                color: #666;
                border-bottom: 1px solid #e8e8e8;
                position: sticky;
                top: 0;
            }
            .ai-storage-table td {
                padding: 6px 10px;
                border-bottom: 1px solid #f0f0f0;
                max-width: 400px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                vertical-align: top;
            }
            .ai-storage-table td.value-cell {
                cursor: pointer;
            }
            .ai-storage-table td.value-cell.expanded {
                white-space: pre-wrap;
                word-break: break-all;
                overflow: visible;
            }
            .ai-storage-table tr:hover td {
                background: #f8f8ff;
            }
            .ai-storage-empty {
                padding: 20px;
                text-align: center;
                color: #999;
                font-size: 13px;
            }
            .ai-info-icon {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 18px;
                height: 18px;
                border-radius: 50%;
                background: #e0e0e0;
                color: #666;
                font-size: 11px;
                font-weight: 700;
                cursor: pointer;
                margin-left: 6px;
                flex-shrink: 0;
                transition: background 0.2s, color 0.2s;
            }
            .ai-info-icon:hover {
                background: #4caf50;
                color: white;
            }
        </style>

        <div id="ai-panel">
            <div id="ai-header" style="display:flex;justify-content:space-between;align-items:center;"><span>Prompt Monkey</span><span id="ai-close-btn" style="cursor:pointer;font-size:18px;opacity:0.7;">✕</span></div>
            <div id="ai-content">
                <div id="ai-history-container" style="display:none;margin-bottom:8px;">
                    <div id="ai-history-tabs" style="display:flex;gap:0;background:#fafafa;border-bottom:1px solid #e8e8e8;overflow-x:auto;"></div>
                    <div id="ai-history-content" style="padding:4px 8px;background:#fafafa;border:1px solid #e8e8e8;border-top:none;height:24px;overflow-x:auto;overflow-y:hidden;display:flex;align-items:center;"></div>
                </div>
                <textarea id="ai-input" placeholder="描述你想要的功能，例如：帮我自动计算页面上的上次交易时间和挂牌时间差多久"></textarea>
                <div id="ai-refs-container" style="display:none;flex-wrap:wrap;gap:6px;margin-top:8px;"></div>
                <div id="ai-btn-group">
                    <button id="ai-view-dom-btn" title="查看DOM元素">
                        <svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/></svg>
                        <span class="btn-state-label" style="display:none;"></span>
                    </button>
                    <button id="ai-generate-btn">一键生成</button>
                </div>
                <div id="ai-output"></div>
                <div id="ai-script-file" style="display:none;margin-top:8px;padding:6px 8px;background:#f8f9fa;border:1px solid #e1e4e8;border-radius:6px;">
                    <div style="display:flex;align-items:center;gap:4px;">
                        <span id="ai-script-status-dot" style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#4caf50;flex-shrink:0;" title="当前网站启用"></span>
                        <svg width="14" height="14" viewBox="0 0 14 14" style="flex-shrink:0;">
                            <rect x="1" y="1" width="12" height="12" rx="2" fill="#f7df1e"/>
                            <text x="7" y="10.5" text-anchor="middle" font-size="8" font-weight="700" font-family="monospace" fill="#000">JS</text>
                        </svg>
                        <span id="ai-script-name" style="font-size:12px;color:#24292e;font-weight:500;cursor:pointer;flex:1;">script.user.js</span>
                    </div>
                </div>
                <div id="ai-action-row" style="margin-top:10px;display:flex;gap:8px;">
                    <button class="ai-action-btn" id="run-script-btn" style="visibility:hidden;flex:1;background:#ff9800;color:white;">运行脚本</button>
                    <button class="ai-action-btn" id="save-to-server-btn" style="visibility:hidden;flex:0.5;background:#4caf50;color:white;">保存脚本</button>
                    <button class="ai-action-btn" id="view-library-btn" style="flex:0.5;">查看脚本库</button>
                </div>
                <div id="script-library"></div>
            </div>
        </div>
    `;

    document.body.appendChild(container);
    container.dataset.dragging = 'false';

    const panel = container.querySelector('#ai-panel');
    const closePanelBtn = container.querySelector('#ai-close-btn');
    const panelHeader = container.querySelector('#ai-header');

    panel.classList.add('show');

    closePanelBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        panel.classList.remove('show');
    });
    const input = container.querySelector('#ai-input');
    const generateBtn = container.querySelector('#ai-generate-btn');
    const viewDomBtn = container.querySelector('#ai-view-dom-btn');
    const output = container.querySelector('#ai-output');
    const scriptFileDiv = container.querySelector('#ai-script-file');
    const scriptNameSpan = container.querySelector('#ai-script-name');
    const runBtn = container.querySelector('#run-script-btn');
    const saveToServerBtn = container.querySelector('#save-to-server-btn');
    const libraryBtn = container.querySelector('#view-library-btn');
    const scriptLibraryDiv = container.querySelector('#script-library');
    const historyContainer = container.querySelector('#ai-history-container');

    let currentGeneratedScript = null;
    let isGenerating = false;
    let currentSessionId = null;
    let isFirstGeneration = true;
    let historyItems = [];
    let currentHistoryTabIndex = 0;
    let savedRefsData = [];

    function addHistoryItem(type, text, refsData) {
        historyItems.push({ type, text, refsData: refsData || [], status: 'loading' });
        currentHistoryTabIndex = historyItems.length - 1;
        renderHistoryContainer();
    }

    function updateHistoryStatus(index, status) {
        if (index >= 0 && index < historyItems.length) {
            historyItems[index].status = status;
            renderHistoryContainer();
        }
    }

    function renderHistoryContainer() {
        if (historyItems.length === 0) {
            historyContainer.style.display = 'none';
            return;
        }
        historyContainer.style.display = 'block';
        
        const tabsContainer = document.getElementById('ai-history-tabs');
        const contentContainer = document.getElementById('ai-history-content');
        
        tabsContainer.innerHTML = historyItems.map((item, idx) => {
            const tabName = idx === 0 ? '需求' : `调整${idx}`;
            const statusClass = item.status || 'loading';
            return `<button class="ai-history-tab ${idx === currentHistoryTabIndex ? 'active' : ''}" data-tab-idx="${idx}">
                <span class="ai-history-status-dot ${statusClass}"></span>
                <span>${tabName}</span>
            </button>`;
        }).join('');
        
        tabsContainer.querySelectorAll('.ai-history-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                currentHistoryTabIndex = parseInt(tab.dataset.tabIdx);
                renderHistoryContainer();
            });
        });
        
        const currentItem = historyItems[currentHistoryTabIndex];
        let contentHTML = '<div class="ai-history-row">';
        
        if (currentItem.text) {
            contentHTML += `<div class="ai-history-text">${escapeHtml(currentItem.text)}</div>`;
        }
        
        if (currentItem.refsData && currentItem.refsData.length > 0) {
            contentHTML += `<div class="ai-history-refs">`;
            currentItem.refsData.forEach((refData, refIdx) => {
                contentHTML += `<span class="ai-history-ref-tag" data-ref-idx="${refIdx}" data-tab-idx="${currentHistoryTabIndex}">
                    <span class="ai-history-ref-icon">📍</span>
                    <span>${escapeHtml(refData.desc || '引用元素')}</span>
                </span>`;
            });
            contentHTML += `</div>`;
        }
        
        contentHTML += '</div>';
        
        contentContainer.innerHTML = contentHTML || '<div style="color:#aaa;font-size:11px;text-align:center;padding:4px;">无内容</div>';
        
        contentContainer.querySelectorAll('.ai-history-ref-tag').forEach(tag => {
            tag.addEventListener('click', () => {
                const refIdx = parseInt(tag.dataset.refIdx);
                const tabIdx = parseInt(tag.dataset.tabIdx);
                const refData = historyItems[tabIdx].refsData[refIdx];
                if (refData && refData.fullData) {
                    restoreRefToInput(refData);
                }
            });
        });
    }

    function restoreRefToInput(refData) {
        const refsContainer = document.getElementById('ai-refs-container');
        if (!refsContainer) return;
        
        refsContainer.style.display = 'flex';
        
        const fullData = refData.fullData;
        
        if (fullData.tab === 'network') {
            const refId = 'ai_net_ref_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
            const refTag = document.createElement('span');
refTag.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:4px 8px;background:#e8eaf6;color:#3949ab;border-radius:4px;font-size:12px;cursor:default;';
refTag.textContent = fullData.desc || '\u7F51\u7EDC\u8BF7\u6C42';
            refTag.dataset.content = fullData.content || '';
            refTag.dataset.selector = '';
            refTag.dataset.tab = 'network';
            refTag.dataset.meta = '';
            refTag.dataset.unique = 'true';
            refTag.dataset.refId = refId;
            
            const delBtn = document.createElement('span');
            delBtn.style.cssText = 'cursor:pointer;margin-left:4px;font-size:14px;line-height:1;';
            delBtn.textContent = '\u00D7';
            delBtn.onclick = (e) => {
                e.stopPropagation();
                refTag.remove();
                if (refsContainer.children.length === 0) refsContainer.style.display = 'none';
            };
            refTag.appendChild(delBtn);
            refsContainer.appendChild(refTag);
            showNotification('\u5DF2\u6062\u590D\u7F51\u7EDC\u8BF7\u6C42\u5F15\u7528: ' + (fullData.desc || '\u7F51\u7EDC\u8BF7\u6C42'));
            return;
        }
        
        const newRefId = 'ai_ref_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
        
        if (fullData.selector) {
            const element = document.querySelector(fullData.selector);
            if (element) {
                element.setAttribute('data-ai-ref-id', newRefId);
                createRefMarker(element, fullData.desc, newRefId);
            }
        }
        
        const refTag = document.createElement('span');
        refTag.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:4px 8px;background:#e3f2fd;color:#1976d2;border-radius:4px;font-size:12px;cursor:default;';
        refTag.textContent = fullData.desc || '引用元素';
        refTag.dataset.content = fullData.content || '';
        refTag.dataset.selector = fullData.selector || '';
        refTag.dataset.tab = fullData.tab || 'outerHTML';
        refTag.dataset.meta = fullData.meta ? JSON.stringify(fullData.meta) : '';
        refTag.dataset.unique = fullData.meta && fullData.meta.isUnique ? 'true' : 'false';
        refTag.dataset.refId = newRefId;
        
        const uniqueBadge = document.createElement('span');
        uniqueBadge.style.cssText = 'font-size:10px;padding:1px 4px;border-radius:3px;' + 
            (fullData.meta && fullData.meta.isUnique ? 'background:#4caf50;color:white;' : 'background:#ff9800;color:white;');
        uniqueBadge.textContent = fullData.meta && fullData.meta.isUnique ? '唯一' : (fullData.meta && fullData.meta.matchCount ? fullData.meta.matchCount + '个' : '多个');
        refTag.insertBefore(uniqueBadge, refTag.firstChild.nextSibling);
        
        const delBtn = document.createElement('span');
        delBtn.style.cssText = 'cursor:pointer;margin-left:4px;font-size:14px;line-height:1;';
        delBtn.textContent = '×';
        delBtn.onclick = (e) => {
            e.stopPropagation();
            removeRefMarker(refTag.dataset.refId);
            refTag.remove();
            if (refsContainer.children.length === 0) {
                refsContainer.style.display = 'none';
            }
        };
        refTag.appendChild(delBtn);
        
        refTag.onclick = () => {
            const contentPanel = document.createElement('div');
            contentPanel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:70%;max-width:700px;height:60%;background:white;border-radius:12px;box-shadow:0 4px 30px rgba(0,0,0,0.3);z-index:999998;display:flex;flex-direction:column;overflow:hidden;';
            
            const header = document.createElement('div');
            header.style.cssText = 'background:linear-gradient(135deg,#667eea,#764ba2);color:white;padding:12px 16px;font-weight:600;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;';
            header.innerHTML = '<span>' + (refTag.dataset.selector || '引用内容') + ' (' + refTag.dataset.tab + ') </span>';
            
            const closeBtn = document.createElement('span');
            closeBtn.style.cssText = 'cursor:pointer;font-size:20px;line-height:1;';
            closeBtn.textContent = '✕';
            closeBtn.onclick = () => contentPanel.remove();
            header.appendChild(closeBtn);
            
            contentPanel.appendChild(header);
            
            if (refTag.dataset.tab === 'screenshot') {
                const imgContainer = document.createElement('div');
                imgContainer.style.cssText = 'flex:1;overflow:auto;padding:12px;display:flex;align-items:flex-start;justify-content:center;background:#f5f5f5;';
                
                const img = document.createElement('img');
                img.style.cssText = 'max-width:100%;border:1px solid #ddd;box-shadow:0 2px 8px rgba(0,0,0,0.1);';
                img.src = refTag.dataset.content;
                imgContainer.appendChild(img);
                contentPanel.appendChild(imgContainer);
            } else {
                const textarea = document.createElement('textarea');
                textarea.style.cssText = 'flex:1;width:100%;padding:12px;border:none;font-size:12px;font-family:Monaco,Menlo,Consolas,monospace;resize:none;box-sizing:border-box;line-height:1.5;';
                textarea.value = refTag.dataset.content;
                textarea.readOnly = true;
                contentPanel.appendChild(textarea);
            }
            
            document.body.appendChild(contentPanel);
            
            const escHandler = (e) => {
                if (e.key === 'Escape') {
                    contentPanel.remove();
                    document.removeEventListener('keydown', escHandler);
                }
            };
            document.addEventListener('keydown', escHandler);
        };
        
        refsContainer.appendChild(refTag);
        
        showNotification(`已恢复引用: ${fullData.desc}`);
    }

    function getCurrentRefsData() {
        const refsContainer = document.getElementById('ai-refs-container');
        if (!refsContainer || refsContainer.children.length === 0) return [];
        return Array.from(refsContainer.children).map(ref => {
            let desc = ref.textContent.replace(/[×✕NET]/g, '').trim();
            desc = desc.replace(/唯一$|\d+个$|\d+个请求$/, '').trim();
            return {
                desc: desc || '引用元素',
                content: ref.dataset.content || '',
                selector: ref.dataset.selector || '',
                tab: ref.dataset.tab || 'outerHTML',
                meta: ref.dataset.meta || '',
                refId: ref.dataset.refId || '',
                fullData: {
                    desc: desc || '引用元素',
                    content: ref.dataset.content || '',
                    tab: ref.dataset.tab || 'outerHTML',
                    selector: ref.dataset.selector || '',
                    meta: ref.dataset.meta ? JSON.parse(ref.dataset.meta) : null
                }
            };
        });
    }

    function getCurrentRefsText() {
        const refsData = getCurrentRefsData();
        return refsData.map(ref => ref.desc);
    }

    function clearCurrentInputAndRefs() {
        input.value = '';
        const refsContainer = document.getElementById('ai-refs-container');
        if (refsContainer) {
            Array.from(refsContainer.children).forEach(ref => {
                const refId = ref.dataset.refId;
                if (refId) removeRefMarker(refId);
                ref.remove();
            });
            refsContainer.style.display = 'none';
        }
    }

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function makeDraggable(element, handle) {
        let dragStarted = false;
        let startX = 0;
        let startY = 0;
        let initialLeft = 0;
        let initialTop = 0;

        handle.addEventListener('mousedown', (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            
            dragStarted = false;
            startX = e.clientX;
            startY = e.clientY;
            
            const rect = element.getBoundingClientRect();
            initialLeft = rect.left;
            initialTop = rect.top;
            
            const onMove = (moveEvent) => {
                const deltaX = moveEvent.clientX - startX;
                const deltaY = moveEvent.clientY - startY;
                
                if (!dragStarted && (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5)) {
                    dragStarted = true;
                    element.style.right = 'auto';
                    element.style.bottom = 'auto';
                    element.dataset.dragging = 'true';
                }
                
                if (dragStarted) {
                    let newLeft = Math.max(0, Math.min(initialLeft + deltaX, window.innerWidth - element.offsetWidth));
                    let newTop = Math.max(0, Math.min(initialTop + deltaY, window.innerHeight - element.offsetHeight));
                    element.style.left = newLeft + 'px';
                    element.style.top = newTop + 'px';
                }
            };
            
            const onUp = () => {
                setTimeout(() => {
                    element.dataset.dragging = 'false';
                }, 10);
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
            };
            
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });
    }

    makeDraggable(panel, panelHeader);

    async function streamText(text, element) {
        const pre = document.createElement('pre');
        element.innerHTML = '';
        element.appendChild(pre);
        
        for (let i = 0; i < text.length; i++) {
            if (!isGenerating) {
                pre.textContent = text;
                break;
            }
            pre.textContent += text[i];
            element.scrollTop = element.scrollHeight;
            if (i % 2 === 0) {
                await sleep(3 + Math.random() * 8);
            }
        }
        return text;
    }

    let viewDomBtnState = 0;
    let collectedNetworkRequests = [];
    let networkMonitorCleanup = null;

    viewDomBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        viewDomBtnState = (viewDomBtnState + 1) % 3;
        const stateLabel = viewDomBtn.querySelector('.btn-state-label');
        const svgEl = viewDomBtn.querySelector('svg');
        if (viewDomBtnState === 0) {
            viewDomBtn.classList.remove('picking', 'monitoring');
            viewDomBtn.title = '\u9009\u62E9DOM\u5143\u7D20';
            if (stateLabel) { stateLabel.style.display = 'none'; }
            if (svgEl) svgEl.innerHTML = '<path fill="currentColor" d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>';
            if (elementPicker.isActive) elementPicker.stop();
            if (networkMonitorCleanup) { networkMonitorCleanup(); networkMonitorCleanup = null; }
            if (collectedNetworkRequests.length > 0) {
                showNetworkRequestsDialog(collectedNetworkRequests);
            } else {
                showNotification('\u672A\u6355\u83B7\u5230\u7F51\u7EDC\u8BF7\u6C42\uFF0C\u8BF7\u786E\u8BA4\u64CD\u4F5C\u89E6\u53D1\u4E86\u7F51\u7EDC\u8BF7\u6C42');
            }
        } else if (viewDomBtnState === 1) {
            viewDomBtn.classList.remove('monitoring');
            viewDomBtn.classList.add('picking');
            viewDomBtn.title = '\u6B63\u5728\u9009\u62E9DOM\u5143\u7D20 (\u518D\u6B21\u70B9\u51FB\u5207\u6362\u5230\u7F51\u7EDC\u76D1\u542C)';
            if (stateLabel) { stateLabel.textContent = '\u9009\u62E9\u4E2D'; stateLabel.style.display = ''; }
            if (svgEl) svgEl.innerHTML = '<path fill="currentColor" d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>';
            if (networkMonitorCleanup) { networkMonitorCleanup(); networkMonitorCleanup = null; }
            elementPicker.start();
        } else if (viewDomBtnState === 2) {
            if (elementPicker.isActive) elementPicker.stop();
            viewDomBtn.classList.remove('picking');
            viewDomBtn.classList.add('monitoring');
            viewDomBtn.title = '\u6B63\u5728\u76D1\u542C\u7F51\u7EDC\u8BF7\u6C42 (\u518D\u6B21\u70B9\u51FB\u7ED3\u675F\u76D1\u542C)';
            if (stateLabel) { stateLabel.textContent = '\u76D1\u542C\u4E2D'; stateLabel.style.display = ''; }
            if (svgEl) svgEl.innerHTML = '<path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"/><circle fill="currentColor" cx="12" cy="8" r="1.5"/>';
            collectedNetworkRequests = [];
            startNetworkMonitoring();
        }
    });

generateBtn.addEventListener('click', async () => {
        const prompt = input.value.trim();
        if (!prompt) {
            alert(isFirstGeneration ? '请输入你的需求' : '请输入调整内容');
            return;
        }

        const currentRefsData = getCurrentRefsData();
        const currentRefsText = currentRefsData.map(ref => ref.desc);
        const itemText = prompt;
        const itemType = isFirstGeneration ? '需求' : '调整';

        const existingScript = scriptFileDiv.style.display !== 'none' ? scriptFileDiv.dataset.script : '';
        const hasExistingScript = existingScript && existingScript.length > 0;
        const isReusingSession = hasExistingScript && currentSessionId;

        console.log('[Prompt Monkey] 开始生成脚本，类型:', itemType);
        console.log('[Prompt Monkey] 文本:', prompt);
        console.log('[Prompt Monkey] 引用:', currentRefsText);

        isGenerating = true;
        generateBtn.disabled = true;
        generateBtn.textContent = '生成中...';
        output.classList.add('show');
        output.innerHTML = '<textarea readonly data-fullscreen="false" style="width:100%;min-height:150px;max-height:400px;border:none;background:#f5f5f5;font-family:Monaco,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;resize:vertical;box-sizing:border-box;overflow:auto;white-space:pre;word-wrap:normal;margin:0;padding:12px;border-radius:8px;">正在连接AI模型...</textarea>';
        const initTextarea = output.querySelector('textarea');
        initTextarea.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            if (initTextarea.dataset.fullscreen === 'true') {
                initTextarea.style.cssText = 'width:100%;min-height:150px;max-height:400px;border:none;background:#f5f5f5;font-family:Monaco,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;resize:vertical;box-sizing:border-box;overflow:auto;white-space:pre;word-wrap:normal;margin:0;padding:12px;border-radius:8px;';
                initTextarea.dataset.fullscreen = 'false';
            } else {
                initTextarea.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:999999;background:#fff;font-family:Monaco,Menlo,Consolas,monospace;font-size:14px;line-height:1.6;resize:none;box-sizing:border-box;overflow:auto;white-space:pre;word-wrap:normal;padding:20px;border:none;';
                initTextarea.dataset.fullscreen = 'true';
            }
        });

        const refsContainer = document.getElementById('ai-refs-container');
        let contextInfo = '';
        
        if (refsContainer && refsContainer.children.length > 0) {
            contextInfo = '\n\n## 参考信息：\n';
            Array.from(refsContainer.children).forEach((ref, idx) => {
                const content = ref.dataset.content || '';
                const selector = ref.dataset.selector || '';
                const tab = ref.dataset.tab || '';
                const metaStr = ref.dataset.meta || '';
                const isUnique = ref.dataset.unique === 'true';
                
                if (tab === 'network') {
                    contextInfo += `\n### 网络请求引用 ${idx + 1}: "${ref.textContent.replace(/[×✕]/g, '').trim()}"`;
                    contextInfo += '\n' + content;
                    return;
                }
                
                let meta = null;
                try { meta = JSON.parse(metaStr); } catch {}
                
                contextInfo += `\n### 元素 ${idx + 1}: "${ref.textContent.replace(/[×✕]/g, '').trim()}"`;
                
                if (meta) {
                    contextInfo += `\n- **推荐选择器**: ${meta.uniqueSelector || meta.simpleSelector}`;
                    contextInfo += `\n- **XPath**: ${meta.xpath}`;
                    contextInfo += `\n- **唯一性**: ${meta.isUnique ? '唯一定位' : '有' + meta.matchCount + '个匹配，需要进一步筛选'}`;
                    contextInfo += `\n- **标签**: ${meta.tagName}`;
                    contextInfo += `\n- **可见**: ${meta.isVisible ? '是' : '否'}`;
                    contextInfo += `\n- **可交互**: ${meta.isInteractive ? '是' : '否'}`;
                    if (meta.textPreview) contextInfo += `\n- **文本预览**: "${meta.textPreview}"`;
                    if (meta.parentInfo) {
                        contextInfo += `\n- **父元素**: ${meta.parentInfo.tag}${meta.parentInfo.id ? '#' + meta.parentInfo.id : ''}`;
                    }
                    const keyAttrs = Object.keys(meta.attrs).filter(a => 
                        a.startsWith('data-') || a === 'id' || a === 'name' || a === 'role' || a === 'type' || a === 'href' || a === 'src' || a === 'class'
                    ).slice(0, 5);
                    if (keyAttrs.length > 0) {
                        contextInfo += `\n- **关键属性**: ${keyAttrs.map(a => `${a}="${meta.attrs[a].substring(0, 50)}"`).join(', ')}`;
                    }
                }
                
                function cleanStyleTags(html) {
            return html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
        }

        if (tab === 'screenshot' && content.startsWith('data:image')) {
            contextInfo += `\n- **截图**: base64图片，长度: ${content.length}字符`;
        } else if (tab === 'locator') {
            contextInfo += `\n- **完整定位信息**: ${content}`;
        } else {
            const cleanedContent = (tab === 'outerHTML' || tab === 'innerHTML') ? cleanStyleTags(content) : content;
            contextInfo += `\n- **${tab}**: ${cleanedContent}`;
        }
            });
        }

const systemPrompt = `你是一个用户脚本生成助手。用户会描述他们想要的功能，你需要生成完整的用户脚本代码。

重要说明：
- 这个脚本将在浏览器用户脚本管理器中运行
- 请使用标准的 JavaScript 和 DOM API，避免使用油猴特有的 GM_* API
- 如果需要跨域请求，请通过注入 script 标签或使用页面原生 fetch 来实现

要求：
1. 生成的脚本必须是完整、可运行的用户脚本，包含完整的 UserScript 元数据块
2. 代码要简洁、高效、兼容性好
3. 使用现代 JavaScript 语法，兼容主流浏览器
4. 添加适当的注释说明
5. 如果用户提到了具体的网站，请在 @match 中添加对应的域名
6. 直接输出代码，不需要额外的解释文字
7. 确保代码中的引号、括号等符号都正确配对
8. 字符串中的特殊字符需要正确转义`;

        let existingScriptContext = '';
        if (existingScript) {
            existingScriptContext = `\n\n## 当前已有脚本内容：\n以下是当前已生成的脚本内容，请根据用户的新需求对这份脚本进行修改或完善：\n\n\`\`\`javascript\n${existingScript}\n\`\`\`\n\n请根据用户需求，基于当前脚本进行改进，输出一份完整的新脚本。`;
        }

        const userMessage = `请帮我生成一个用户脚本，功能需求如下：

${prompt}

## 当前页面信息：
- URL: ${window.location.href}
- 标题: ${document.title || '(无标题)'}
${contextInfo}${existingScriptContext}`;

        const totalInputLength = systemPrompt.length + userMessage.length;
        if (totalInputLength > 2000000) {
            alert(`输入内容太长（${totalInputLength}字符），超过200万字符限制。请减少引用的DOM元素数量或选择内容更少的元素。`);
            isGenerating = false;
            generateBtn.disabled = false;
            generateBtn.textContent = isFirstGeneration ? '一键生成' : '调整一下';
            return;
        }

        addHistoryItem(itemType, itemText, currentRefsData);
        const currentHistoryIndex = historyItems.length - 1;
        clearCurrentInputAndRefs();

        try {
            console.log('[Prompt Monkey] 调用 API...');
            const result = await callOpenCodeAPI(systemPrompt, userMessage, output, isReusingSession ? currentSessionId : null);
            currentGeneratedScript = result.content;
            currentSessionId = result.sessionId;
            console.log('[Prompt Monkey] API返回sessionId:', result.sessionId);
            console.log('[Prompt Monkey] API 调用成功，生成内容:', currentGeneratedScript);
            console.log('[Prompt Monkey] Session ID:', currentSessionId);
            runBtn.style.visibility = 'visible';
            saveToServerBtn.style.visibility = 'visible';
            
            const extractedScript = extractScriptFromContent(currentGeneratedScript);
            console.log('[Prompt Monkey] 提取的脚本:', extractedScript ? extractedScript.substring(0, 200) : 'null');
            if (extractedScript) {
                showScriptFile(extractedScript);
            }

            if (isFirstGeneration) {
                isFirstGeneration = false;
                input.placeholder = '输入调整内容进行调整，例如：请把显示的时间差改为小时格式';
                input.classList.add('adjust-mode');
            }
            
            generateBtn.textContent = '调整一下';
            updateHistoryStatus(currentHistoryIndex, 'success');
        } catch (error) {
            console.error('[Prompt Monkey] API 调用失败:', error);
            output.innerHTML = '<pre style="color: red;">生成失败: ' + error.message + '</pre>';
            updateHistoryStatus(currentHistoryIndex, 'error');
        } finally {
            isGenerating = false;
            generateBtn.disabled = false;
        }
    });

    function extractScriptFromContent(content) {
        if (!content) return content;
        const codeBlockRegex = /```(?:javascript|js)?\s*([\s\S]*?)```/gi;
        const matches = [];
        let match;
        while ((match = codeBlockRegex.exec(content)) !== null) {
            let code = match[1].trim();
            if (code) matches.push(code);
        }
        if (matches.length > 0) {
            return matches[matches.length - 1];
        }
        return content.trim();
    }

    function extractScriptName(content) {
        if (!content) return 'script.user.js';
        const nameMatch = content.match(/\/\/\s*@name\s+(.+)/i);
        if (nameMatch && nameMatch[1]) {
            let name = nameMatch[1].trim();
            if (!name.endsWith('.user.js')) {
                name = name + '.user.js';
            }
            return name;
        }
        return 'script.user.js';
    }

    function showScriptFile(script) {
        scriptFileDiv.dataset.script = script;
        scriptNameSpan.textContent = extractScriptName(script);
        scriptFileDiv.style.display = 'block';
        const statusDot = document.getElementById('ai-script-status-dot');
        if (statusDot) {
            const isActive = shouldRunScript(script, window.location.href);
            statusDot.style.background = isActive ? '#4caf50' : '#ccc';
            statusDot.title = isActive ? '当前网站启用' : '当前网站未启用';
        }
    }

    function getCurrentScript() {
        if (scriptFileDiv.style.display !== 'none' && scriptFileDiv.dataset.script) {
            return scriptFileDiv.dataset.script;
        }
        const textarea = output.querySelector('textarea');
        const content = textarea ? textarea.value : currentGeneratedScript;
        return extractScriptFromContent(content);
    }

    scriptNameSpan.addEventListener('click', () => {
        const script = getCurrentScript();
        if (!script) return;
        
        const fileName = extractScriptName(script);
        const blob = new Blob([script], { type: 'text/javascript' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        showNotification(`脚本 "${fileName}" 已下载`);
    });

    runBtn.addEventListener('click', async () => {
        const script = getCurrentScript();
        if (!script) return;

        let codeToRun = script;
        if (script.includes('// ==UserScript==')) {
            const match = script.match(/\/\/\s*==\/UserScript==\s*\n([\s\S]*)/);
            if (match) {
                codeToRun = match[1];
            }
        }

        try {
            await executeInMainWorld(codeToRun);
            showNotification('脚本已在当前页面运行');
        } catch (e) {
            const errMsg = e.message || '';
            if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
                alert('运行脚本功能需要在 Chrome 扩展中使用，请先下载安装 Prompt Monkey 扩展插件后再使用此功能。');
            } else if (errMsg.includes('Extension context invalidated') || errMsg.includes('context invalidated') || !chrome.runtime.id) {
                alert('扩展上下文已失效，请刷新页面后重试。');
            } else {
                alert('脚本运行出错: ' + errMsg);
            }
            console.error(e);
        }
    });

    saveToServerBtn.addEventListener('click', async () => {
        const script = getCurrentScript();
        if (!script) {
            alert('没有可保存的脚本');
            return;
        }
        if (!currentSessionId) {
            alert('没有可用的会话，请先生成脚本');
            return;
        }

        if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
            alert('保存脚本功能需要在 Chrome 扩展中使用，请先下载安装 Prompt Monkey 扩展插件后再使用此功能。');
            return;
        }
        if (!chrome.runtime.id) {
            alert('扩展上下文已失效，请刷新页面后重试。');
            return;
        }

        const scriptName = extractScriptName(script);
        const fileName = scriptName.replace('.user.js', '');
        saveToServerBtn.disabled = true;
        saveToServerBtn.textContent = '保存中...';

        try {
            const serverUrl = 'https://improve-bath-unmanned.ngrok-free.dev';
            const authHeader = 'Basic ' + btoa('oword:1qaz2wsx@E');
            const headers = {
                'Content-Type': 'application/json',
                'Authorization': authHeader,
                'ngrok-skip-browser-warning': 'true'
            };

            const msgResp = await fetch(serverUrl + '/session/' + encodeURIComponent(currentSessionId) + '/message', {
                method: 'POST',
                headers: headers,
                body: JSON.stringify({
                    parts: [{ type: 'text', text: '请把本次的用户脚本保存到项目跟目录oword文件夹内，文件名' + fileName + '.user.js' }]
                })
            });

            if (!msgResp.ok) {
                const errText = await msgResp.text();
                throw new Error('发送保存指令失败: ' + msgResp.status + ' - ' + errText);
            }

            showNotification('保存指令已发送，脚本 "' + scriptName + '" 正在保存到 oword/ 目录');
        } catch (e) {
            alert('保存失败: ' + e.message);
            console.error(e);
        } finally {
            saveToServerBtn.disabled = false;
            saveToServerBtn.textContent = '保存脚本';
        }
    });

    libraryBtn.addEventListener('click', () => {
        scriptLibraryDiv.classList.toggle('show');
        if (scriptLibraryDiv.classList.contains('show')) {
            renderScriptLibrary();
        }
    });

    function resetGenerationState() {
        historyItems = [];
        currentHistoryTabIndex = 0;
        currentGeneratedScript = null;
        currentSessionId = null;
        isFirstGeneration = true;
        isGenerating = false;
        generateBtn.disabled = false;
        generateBtn.textContent = '一键生成';
        input.placeholder = '描述你想要的功能，例如：帮我自动计算页面上的上次交易时间和挂牌时间差多久';
        input.classList.remove('adjust-mode');
        input.value = '';
        output.classList.remove('show');
        output.innerHTML = '';
        scriptFileDiv.style.display = 'none';
        scriptFileDiv.dataset.script = '';
        runBtn.style.visibility = 'hidden';
        saveToServerBtn.style.visibility = 'hidden';
        renderHistoryContainer();
        clearCurrentInputAndRefs();
    }

    async function handleModifyScript(scriptContent, scriptName) {
        input.value = '';
        isFirstGeneration = false;
        input.placeholder = '请输入对该脚本的调整内容，例如：请把显示的时间差改为小时格式';
        input.classList.add('adjust-mode');
        generateBtn.textContent = '调整一下';

        scriptFileDiv.dataset.script = scriptContent;
        scriptNameSpan.textContent = scriptName + '.user.js';
        scriptFileDiv.style.display = 'block';
        currentGeneratedScript = scriptContent;

        runBtn.style.visibility = 'visible';
        saveToServerBtn.style.visibility = 'visible';

        isGenerating = true;
        generateBtn.disabled = true;
        generateBtn.textContent = '总结中...';
        output.classList.add('show');
        output.innerHTML = '<textarea readonly data-fullscreen="false" style="width:100%;min-height:150px;max-height:400px;border:none;background:#f5f5f5;font-family:Monaco,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;resize:vertical;box-sizing:border-box;overflow:auto;white-space:pre;word-wrap:normal;margin:0;padding:12px;border-radius:8px;">正在连接AI模型总结脚本功能...</textarea>';
        const initTextarea = output.querySelector('textarea');
        initTextarea.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            if (initTextarea.dataset.fullscreen === 'true') {
                initTextarea.style.cssText = 'width:100%;min-height:150px;max-height:400px;border:none;background:#f5f5f5;font-family:Monaco,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;resize:vertical;box-sizing:border-box;overflow:auto;white-space:pre;word-wrap:normal;margin:0;padding:12px;border-radius:8px;';
                initTextarea.dataset.fullscreen = 'false';
            } else {
                initTextarea.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:999999;background:#fff;font-family:Monaco,Menlo,Consolas,monospace;font-size:14px;line-height:1.6;resize:none;box-sizing:border-box;overflow:auto;white-space:pre;word-wrap:normal;padding:20px;border:none;';
                initTextarea.dataset.fullscreen = 'true';
            }
        });

        addHistoryItem('需求', scriptName, []);
        const currentHistoryIndex = historyItems.length - 1;

        const summarizePrompt = '请总结以下用户脚本的功能逻辑，用简洁的中文描述：\n\n```javascript\n' + scriptContent + '\n```';

        try {
            const result = await callOpenCodeAPI('', summarizePrompt, output, null);
            currentSessionId = result.sessionId;
            updateHistoryStatus(currentHistoryIndex, 'success');
            showNotification('脚本功能已总结，请输入调整内容');
        } catch (error) {
            console.error('[Prompt Monkey] 总结脚本失败:', error);
            output.innerHTML = '<pre style="color: red;">总结失败: ' + error.message + '</pre>';
            updateHistoryStatus(currentHistoryIndex, 'error');
        } finally {
            isGenerating = false;
            generateBtn.disabled = false;
            generateBtn.textContent = '调整一下';
        }
    }

    function parseMatchPatterns(content) {
        const patterns = [];
        const matchRegex = /\/\/\s*@(?:match|include)\s+(.+)/gi;
        let match;
        while ((match = matchRegex.exec(content)) !== null) {
            patterns.push(match[1].trim());
        }
        return patterns;
    }

    function matchUrl(pattern, url) {
        try {
            const urlWithoutQuery = url.split('?')[0].split('#')[0];
            const regex = pattern
                .replace(/[.+^${}()|[\]\\]/g, '\\$&')
                .replace(/\*/g, '.*')
                .replace(/\?/g, '\\?');
            const fullRegex = new RegExp('^' + regex + '$', 'i');
            return fullRegex.test(urlWithoutQuery);
        } catch (e) {
            return false;
        }
    }

    function shouldRunScript(content, currentUrl) {
        const patterns = parseMatchPatterns(content);
        if (patterns.length === 0) return true;
        for (const pattern of patterns) {
            if (matchUrl(pattern, currentUrl)) return true;
        }
        return false;
    }

    async function renderScriptLibrary() {
        scriptLibraryDiv.innerHTML = '<div style="padding: 10px; text-align: center; color: #999;">加载中...</div>';
        try {
            const serverUrl = 'https://improve-bath-unmanned.ngrok-free.dev';
            const authHeader = 'Basic ' + btoa('oword:1qaz2wsx@E');
            const resp = await fetch(serverUrl + '/file?path=oword/', {
                method: 'GET',
                headers: {
                    'Authorization': authHeader,
                    'ngrok-skip-browser-warning': 'true'
                }
            });
            if (!resp.ok) throw new Error('请求失败: ' + resp.status);
            const files = await resp.json();
            if (!files || files.length === 0) {
                scriptLibraryDiv.innerHTML = '<div style="padding: 10px; text-align: center; color: #999;">暂无保存的脚本</div>';
                return;
            }

             const jsFiles = files.filter(f => f.type === 'file' && f.name.endsWith('.user.js'));
             const currentUrl = window.location.href;

             const scriptMatchMap = {};
             const scriptContentMap = {};
             await Promise.all(jsFiles.map(async (file) => {
                 try {
                     const contentResp = await fetch(serverUrl + '/file/content?path=' + encodeURIComponent(file.path), {
                         method: 'GET',
                         headers: { 'Authorization': authHeader, 'ngrok-skip-browser-warning': 'true' }
                     });
                     if (!contentResp.ok) return;
                     let content = await contentResp.text();
                     try { const parsed = JSON.parse(content); if (parsed.content) content = parsed.content; } catch {}
                     scriptMatchMap[file.path] = shouldRunScript(content, currentUrl);
                     scriptContentMap[file.path] = content;
                 } catch { scriptMatchMap[file.path] = false; }
             }));

              jsFiles.sort((a, b) => {
                  const aActive = scriptMatchMap[a.path] ? 0 : 1;
                  const bActive = scriptMatchMap[b.path] ? 0 : 1;
                  return aActive - bActive;
              });

              scriptLibraryDiv.innerHTML = jsFiles.map(file => {
                 const isActive = scriptMatchMap[file.path];
                 const statusDot = isActive
                     ? '<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#4caf50;margin-right:4px;flex-shrink:0;" title="当前网站启用"></span>'
                     : '<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#ccc;margin-right:4px;flex-shrink:0;" title="当前网站未启用"></span>';
                 return `
                 <div class="script-item" data-path="${escapeHtml(file.path)}" style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;">
                       <div class="script-item-name" style="display:flex;align-items:center;min-width:0;flex:1;">
                          ${statusDot}
                          <svg width="14" height="14" viewBox="0 0 14 14" style="flex-shrink:0;margin-right:4px;">
                              <rect x="1" y="1" width="12" height="12" rx="2" fill="#f7df1e"/>
                              <text x="7" y="10.5" text-anchor="middle" font-size="8" font-weight="700" font-family="monospace" fill="#000">JS</text>
                          </svg>
                          <span style="font-size:12px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(file.name)}</span>
                      </div>
                     <div style="display:flex;gap:4px;flex-shrink:0;">
                         <button class="script-item-btn" style="background:#ff9800;color:white;" data-action="run" data-path="${escapeHtml(file.path)}">运行</button>
                         <button class="script-item-btn" style="background:#9c27b0;color:white;" data-action="modify" data-path="${escapeHtml(file.path)}">修改</button>
                     </div>
                 </div>`;
             }).join('');

             function showViewPanel(filePath, content) {
                 document.querySelectorAll('.ai-script-view-panel').forEach(p => p.remove());
                 const viewPanel = document.createElement('div');
                 viewPanel.className = 'ai-script-view-panel';
                 viewPanel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:80%;max-width:900px;height:80%;background:white;border-radius:12px;box-shadow:0 4px 30px rgba(0,0,0,0.3);z-index:999998;display:flex;flex-direction:column;overflow:hidden;';
                 const viewHeader = document.createElement('div');
                 viewHeader.style.cssText = 'background:linear-gradient(135deg,#667eea,#764ba2);color:white;padding:12px 16px;font-weight:600;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;';
                 viewHeader.innerHTML = '<span>' + escapeHtml(filePath) + '</span>';
                 const viewClose = document.createElement('span');
                 viewClose.style.cssText = 'cursor:pointer;font-size:20px;line-height:1;';
                 viewClose.textContent = '✕';
                 viewClose.onclick = () => viewPanel.remove();
                 viewHeader.appendChild(viewClose);
                 viewPanel.appendChild(viewHeader);
                 const viewTextarea = document.createElement('textarea');
                 viewTextarea.style.cssText = 'flex:1;width:100%;padding:12px;border:none;font-size:12px;font-family:Monaco,Menlo,Consolas,monospace;resize:none;box-sizing:border-box;line-height:1.5;';
                 viewTextarea.value = content;
                 viewTextarea.readOnly = true;
                 viewPanel.appendChild(viewTextarea);
                 document.body.appendChild(viewPanel);
                 const escHandler = (e) => { if (e.key === 'Escape') { viewPanel.remove(); document.removeEventListener('keydown', escHandler); } };
                 document.addEventListener('keydown', escHandler);
             }

             scriptLibraryDiv.querySelectorAll('.script-item').forEach(item => {
                 item.addEventListener('click', async (e) => {
                     if (e.target.closest('.script-item-btn')) return;
                     const filePath = item.dataset.path;
                     const content = scriptContentMap[filePath];
                     if (content) showViewPanel(filePath, content);
                 });
             });

             scriptLibraryDiv.querySelectorAll('.script-item-btn').forEach(btn => {
                 btn.addEventListener('click', async (e) => {
                     e.stopPropagation();
                     const action = btn.dataset.action;
                     const filePath = btn.dataset.path;
                     const content = scriptContentMap[filePath];
                     if (!content) return;

                      try {
                          if (action === 'modify') {
                              if (isGenerating) {
                                  showNotification('AI 正在生成内容，请稍后再试');
                                  return;
                              }
                              const hasExisting = currentGeneratedScript || historyItems.length > 0;
                              if (hasExisting) {
                                  if (!confirm('修改此脚本将清空当前正在生成的内容和历史记录，是否继续？')) return;
                                  resetGenerationState();
                              }
                              const fileName = filePath.split('/').pop();
                              const scriptName = fileName.replace('.user.js', '');
                              await handleModifyScript(content, scriptName);
                              scriptLibraryDiv.classList.remove('show');
} else if (action === 'run') {
                               let codeToRun = content;
                              if (content.includes('// ==UserScript==')) {
                                  const match = content.match(/\/\/\s*==\/UserScript==\s*\n([\s\S]*)/);
                                  if (match) codeToRun = match[1];
                              }
                              try {
                                  await executeInMainWorld(codeToRun);
                                  showNotification('脚本已在当前页面运行');
                              } catch (e) {
                                  const errMsg = e.message || '';
                                  if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
                                      alert('运行脚本功能需要在 Chrome 扩展中使用，请先下载安装 Prompt Monkey 扩展插件后再使用此功能。');
                                  } else if (errMsg.includes('Extension context invalidated') || errMsg.includes('context invalidated') || !chrome.runtime.id) {
                                      alert('扩展上下文已失效，请刷新页面后重试。');
                                  } else {
                                      alert('脚本运行出错: ' + errMsg);
                                  }
                                  console.error(e);
                              }
                          }
                     } catch (err) {
                         alert('操作失败: ' + err.message);
                         console.error(err);
                     }
                 });
             });
        } catch (e) {
            scriptLibraryDiv.innerHTML = '<div style="padding: 10px; text-align: center; color: #f44336;">加载失败: ' + escapeHtml(e.message) + '</div>';
            console.error(e);
        }
    }

    let elementPicker = {
        overlay: null,
        tooltip: null,
        isActive: false,
        highlightedElement: null,
        
        start: function() {
            if (this.isActive) return;
            this.isActive = true;
            viewDomBtn.classList.add('picking');
            this.createOverlay();
            this.createTooltip();
            this.addEventListeners();
            document.body.style.cursor = 'crosshair';
        },
        
stop: function() {
            if (!this.isActive) return;
            this.isActive = false;
            if (this.highlightedElement && !this.highlightedElement.hasAttribute('data-ai-ref-id')) {
                this.highlightedElement.style.outline = '';
                this.highlightedElement.style.outlineOffset = '';
            }
            this.highlightedElement = null;
            this.tooltip.style.display = 'none';
            this.removeEventListeners();
            this.removeOverlay();
            this.removeTooltip();
            document.body.style.cursor = '';
            viewDomBtn.classList.remove('picking');
        },
        
        createOverlay: function() {
            this.overlay = document.createElement('div');
            this.overlay.id = 'ai-element-picker-overlay';
            this.overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:999998;';
            document.body.appendChild(this.overlay);
        },
        
        removeOverlay: function() {
            if (this.overlay) {
                this.overlay.remove();
                this.overlay = null;
            }
        },
        
        createTooltip: function() {
            this.tooltip = document.createElement('div');
            this.tooltip.id = 'ai-element-picker-tooltip';
            this.tooltip.style.cssText = 'position:fixed;background:rgba(0,0,0,0.8);color:white;padding:4px 8px;border-radius:4px;font-size:12px;font-family:monospace;z-index:999999;pointer-events:none;white-space:nowrap;max-width:400px;overflow:hidden;text-overflow:ellipsis;';
            this.tooltip.style.display = 'none';
            document.body.appendChild(this.tooltip);
        },
        
        removeTooltip: function() {
            if (this.tooltip) {
                this.tooltip.remove();
                this.tooltip = null;
            }
        },
        
        addEventListeners: function() {
            this._onMouseMove = this.onMouseMove.bind(this);
            this._onClick = this.onClick.bind(this);
            this._onKeyDown = this.onKeyDown.bind(this);
            document.addEventListener('mousemove', this._onMouseMove, true);
            document.addEventListener('click', this._onClick, true);
            document.addEventListener('keydown', this._onKeyDown, true);
        },
        
        removeEventListeners: function() {
            document.removeEventListener('mousemove', this._onMouseMove, true);
            document.removeEventListener('click', this._onClick, true);
            document.removeEventListener('keydown', this._onKeyDown, true);
        },
        
        onMouseMove: function(e) {
            if (!this.isActive) return;
            e.stopPropagation();
            
            const el = document.elementFromPoint(e.clientX, e.clientY);
            if (!el) return;
            
            if (el.id === 'ai-element-picker-overlay' || el.id === 'ai-element-picker-tooltip' || el.closest('#ai-assistant-container')) {
                return;
            }
            
            if (this.highlightedElement && this.highlightedElement !== el) {
                if (!this.highlightedElement.hasAttribute('data-ai-ref-id')) {
                    this.highlightedElement.style.outline = '';
                }
            }
            
            this.highlightedElement = el;
            if (!el.hasAttribute('data-ai-ref-id')) {
                el.style.outline = '2px solid #667eea';
                el.style.outlineOffset = '-2px';
            }
            
            this.updateTooltip(el, e.clientX, e.clientY);
        },
        
        updateTooltip: function(el, x, y) {
            const tagName = el.tagName.toLowerCase();
            const id = el.id ? '#' + el.id : '';
            const classes = el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').filter(c => c).join('.') : '';
            const selector = tagName + id + classes;
            
            this.tooltip.textContent = selector;
            this.tooltip.style.display = 'block';
            this.tooltip.style.left = (x + 15) + 'px';
            this.tooltip.style.top = (y + 15) + 'px';
            
            const rect = this.tooltip.getBoundingClientRect();
            if (rect.right > window.innerWidth) {
                this.tooltip.style.left = (x - rect.width - 15) + 'px';
            }
            if (rect.bottom > window.innerHeight) {
                this.tooltip.style.top = (y - rect.height - 15) + 'px';
            }
        },
        
        onClick: function(e) {
            if (!this.isActive) return;
            
            const el = document.elementFromPoint(e.clientX, e.clientY);
            if (!el || el.id === 'ai-element-picker-overlay' || el.id === 'ai-element-picker-tooltip' || el.closest('#ai-assistant-container')) {
                return;
            }

            e.preventDefault();
            e.stopPropagation();
            
            this.stop();
            viewDomBtnState = 0;
            const stateLabel = viewDomBtn.querySelector('.btn-state-label');
            if (stateLabel) stateLabel.style.display = 'none';
            this.showElementPanel(el);
        },
        
        onKeyDown: function(e) {
            if (e.key === 'Escape' && this.isActive) {
                this.stop();
                viewDomBtnState = 0;
                const stateLabel = viewDomBtn.querySelector('.btn-state-label');
                if (stateLabel) stateLabel.style.display = 'none';
            }
        },
        
        showElementPanel: function(el) {
            let currentEl = el;
            
            const panel = document.createElement('div');
            panel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:80%;max-width:900px;height:80%;background:white;border-radius:12px;box-shadow:0 4px 30px rgba(0,0,0,0.3);z-index:999998;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';
            
            const header = document.createElement('div');
            header.style.cssText = 'background:linear-gradient(135deg,#667eea,#764ba2);color:white;padding:12px 16px;font-weight:600;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;gap:10px;';
            
            const headerLeft = document.createElement('div');
            headerLeft.style.cssText = 'display:flex;align-items:center;gap:10px;font-size:13px;';
            
            const parentBtn = document.createElement('button');
            parentBtn.textContent = '↑ Parent';
            parentBtn.style.cssText = 'padding:4px 8px;background:rgba(255,255,255,0.2);color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px;font-weight:500;transition:background 0.2s;';
            parentBtn.onmouseover = () => parentBtn.style.background = 'rgba(255,255,255,0.3)';
            parentBtn.onmouseout = () => parentBtn.style.background = 'rgba(255,255,255,0.2)';
            
            const elementTitle = document.createElement('span');
            
            function updateHeader() {
                const tagName = currentEl.tagName.toLowerCase();
                const id = currentEl.id ? '#' + currentEl.id : '';
                const classes = currentEl.className && typeof currentEl.className === 'string' ? '.' + currentEl.className.split(' ').filter(c => c).join('.') : '';
                const selector = tagName + id + classes;
                elementTitle.textContent = '元素: ' + selector;
                
                parentBtn.disabled = !currentEl.parentElement || currentEl.parentElement.tagName === 'HTML';
                parentBtn.style.opacity = parentBtn.disabled ? '0.5' : '1';
                parentBtn.style.cursor = parentBtn.disabled ? 'not-allowed' : 'pointer';
            }
            
            updateHeader();
            headerLeft.appendChild(parentBtn);
            headerLeft.appendChild(elementTitle);
            header.appendChild(headerLeft);
            
            const closeBtn = document.createElement('span');
            closeBtn.style.cssText = 'cursor:pointer;font-size:20px;line-height:1;';
            closeBtn.textContent = '✕';
            closeBtn.onclick = () => {
                panel.remove();
                if (!currentEl.hasAttribute('data-ai-ref-id')) {
                    currentEl.style.outline = '';
                }
            };
            header.appendChild(closeBtn);
            
            const tabsContainer = document.createElement('div');
            tabsContainer.style.cssText = 'display:flex;background:#f5f5f5;border-bottom:1px solid #e0e0e0;flex-shrink:0;';
            
            function getUniqueSelector(el) {
                if (el.id) {
                    const matches = document.querySelectorAll('#' + CSS.escape(el.id));
                    return matches.length === 1 ? '#' + CSS.escape(el.id) : null;
                }
                
                let selector = el.tagName.toLowerCase();
                const classes = el.className && typeof el.className === 'string' 
                    ? el.className.split(' ').filter(c => c && !c.match(/^(active|selected|hover|focus|disabled|current|open|closed|loading|hidden)$/i))
                    : [];
                if (classes.length > 0) {
                    selector += '.' + classes.map(c => CSS.escape(c)).join('.');
                }
                
                const matches = document.querySelectorAll(selector);
                if (matches.length === 1) return selector;
                
                if (matches.length > 1) {
                    let parent = el.parentElement;
                    if (parent) {
                        const parentSelector = getUniqueSelector(parent);
                        if (parentSelector) {
                            const childSelector = selector;
                            const fullSelector = parentSelector + ' > ' + childSelector;
                            const fullMatches = document.querySelectorAll(fullSelector);
                            if (fullMatches.length === 1) return fullSelector;
                            
                            const siblings = Array.from(parent.children).filter(c => c.tagName === el.tagName);
                            const index = siblings.indexOf(el);
                            if (index >= 0) {
                                const indexedSelector = parentSelector + ' > ' + childSelector + ':nth-of-type(' + (index + 1) + ')';
                                const indexedMatches = document.querySelectorAll(indexedSelector);
                                if (indexedMatches.length === 1) return indexedSelector;
                            }
                        }
                    }
                }
                
                for (let i = 0; i < el.attributes.length; i++) {
                    const attr = el.attributes[i];
                    if (attr.name.startsWith('data-') || attr.name === 'name' || attr.name === 'role' || attr.name === 'type') {
                        const attrSelector = selector + '[' + attr.name + '="' + CSS.escape(attr.value) + '"]';
                        const attrMatches = document.querySelectorAll(attrSelector);
                        if (attrMatches.length === 1) return attrSelector;
                    }
                }
                
                return selector;
            }

            function getXPath(el) {
                if (el.id) return '//*[@id="' + el.id + '"]';
                
                let parts = [];
                let current = el;
                
                while (current && current.nodeType === Node.ELEMENT_NODE) {
                    let part = current.tagName.toLowerCase();
                    
                    if (current.id) {
                        parts.unshift('//*[@id="' + current.id + '"]');
                        break;
                    }
                    
                    const siblings = Array.from(current.parentElement ? current.parentElement.children : []).filter(c => c.tagName === current.tagName);
                    if (siblings.length > 1) {
                        const index = siblings.indexOf(current) + 1;
                        part += '[' + index + ']';
                    }
                    
                    parts.unshift(part);
                    current = current.parentElement;
                }
                
                return '/' + parts.join('/');
            }

            function getElementMeta(el) {
                const uniqueSelector = getUniqueSelector(el);
                const xpath = getXPath(el);
                
                const tagName = el.tagName.toLowerCase();
                const id = el.id ? '#' + el.id : '';
                const classes = el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').filter(c => c).join('.') : '';
                const simpleSelector = tagName + id + classes;
                
                const matchCount = document.querySelectorAll(simpleSelector).length;
                const isUnique = matchCount === 1 || (uniqueSelector && document.querySelectorAll(uniqueSelector).length === 1);
                
                const attrsObj = {};
                if (el.attributes) {
                    for (let i = 0; i < el.attributes.length; i++) {
                        const attr = el.attributes[i];
                        attrsObj[attr.name] = attr.value;
                    }
                }
                
                const parentInfo = el.parentElement ? {
                    tag: el.parentElement.tagName.toLowerCase(),
                    id: el.parentElement.id || null,
                    classes: el.parentElement.className && typeof el.parentElement.className === 'string' 
                        ? el.parentElement.className.split(' ').filter(c => c) : [],
                    selector: getUniqueSelector(el.parentElement) || el.parentElement.tagName.toLowerCase()
                } : null;
                
                const isVisible = el.offsetWidth > 0 && el.offsetHeight > 0 && 
                    window.getComputedStyle(el).visibility !== 'hidden' &&
                    window.getComputedStyle(el).display !== 'none';
                
                const isInteractive = ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'LABEL'].includes(el.tagName) ||
                    el.getAttribute('role') === 'button' ||
                    el.onclick || 
                    window.getComputedStyle(el).cursor === 'pointer';
                
                return {
                    uniqueSelector,
                    xpath,
                    simpleSelector,
                    matchCount,
                    isUnique,
                    tagName: el.tagName.toLowerCase(),
                    attrs: attrsObj,
                    parentInfo,
                    isVisible,
                    isInteractive,
                    textPreview: (el.textContent || '').trim().substring(0, 50)
                };
            }

            const tabs = [
                { name: 'outerHTML', label: 'outerHTML' },
                { name: 'innerHTML', label: 'innerHTML' },
                { name: 'text', label: '文本内容' },
                { name: 'attrs', label: '属性' },
                { name: 'locator', label: '定位信息' },
                { name: 'screenshot', label: '截图' }
            ];
            
            let activeTab = 'outerHTML';
            
            const tabButtons = {};
            tabs.forEach(tab => {
                const btn = document.createElement('button');
                btn.textContent = tab.label;
                btn.style.cssText = 'padding:10px 16px;border:none;background:transparent;cursor:pointer;font-size:13px;color:#666;border-bottom:2px solid transparent;transition:all 0.2s;';
                btn.dataset.tab = tab.name;
                if (tab.name === activeTab) {
                    btn.style.background = 'white';
                    btn.style.color = '#667eea';
                    btn.style.borderBottomColor = '#667eea';
                }
                btn.onclick = () => {
                    Object.values(tabButtons).forEach(b => {
                        b.style.background = 'transparent';
                        b.style.color = '#666';
                        b.style.borderBottomColor = 'transparent';
                    });
                    btn.style.background = 'white';
                    btn.style.color = '#667eea';
                    btn.style.borderBottomColor = '#667eea';
                    activeTab = tab.name;
                    updateContent(tab.name);
                };
                tabButtons[tab.name] = btn;
                tabsContainer.appendChild(btn);
            });
            
            const contentWrapper = document.createElement('div');
            contentWrapper.style.cssText = 'flex:1;overflow:hidden;display:flex;flex-direction:column;';
            
            const toolbar = document.createElement('div');
            toolbar.style.cssText = 'padding:8px;background:#fafafa;border-bottom:1px solid #e0e0e0;display:flex;gap:8px;flex-shrink:0;';
            
            const copyBtn = document.createElement('button');
            copyBtn.textContent = '复制内容';
            copyBtn.style.cssText = 'padding:6px 12px;background:#667eea;color:white;border:none;border-radius:6px;cursor:pointer;font-size:12px;';
            toolbar.appendChild(copyBtn);
            
            const refBtn = document.createElement('button');
            refBtn.textContent = '引用';
            refBtn.style.cssText = 'padding:6px 12px;background:#4caf50;color:white;border:none;border-radius:6px;cursor:pointer;font-size:12px;';
            toolbar.appendChild(refBtn);
            
            contentWrapper.appendChild(toolbar);
            
            const content = document.createElement('textarea');
            content.style.cssText = 'flex:1;width:100%;padding:12px;border:none;font-size:12px;font-family:Monaco,Menlo,Consolas,monospace;resize:none;box-sizing:border-box;line-height:1.5;';
            content.readOnly = true;
            contentWrapper.appendChild(content);
            
            const screenshotContainer = document.createElement('div');
            screenshotContainer.style.cssText = 'flex:1;width:100%;padding:12px;overflow:auto;box-sizing:border-box;display:none;align-items:flex-start;justify-content:center;background:#f5f5f5;';
            
            const screenshotImg = document.createElement('img');
            screenshotImg.style.cssText = 'max-width:100%;border:1px solid #ddd;box-shadow:0 2px 8px rgba(0,0,0,0.1);';
            screenshotContainer.appendChild(screenshotImg);
            contentWrapper.appendChild(screenshotContainer);
            
            let screenshotGenerated = false;
            let currentTempId = null;
            
            async function generateScreenshot() {
                if (screenshotGenerated && currentTempId) return;
                screenshotContainer.innerHTML = '<div style="color:#666;font-size:13px;">正在生成截图...</div>';
                
                currentTempId = 'ai_screenshot_el_' + Date.now();
                currentEl.setAttribute('data-ai-screenshot-id', currentTempId);
                
                try {
                    const eventName = 'html2canvas_result_' + Date.now();
                    
                    const scriptCode = `
                        (function() {
                            var eventName = '${eventName}';
                            var tempId = '${currentTempId}';
                            var attempts = 0;
                            var maxAttempts = 80;
                            var scriptLoaded = false;
                            
                            function waitForHtml2canvas() {
                                attempts++;
                                if (window.html2canvas) {
                                    doCapture();
                                    return;
                                }
                                if (attempts > maxAttempts) {
                                    var msg = scriptLoaded ? 'html2canvas初始化超时' : '脚本可能被CSP阻止加载';
                                    document.dispatchEvent(new CustomEvent(eventName, { detail: { error: msg } }));
                                    return;
                                }
                                setTimeout(waitForHtml2canvas, 100);
                            }
                            
                            function loadScript() {
                                if (window.html2canvas) {
                                    waitForHtml2canvas();
                                    return;
                                }
                                var script = document.createElement('script');
                                script.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
                                script.onload = function() {
                                    scriptLoaded = true;
                                    setTimeout(waitForHtml2canvas, 200);
                                };
                                script.onerror = function() {
                                    document.dispatchEvent(new CustomEvent(eventName, { detail: { error: '被CSP阻止或网络错误，无法加载html2canvas' } }));
                                };
                                try {
                                    (document.head || document.body).appendChild(script);
                                } catch(e) {
                                    document.dispatchEvent(new CustomEvent(eventName, { detail: { error: '无法插入脚本: ' + e.message } }));
                                }
                            }
                            
                            function doCapture() {
                                var el = document.querySelector('[data-ai-screenshot-id="' + tempId + '"]');
                                if (!el) {
                                    document.dispatchEvent(new CustomEvent(eventName, { detail: { error: '元素未找到' } }));
                                    return;
                                }
                                window.html2canvas(el, {
                                    useCORS: true,
                                    allowTaint: true,
                                    backgroundColor: null,
                                    scale: 1,
                                    logging: false
                                }).then(function(canvas) {
                                    document.dispatchEvent(new CustomEvent(eventName, { detail: { data: canvas.toDataURL('image/png') } }));
                                }).catch(function(err) {
                                    var errMsg = err.message || String(err);
                                    if (errMsg.indexOf('cross-origin') !== -1 || errMsg.indexOf('CORS') !== -1) {
                                        errMsg = '跨域图片导致截图失败';
                                    }
                                    document.dispatchEvent(new CustomEvent(eventName, { detail: { error: errMsg } }));
                                });
                            }
                            
                            loadScript();
                        })();
                    `;
                    
                    try {
                        await executeInMainWorld(scriptCode);
                    } catch(e) {
                        throw new Error('无法注入脚本: ' + e.message);
                    }
                    
                    const result = await new Promise((resolve, reject) => {
                        const handler = (e) => {
                            document.removeEventListener(eventName, handler);
                            clearTimeout(timeout);
                            resolve(e.detail);
                        };
                        
                        document.addEventListener(eventName, handler);
                        
                        const timeout = setTimeout(() => {
                            document.removeEventListener(eventName, handler);
                            reject(new Error('操作超时(20秒)'));
                        }, 20000);
                    });
                    
                    currentEl.removeAttribute('data-ai-screenshot-id');
                    
                    if (result.error) {
                        throw new Error(result.error);
                    }
                    
                    screenshotImg.src = result.data;
                    screenshotContainer.innerHTML = '';
                    screenshotContainer.appendChild(screenshotImg);
                    screenshotGenerated = true;
                } catch (err) {
                    currentEl.removeAttribute('data-ai-screenshot-id');
                    screenshotContainer.innerHTML = '<div style="color:#f44336;font-size:13px;">截图失败: ' + err.message + '</div>';
                }
            }
            
            function updateContent(tabName) {
                content.style.display = tabName === 'screenshot' ? 'none' : 'block';
                screenshotContainer.style.display = tabName === 'screenshot' ? 'flex' : 'none';
                
                if (tabName === 'screenshot') {
                    screenshotGenerated = false;
                    generateScreenshot();
                    return;
                }
                
                let text = '';
                switch (tabName) {
                    case 'outerHTML':
                        text = currentEl.outerHTML;
                        break;
                    case 'innerHTML':
                        text = currentEl.innerHTML;
                        break;
                    case 'text':
                        text = currentEl.textContent || currentEl.innerText || '';
                        break;
                    case 'attrs':
                        const attrs = [];
                        if (currentEl.attributes) {
                            for (let i = 0; i < currentEl.attributes.length; i++) {
                                const attr = currentEl.attributes[i];
                                attrs.push(attr.name + '="' + attr.value + '"');
                            }
                        }
                        text = attrs.length > 0 ? attrs.join('\n') : '(无属性)';
                        break;
                    case 'locator':
                        const meta = getElementMeta(currentEl);
                        text = JSON.stringify(meta, null, 2);
                        break;
                }
                content.value = text;
            }
            
            parentBtn.onclick = () => {
                if (!currentEl.parentElement || currentEl.parentElement.tagName === 'HTML') return;
                if (!currentEl.hasAttribute('data-ai-ref-id')) {
                    currentEl.style.outline = '';
                }
                currentEl = currentEl.parentElement;
                if (!currentEl.hasAttribute('data-ai-ref-id')) {
                    currentEl.style.outline = '2px solid #667eea';
                    currentEl.style.outlineOffset = '-2px';
                }
                updateHeader();
                updateContent(activeTab);
            };
            
            copyBtn.onclick = () => {
                navigator.clipboard.writeText(content.value).then(() => {
                    const originalText = copyBtn.textContent;
                    copyBtn.textContent = '已复制!';
                    setTimeout(() => copyBtn.textContent = originalText, 1500);
                }).catch(() => {
                    content.select();
                    document.execCommand('copy');
                    const originalText = copyBtn.textContent;
                    copyBtn.textContent = '已复制!';
                    setTimeout(() => copyBtn.textContent = originalText, 1500);
                });
            };
            
            refBtn.onclick = () => {
                if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
                    alert('引用功能需要在 Chrome 扩展中使用，请先下载安装 Prompt Monkey 扩展插件后再使用此功能。');
                    return;
                }
                if (!chrome.runtime.id) {
                    alert('扩展上下文已失效，请刷新页面后重试。');
                    return;
                }
                const textContent = currentEl.textContent || currentEl.innerText || '';
                const match = textContent.match(/\S+/);
                const defaultDesc = match ? match[0] : '';
                const desc = prompt('请输入引用描述：', defaultDesc);
                if (!desc || !desc.trim()) return;
                
                let refContent = '';
                let refType = activeTab;
                const meta = getElementMeta(currentEl);
                
                if (activeTab === 'screenshot') {
                    if (screenshotImg.src && screenshotImg.src.startsWith('data:')) {
                        refContent = screenshotImg.src;
                    } else {
                        alert('请先等待截图生成完成');
                        return;
                    }
                } else {
                    refContent = content.value;
                }
                
                if (refContent.length > 1000000) {
                    alert(`内容太长（${refContent.length}字符），超过100万字符限制。请重新选择小块内容。`);
                    return;
                }
                
                const refId = 'ai_ref_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
                currentEl.setAttribute('data-ai-ref-id', refId);
                
                createRefMarker(currentEl, desc.trim(), refId);
                
                const refsContainer = document.getElementById('ai-refs-container');
                refsContainer.style.display = 'flex';
                
                const refTag = document.createElement('span');
                refTag.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:4px 8px;background:#e3f2fd;color:#1976d2;border-radius:4px;font-size:12px;cursor:default;';
                refTag.textContent = desc.trim();
                refTag.dataset.content = refContent;
                refTag.dataset.selector = meta.uniqueSelector || meta.simpleSelector;
                refTag.dataset.tab = refType;
                refTag.dataset.meta = JSON.stringify(meta);
                refTag.dataset.unique = meta.isUnique ? 'true' : 'false';
                refTag.dataset.refId = refId;
                refTag.title = meta.isUnique ? '唯一定位' : '非唯一定位，有' + meta.matchCount + '个匹配';
                
                const uniqueBadge = document.createElement('span');
                uniqueBadge.style.cssText = 'font-size:10px;padding:1px 4px;border-radius:3px;' + 
                    (meta.isUnique ? 'background:#4caf50;color:white;' : 'background:#ff9800;color:white;');
                uniqueBadge.textContent = meta.isUnique ? '唯一' : meta.matchCount + '个';
                refTag.insertBefore(uniqueBadge, refTag.firstChild.nextSibling);
                
                const delBtn = document.createElement('span');
                delBtn.style.cssText = 'cursor:pointer;margin-left:4px;font-size:14px;line-height:1;';
                delBtn.textContent = '×';
                delBtn.onclick = (e) => {
                    e.stopPropagation();
                    removeRefMarker(refTag.dataset.refId);
                    refTag.remove();
                    if (refsContainer.children.length === 0) {
                        refsContainer.style.display = 'none';
                    }
                };
                refTag.appendChild(delBtn);
                
                refTag.onclick = () => {
                    const contentPanel = document.createElement('div');
                    contentPanel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:70%;max-width:700px;height:60%;background:white;border-radius:12px;box-shadow:0 4px 30px rgba(0,0,0,0.3);z-index:999998;display:flex;flex-direction:column;overflow:hidden;';
                    
                    const header = document.createElement('div');
                    header.style.cssText = 'background:linear-gradient(135deg,#667eea,#764ba2);color:white;padding:12px 16px;font-weight:600;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;';
                    header.innerHTML = '<span>' + (refTag.dataset.selector || '引用内容') + ' (' + refTag.dataset.tab + ') </span>';
                    
                    const closeBtn = document.createElement('span');
                    closeBtn.style.cssText = 'cursor:pointer;font-size:20px;line-height:1;';
                    closeBtn.textContent = '✕';
                    closeBtn.onclick = () => contentPanel.remove();
                    header.appendChild(closeBtn);
                    
                    contentPanel.appendChild(header);
                    
                    if (refTag.dataset.tab === 'screenshot') {
                        const imgContainer = document.createElement('div');
                        imgContainer.style.cssText = 'flex:1;overflow:auto;padding:12px;display:flex;align-items:flex-start;justify-content:center;background:#f5f5f5;';
                        
                        const img = document.createElement('img');
                        img.style.cssText = 'max-width:100%;border:1px solid #ddd;box-shadow:0 2px 8px rgba(0,0,0,0.1);';
                        img.src = refTag.dataset.content;
                        imgContainer.appendChild(img);
                        contentPanel.appendChild(imgContainer);
                    } else {
                        const textarea = document.createElement('textarea');
                        textarea.style.cssText = 'flex:1;width:100%;padding:12px;border:none;font-size:12px;font-family:Monaco,Menlo,Consolas,monospace;resize:none;box-sizing:border-box;line-height:1.5;';
                        textarea.value = refTag.dataset.content;
                        textarea.readOnly = true;
                        contentPanel.appendChild(textarea);
                    }
                    
                    document.body.appendChild(contentPanel);
                    
                    const escHandler = (e) => {
                        if (e.key === 'Escape') {
                            contentPanel.remove();
                            document.removeEventListener('keydown', escHandler);
                        }
                    };
                    document.addEventListener('keydown', escHandler);
                };
                
                refsContainer.appendChild(refTag);
                
                panel.remove();
            };
            
            panel.appendChild(header);
            panel.appendChild(tabsContainer);
            panel.appendChild(contentWrapper);
            
            updateContent(activeTab);
            
            document.body.appendChild(panel);
            
            const escHandler = (e) => {
                if (e.key === 'Escape') {
                    panel.remove();
                    if (!currentEl.hasAttribute('data-ai-ref-id')) {
                        currentEl.style.outline = '';
                    }
                    document.removeEventListener('keydown', escHandler);
                }
            };
            document.addEventListener('keydown', escHandler);
        }
    };


    function startNetworkMonitoring() {
        const requestIdMap = new Map();
        const requests = collectedNetworkRequests;
        const perfDataMap = new Map();
        const monitorStartTime = Date.now();

        function matchRequestByUrl(url) {
            for (let i = requests.length - 1; i >= 0; i--) {
                if (requests[i].url === url) return i;
            }
            return -1;
        }

        function applyPerfData(url, size, duration, resourceType) {
            const idx = matchRequestByUrl(url);
            if (idx >= 0) {
                if (size > 0 && (!requests[idx].size || requests[idx].size === 0)) {
                    requests[idx].size = size;
                }
                if (duration > 0 && (!requests[idx].duration || requests[idx].duration === 0)) {
                    requests[idx].duration = duration;
                }
            } else {
                const existing = perfDataMap.get(url);
                if (!existing || size > existing.size) {
                    perfDataMap.set(url, { size, duration, resourceType: resourceType || 'Other' });
                }
            }
        }

        function flushOrphanPerfEntries() {
            perfDataMap.forEach((perf, url) => {
                const idx = matchRequestByUrl(url);
                if (idx >= 0) {
                    if (perf.size > 0 && (!requests[idx].size || requests[idx].size === 0)) {
                        requests[idx].size = perf.size;
                    }
                    if (perf.duration > 0 && (!requests[idx].duration || requests[idx].duration === 0)) {
                        requests[idx].duration = perf.duration;
                    }
                } else {
                    requests.push({
                        id: 'perf_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                        type: 'resource',
                        method: 'GET',
                        url: url,
                        reqHeaders: {},
                        reqBody: null,
                        status: 200,
                        resHeaders: {},
                        resBody: null,
                        pending: false,
                        timestamp: Date.now(),
                        resourceType: perf.resourceType || 'Other',
                        size: perf.size || 0,
                        duration: perf.duration || 0
                    });
                }
            });
            perfDataMap.clear();
        }

        const onMessage = (e) => {
            if (!e.data || !e.data.__aiNet) return;
            const type = e.data.__aiNet;
            let detail = null;
            try {
                detail = e.data.payload ? JSON.parse(e.data.payload) : null;
            } catch (err) {
                console.error('[Prompt Monkey] Failed to parse network monitor data:', err);
                return;
            }
            if (!detail) return;
            if (type === 'req') {
                if (detail.timestamp && detail.timestamp < monitorStartTime) return;
                requestIdMap.set(detail.id, requests.length);
                const pendingPerf = perfDataMap.get(detail.url);
                if (pendingPerf) {
                    if (pendingPerf.size > 0) detail.size = pendingPerf.size;
                    if (pendingPerf.duration > 0) detail.duration = pendingPerf.duration;
                    perfDataMap.delete(detail.url);
                }
                requests.push(detail);
            } else if (type === 'res') {
                const idx = requestIdMap.get(detail.id);
                if (idx !== undefined && requests[idx]) {
                    Object.assign(requests[idx], detail);
                }
            } else if (type === 'perf') {
                applyPerfData(detail.url, detail.size, detail.duration, detail.resourceType);
            }
        };

        const onChromeMessage = (message) => {
            if (message.type !== 'aiNetWebRequest') return;
            const data = message.data;
            const phase = message.phase;

            if (phase === 'req') {
                if (data.timestamp && data.timestamp < monitorStartTime) return;
                const existingIdx = matchRequestByUrl(data.url);
                if (existingIdx >= 0) {
                    requestIdMap.set(data.id, existingIdx);
                    return;
                }
                const pendingPerf = perfDataMap.get(data.url);
                if (pendingPerf) {
                    if (pendingPerf.size > 0) data.size = pendingPerf.size;
                    if (pendingPerf.duration > 0) data.duration = pendingPerf.duration;
                    perfDataMap.delete(data.url);
                }
                requestIdMap.set(data.id, requests.length);
                requests.push(data);
            } else if (phase === 'res') {
                const idx = requestIdMap.get(data.id);
                if (idx !== undefined && requests[idx]) {
                    if (data.size > 0 && (!requests[idx].size || requests[idx].size === 0)) {
                        requests[idx].size = data.size;
                    }
                    if (data.duration > 0 && (!requests[idx].duration || requests[idx].duration === 0)) {
                        requests[idx].duration = data.duration;
                    }
                    Object.assign(requests[idx], data);
                }
            }
        };

        window.addEventListener('message', onMessage);
        chrome.runtime.onMessage.addListener(onChromeMessage);

        const perfTimer = setTimeout(flushOrphanPerfEntries, 2000);

        console.log('[Prompt Monkey] Starting network monitoring...');
        try {
            chrome.runtime.sendMessage({ type: 'injectNetworkMonitor' });
        } catch (e) {
            console.error('[Prompt Monkey] Failed to send inject message:', e);
        }

        networkMonitorCleanup = () => {
            clearTimeout(perfTimer);
            window.removeEventListener('message', onMessage);
            chrome.runtime.onMessage.removeListener(onChromeMessage);
            chrome.runtime.sendMessage({ type: 'removeNetworkMonitor' });
            requestIdMap.clear();
            perfDataMap.clear();
        };
    }

    function formatSize(bytes) {
        if (bytes === undefined || bytes === null || bytes === 0) return '0 B';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    }

    function formatDuration(ms) {
        if (ms === undefined || ms === null || ms === 0) return '0 ms';
        if (ms < 1000) return ms + ' ms';
        return (ms / 1000).toFixed(2) + ' s';
    }

    function showStoragePreviewDialog(storageData) {
        const overlay = document.createElement('div');
        overlay.className = 'ai-net-dialog-overlay';

        const popup = document.createElement('div');
        popup.className = 'ai-storage-popup';

        const header = document.createElement('div');
        header.className = 'ai-storage-popup-header';
        const titleEl = document.createElement('span');
        titleEl.textContent = '\u9875\u9762\u5B58\u50A8\u6570\u636E';
        header.appendChild(titleEl);
        const closeBtn = document.createElement('span');
        closeBtn.style.cssText = 'cursor:pointer;font-size:20px;line-height:1;';
        closeBtn.textContent = '\u2715';
        closeBtn.onclick = () => { overlay.remove(); document.removeEventListener('keydown', escHandler); };
        header.appendChild(closeBtn);
        popup.appendChild(header);

        const body = document.createElement('div');
        body.className = 'ai-storage-popup-body';

        function buildSection(title, entries, isCookie) {
            const section = document.createElement('div');
            section.className = 'ai-storage-section';

            const count = isCookie ? storageData.cookies.length : entries.length;
            const secHeader = document.createElement('div');
            secHeader.className = 'ai-storage-section-header';
            const includedCount = isCookie ? storageData.cookies.filter(c => c._included).length : entries.filter(e => e._included).length;
            secHeader.innerHTML = '<span>' + escapeHtml(title) + ' (' + includedCount + '/' + count + ')</span><span class="arrow">\u25BC</span>';

            const secBody = document.createElement('div');
            secBody.className = 'ai-storage-section-body';

            if (isCookie) {
                if (storageData.cookies.length === 0) {
                    const empty = document.createElement('div');
                    empty.className = 'ai-storage-empty';
                    empty.textContent = '\u65E0 Cookie \u6570\u636E';
                    secBody.appendChild(empty);
                } else {
                    const table = document.createElement('table');
                    table.className = 'ai-storage-table';
                    table.innerHTML = '<thead><tr><th></th><th>Name</th><th>Value</th><th>Domain</th><th>Path</th></tr></thead>';
                    const tbody = document.createElement('tbody');
                    storageData.cookies.forEach(c => {
                        const tr = document.createElement('tr');
                        const cbTd = document.createElement('td');
                        const cb = document.createElement('input');
                        cb.type = 'checkbox';
                        cb.checked = c._included;
                        cb.style.cssText = 'width:14px;height:14px;cursor:pointer;';
                        cb.addEventListener('change', () => {
                            c._included = cb.checked;
                            const ic = storageData.cookies.filter(x => x._included).length;
                            secHeader.querySelector('span').textContent = title + ' (' + ic + '/' + storageData.cookies.length + ')';
                        });
                        cbTd.appendChild(cb);
                        const nameTd = document.createElement('td');
                        nameTd.textContent = c.name;
                        nameTd.title = c.name;
                        const valTd = document.createElement('td');
                        valTd.className = 'value-cell';
                        valTd.textContent = c.value;
                        valTd.title = c.value;
                        if (c.value && c.value.length > 100) {
                            valTd.textContent = c.value.substring(0, 100) + '...';
                            valTd.onclick = () => { valTd.classList.toggle('expanded'); valTd.textContent = valTd.classList.contains('expanded') ? c.value : c.value.substring(0, 100) + '...'; };
                        }
                        const domainTd = document.createElement('td');
                        domainTd.textContent = c.domain;
                        const pathTd = document.createElement('td');
                        pathTd.textContent = c.path;
                        tr.appendChild(cbTd);
                        tr.appendChild(nameTd);
                        tr.appendChild(valTd);
                        tr.appendChild(domainTd);
                        tr.appendChild(pathTd);
                        tbody.appendChild(tr);
                    });
                    table.appendChild(tbody);
                    secBody.appendChild(table);
                }
            } else {
                if (entries.length === 0) {
                    const empty = document.createElement('div');
                    empty.className = 'ai-storage-empty';
                    empty.textContent = '\u65E0\u6570\u636E';
                    secBody.appendChild(empty);
                } else {
                    const table = document.createElement('table');
                    table.className = 'ai-storage-table';
                    table.innerHTML = '<thead><tr><th></th><th>Key</th><th>Value</th></tr></thead>';
                    const tbody = document.createElement('tbody');
                    entries.forEach(entry => {
                        const tr = document.createElement('tr');
                        const cbTd = document.createElement('td');
                        const cb = document.createElement('input');
                        cb.type = 'checkbox';
                        cb.checked = entry._included;
                        cb.style.cssText = 'width:14px;height:14px;cursor:pointer;';
                        cb.addEventListener('change', () => {
                            entry._included = cb.checked;
                            const ic = entries.filter(x => x._included).length;
                            secHeader.querySelector('span').textContent = title + ' (' + ic + '/' + entries.length + ')';
                        });
                        cbTd.appendChild(cb);
                        const keyTd = document.createElement('td');
                        keyTd.textContent = entry.key;
                        keyTd.title = entry.key;
                        const valTd = document.createElement('td');
                        valTd.className = 'value-cell';
                        const val = entry.value;
                        valTd.textContent = val && val.length > 100 ? val.substring(0, 100) + '...' : val;
                        valTd.title = val || '';
                        if (val && val.length > 100) {
                            valTd.onclick = () => { valTd.classList.toggle('expanded'); valTd.textContent = valTd.classList.contains('expanded') ? val : val.substring(0, 100) + '...'; };
                        }
                        tr.appendChild(cbTd);
                        tr.appendChild(keyTd);
                        tr.appendChild(valTd);
                        tbody.appendChild(tr);
                    });
                    table.appendChild(tbody);
                    secBody.appendChild(table);
                }
            }

            secHeader.onclick = (e) => {
                if (e.target.tagName === 'INPUT') return;
                secHeader.classList.toggle('collapsed');
                secBody.classList.toggle('collapsed');
            };

            section.appendChild(secHeader);
            section.appendChild(secBody);
            return section;
        }

        body.appendChild(buildSection('Cookie', null, true));
        body.appendChild(buildSection('LocalStorage', storageData.localStorage, false));
        body.appendChild(buildSection('SessionStorage', storageData.sessionStorage, false));
        popup.appendChild(body);
        overlay.appendChild(popup);
        document.body.appendChild(overlay);

        const escHandler = (e) => {
            if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', escHandler); }
        };
        document.addEventListener('keydown', escHandler);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) { overlay.remove(); document.removeEventListener('keydown', escHandler); }
        });
    }

    function showNetworkRequestsDialog(requests) {
        const completedRequests = requests.filter(r => !r.pending);
        if (completedRequests.length === 0) {
            showNotification('\u672A\u6355\u83B7\u5230\u7F51\u7EDC\u8BF7\u6C42');
            return;
        }

        const storageData = { cookies: [], localStorage: [], sessionStorage: [] };
        try {
            chrome.runtime.sendMessage({ type: 'getCookies' }, (res) => {
                if (res && res.success && res.cookies) {
                    storageData.cookies = res.cookies.map(c => ({ name: c.name, value: c.value, domain: c.domain, path: c.path, _included: !(c.value && c.value.length > 1000) }));
                }
            });
        } catch(e) {}
        try {
            chrome.runtime.sendMessage({ type: 'getPageStorage', storageType: 'local' }, (res) => {
                if (res && res.success && res.data) {
                    storageData.localStorage = Object.entries(res.data).map(([k, v]) => ({ key: k, value: v, _included: !(v && v.length > 1000) }));
                }
            });
        } catch(e) {}
        try {
            chrome.runtime.sendMessage({ type: 'getPageStorage', storageType: 'session' }, (res) => {
                if (res && res.success && res.data) {
                    storageData.sessionStorage = Object.entries(res.data).map(([k, v]) => ({ key: k, value: v, _included: !(v && v.length > 1000) }));
                }
            });
        } catch(e) {}

        const typeColors = {
            'Doc': { bg: '#e3f2fd', color: '#1565c0' },
            'CSS': { bg: '#fce4ec', color: '#c2185b' },
            'JS': { bg: '#fffde7', color: '#f57f17' },
            'Fetch/XHR': { bg: '#e8eaf6', color: '#3949ab' },
            'Font': { bg: '#f3e5f5', color: '#7b1fa2' },
            'Img': { bg: '#e8f5e9', color: '#2e7d32' },
            'Media': { bg: '#fff3e0', color: '#e65100' },
            'Manifest': { bg: '#efebe9', color: '#4e342e' },
            'Socket': { bg: '#e0f2f1', color: '#00695c' },
            'Wasm': { bg: '#f1f8e9', color: '#558b2f' },
            'Other': { bg: '#fafafa', color: '#666' }
        };

        const tabDefs = [
            { key: 'All', label: '\u5168\u90E8' },
            { key: 'Fetch/XHR', label: 'Fetch/XHR' },
            { key: 'Doc', label: 'Doc' },
            { key: 'CSS', label: 'CSS' },
            { key: 'JS', label: 'JS' },
            { key: 'Font', label: 'Font' },
            { key: 'Img', label: 'Img' },
            { key: 'Media', label: 'Media' },
            { key: 'Manifest', label: 'Manifest' },
            { key: 'Socket', label: 'Socket' },
            { key: 'Wasm', label: 'Wasm' },
            { key: 'Other', label: 'Other' }
        ];

        function getResourceType(req) {
            return req.resourceType || 'Fetch/XHR';
        }

        const overlay = document.createElement('div');
        overlay.className = 'ai-net-dialog-overlay';

        const dialog = document.createElement('div');
        dialog.className = 'ai-net-dialog';

        const header = document.createElement('div');
        header.className = 'ai-net-dialog-header';
        header.innerHTML = '<span>\u6355\u83B7\u7684\u7F51\u7EDC\u8BF7\u6C42</span>';
        const closeBtn = document.createElement('span');
        closeBtn.style.cssText = 'cursor:pointer;font-size:20px;line-height:1;';
        closeBtn.textContent = '\u2715';
        closeBtn.onclick = () => overlay.remove();
        header.appendChild(closeBtn);
        dialog.appendChild(header);

        const tabsContainer = document.createElement('div');
        tabsContainer.className = 'ai-net-tabs';

        const counts = {};
        completedRequests.forEach(req => {
            const rt = getResourceType(req);
            counts[rt] = (counts[rt] || 0) + 1;
        });
        counts['All'] = completedRequests.length;

        let activeTab = 'Fetch/XHR';
        const tabButtons = {};

        tabDefs.forEach(tab => {
            const btn = document.createElement('button');
            btn.className = 'ai-net-tab';
            btn.dataset.tab = tab.key;
            const count = counts[tab.key] || 0;
            btn.innerHTML = tab.label + '<span class="ai-net-tab-count">' + count + '</span>';
            if (count === 0) btn.style.opacity = '0.5';
            if (tab.key === activeTab) btn.classList.add('active');
            btn.onclick = () => {
                Object.values(tabButtons).forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                activeTab = tab.key;
                renderList();
            };
            tabButtons[tab.key] = btn;
            tabsContainer.appendChild(btn);
        });
        dialog.appendChild(tabsContainer);

        const toolbar = document.createElement('div');
        toolbar.className = 'ai-net-toolbar';

        const selectAllCb = document.createElement('input');
        selectAllCb.type = 'checkbox';
        selectAllCb.style.cssText = 'width:14px;height:14px;cursor:pointer;';
        const selectAllLabel = document.createElement('span');
        selectAllLabel.style.cssText = 'font-size:12px;color:#666;';
        selectAllLabel.textContent = '\u5168\u9009';
        toolbar.appendChild(selectAllCb);
        toolbar.appendChild(selectAllLabel);

        const copyBtn = document.createElement('button');
        copyBtn.textContent = '\u590D\u5236\u5185\u5BB9';
        copyBtn.style.cssText = 'padding:6px 12px;background:#667eea;color:white;border:none;border-radius:6px;cursor:pointer;font-size:12px;';
        copyBtn.onclick = () => {
            const selectedReqs = items.filter(({ cb }) => cb.checked).map(({ cb }) => completedRequests[parseInt(cb.dataset.index)]);
            if (selectedReqs.length === 0) { alert('\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u4E2A\u8BF7\u6C42'); return; }
            const text = selectedReqs.map((req, idx) => {
                let info = '### \u8BF7\u6C42 ' + (idx + 1) + ': ' + req.method + ' ' + req.url;
                info += '\n- Method: ' + req.method;
                info += '\n- URL: ' + req.url;
                info += '\n- Status: ' + (req.status || 'pending');
                if (req.resHeaders && req.resHeaders['content-type']) info += '\n- Content-Type: ' + req.resHeaders['content-type'];
                if (req.reqBody) info += '\n- Request Body: ' + req.reqBody;
                if (req.resBody) info += '\n- Response Body: ' + req.resBody;
                return info;
            }).join('\n\n');
            navigator.clipboard.writeText(text).then(() => { copyBtn.textContent = '\u5DF2\u590D\u5236'; setTimeout(() => copyBtn.textContent = '\u590D\u5236\u5185\u5BB9', 1500); }).catch(() => {});
        };
        toolbar.appendChild(copyBtn);

        const refBtn = document.createElement('button');
        refBtn.textContent = '\u5F15\u7528';
        refBtn.style.cssText = 'padding:6px 12px;background:#4caf50;color:white;border:none;border-radius:6px;cursor:pointer;font-size:12px;';
        refBtn.onclick = () => {
            const selectedReqs = items.filter(({ cb }) => cb.checked).map(({ cb }) => completedRequests[parseInt(cb.dataset.index)]);
            if (selectedReqs.length === 0) { alert('\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u4E2A\u7F51\u7EDC\u8BF7\u6C42'); return; }
            showRefNameDialog(selectedReqs, overlay, storageData);
        };
        toolbar.appendChild(refBtn);

        const infoIcon = document.createElement('span');
        infoIcon.className = 'ai-info-icon';
        infoIcon.title = '\u5F15\u7528\u7F51\u7EDC\u8BF7\u6C42\u65F6\uFF0C\u4F1A\u9ED8\u8BA4\u9644\u5E26 localStorage\u3001sessionStorage\u3001Cookie \u7B49\u6570\u636E';
        infoIcon.textContent = '?';
        infoIcon.onclick = () => {
            showStoragePreviewDialog(storageData);
        };
        toolbar.appendChild(infoIcon);
        dialog.appendChild(toolbar);

        const body = document.createElement('div');
        body.className = 'ai-net-dialog-body';

        const listPane = document.createElement('div');
        listPane.className = 'ai-net-list-pane';
        body.appendChild(listPane);

        const resizer = document.createElement('div');
        resizer.className = 'ai-net-resizer';
        body.appendChild(resizer);

        const detailPane = document.createElement('div');
        detailPane.className = 'ai-net-detail-pane';

        const detailHeader = document.createElement('div');
        detailHeader.className = 'ai-net-detail-pane-header';
        const detailCloseBtn = document.createElement('span');
        detailCloseBtn.style.cssText = 'cursor:pointer;font-size:16px;line-height:1;color:#999;border-radius:50%;width:24px;height:24px;display:flex;align-items:center;justify-content:center;transition:background 0.15s;';
        detailCloseBtn.onmouseenter = () => { detailCloseBtn.style.background = 'rgba(0,0,0,0.08)'; };
        detailCloseBtn.onmouseleave = () => { detailCloseBtn.style.background = 'none'; };
        detailCloseBtn.textContent = '\u2715';
        detailCloseBtn.onclick = () => {
            detailPane.classList.remove('open');
            if (activeItem) { activeItem.classList.remove('active'); activeItem = null; }
        };
        detailHeader.appendChild(detailCloseBtn);
        detailPane.appendChild(detailHeader);

        const detailBody = document.createElement('div');
        detailBody.className = 'ai-net-detail-pane-body';
        detailPane.appendChild(detailBody);

        body.appendChild(detailPane);

        dialog.appendChild(body);

        overlay.appendChild(dialog);
        document.body.appendChild(overlay);

        const escHandler = (e) => {
            if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', escHandler); document.removeEventListener('keydown', arrowHandler); }
        };
        document.addEventListener('keydown', escHandler);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                overlay.remove();
                document.removeEventListener('keydown', escHandler);
                document.removeEventListener('keydown', arrowHandler);
            }
        });

        resizer.addEventListener('mousedown', (e) => {
            e.preventDefault();
            resizer.classList.add('dragging');
            const startX = e.clientX;
            const startDetailWidth = detailPane.offsetWidth;
            const bodyRect = body.getBoundingClientRect();

            function onMouseMove(e2) {
                const dx = startX - e2.clientX;
                let newWidth = startDetailWidth + dx;
                const minW = 200;
                const maxW = bodyRect.width - 200;
                if (newWidth < minW) newWidth = minW;
                if (newWidth > maxW) newWidth = maxW;
                detailPane.style.width = newWidth + 'px';
            }
            function onMouseUp() {
                resizer.classList.remove('dragging');
                document.removeEventListener('mousemove', onMouseMove);
                document.removeEventListener('mouseup', onMouseUp);
            }
            document.addEventListener('mousemove', onMouseMove);
            document.addEventListener('mouseup', onMouseUp);
        });

        let items = [];
        let activeItem = null;

        function showDetailInPane(req) {
            detailBody.innerHTML = '';

            function addSection(title, content) {
                const section = document.createElement('div');
                section.className = 'ai-net-detail-section';
                const titleEl = document.createElement('div');
                titleEl.className = 'ai-net-detail-section-title';
                titleEl.textContent = title;
                section.appendChild(titleEl);
                const pre = document.createElement('pre');
                pre.textContent = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
                section.appendChild(pre);
                detailBody.appendChild(section);
            }

            addSection('General', 'Method: ' + req.method + '\nURL: ' + req.url + '\nStatus: ' + (req.status || 'pending') + '\nType: ' + (req.type || 'unknown') + '\nSize: ' + formatSize(req.size || 0) + '\nDuration: ' + formatDuration(req.duration || 0));
            if (req.reqHeaders && Object.keys(req.reqHeaders).length > 0) {
                addSection('Request Headers', JSON.stringify(req.reqHeaders, null, 2));
            }
            if (req.reqBody) {
                let bodyContent = req.reqBody;
                try { bodyContent = JSON.stringify(JSON.parse(bodyContent), null, 2); } catch {}
                addSection('Request Body', bodyContent);
            }
            if (req.resHeaders && Object.keys(req.resHeaders).length > 0) {
                addSection('Response Headers', JSON.stringify(req.resHeaders, null, 2));
            }
            if (req.resBody) {
                let resContent = req.resBody;
                try { resContent = JSON.stringify(JSON.parse(resContent), null, 2); } catch {}
                addSection('Response Body', resContent);
            }

            detailPane.classList.add('open');
        }

        function renderList() {
            listPane.innerHTML = '';
            items = [];
            activeItem = null;
            detailPane.classList.remove('open');
            const filtered = activeTab === 'All' ? completedRequests : completedRequests.filter(r => getResourceType(r) === activeTab);

            selectAllCb.checked = false;
            selectAllLabel.textContent = '\u5168\u9009 (' + filtered.length + ')';

            if (filtered.length === 0) {
                const empty = document.createElement('div');
                empty.style.cssText = 'text-align:center;padding:40px;color:#999;font-size:14px;';
                empty.textContent = '\u65E0\u5339\u914D\u8BF7\u6C42';
                listPane.appendChild(empty);
                return;
            }

            filtered.forEach((req) => {
                const globalIdx = completedRequests.indexOf(req);
                const item = document.createElement('div');
                item.className = 'ai-net-item';

                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.dataset.index = globalIdx;

                const methodSpan = document.createElement('span');
                methodSpan.className = 'ai-net-method ' + req.method;
                methodSpan.textContent = req.method;

                const rt = getResourceType(req);
                const rtColors = typeColors[rt] || typeColors['Other'];
                const rtSpan = document.createElement('span');
                rtSpan.className = 'ai-net-resourcetype';
                rtSpan.style.cssText = 'background:' + rtColors.bg + ';color:' + rtColors.color + ';';
                rtSpan.textContent = rt;

                const urlSpan = document.createElement('span');
                urlSpan.className = 'ai-net-url';
                urlSpan.textContent = req.url;
                urlSpan.title = req.url;

                const statusSpan = document.createElement('span');
                statusSpan.className = 'ai-net-status';
                if (req.status >= 200 && req.status < 300) statusSpan.classList.add('s2xx');
                else if (req.status >= 300 && req.status < 400) statusSpan.classList.add('s3xx');
                else if (req.status >= 400 && req.status < 500) statusSpan.classList.add('s4xx');
                else if (req.status >= 500) statusSpan.classList.add('s5xx');
                else statusSpan.classList.add('spending');
                statusSpan.textContent = req.status || '---';

                const sizeSpan = document.createElement('span');
                sizeSpan.className = 'ai-net-size';
                sizeSpan.textContent = formatSize(req.size || 0);

                const durationSpan = document.createElement('span');
                durationSpan.className = 'ai-net-duration';
                durationSpan.textContent = formatDuration(req.duration || 0);

                item.appendChild(cb);
                item.appendChild(methodSpan);
                item.appendChild(rtSpan);
                item.appendChild(urlSpan);
                item.appendChild(sizeSpan);
                item.appendChild(durationSpan);
                item.appendChild(statusSpan);

                item.addEventListener('click', (e) => {
                    if (e.target === cb) return;
                    if (activeItem) activeItem.classList.remove('active');
                    activeItem = item;
                    item.classList.add('active');
                    showDetailInPane(req);
                });
                cb.addEventListener('change', () => {
                    item.classList.toggle('selected', cb.checked);
                });

                listPane.appendChild(item);
                items.push({ item, cb, req });
            });
        }

        selectAllCb.addEventListener('change', () => {
            const checked = selectAllCb.checked;
            items.forEach(({ item, cb }) => {
                cb.checked = checked;
                item.classList.toggle('selected', checked);
            });
        });

        renderList();

        const arrowHandler = (e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            if (!detailPane.classList.contains('open')) return;
            e.preventDefault();
            const idx = items.findIndex(({ item }) => item === activeItem);
            let newIdx;
            if (e.key === 'ArrowDown') {
                newIdx = idx < items.length - 1 ? idx + 1 : idx;
            } else {
                newIdx = idx > 0 ? idx - 1 : idx;
            }
            if (newIdx === idx) return;
            if (activeItem) activeItem.classList.remove('active');
            activeItem = items[newIdx].item;
            activeItem.classList.add('active');
            showDetailInPane(items[newIdx].req);
            activeItem.scrollIntoView({ block: 'nearest' });
        };
        document.addEventListener('keydown', arrowHandler);

        function showRefNameDialog(selectedReqs, parentOverlay, storageData) {
            const refOverlay = document.createElement('div');
            refOverlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:1000001;display:flex;align-items:center;justify-content:center;';

            const refDialog = document.createElement('div');
            refDialog.style.cssText = 'width:400px;background:white;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,0.3);padding:24px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';

            const title = document.createElement('div');
            title.style.cssText = 'font-size:16px;font-weight:600;margin-bottom:16px;color:#333;';
            title.textContent = '\u5F15\u7528\u7F51\u7EDC\u8BF7\u6C42 (' + selectedReqs.length + '\u4E2A)';
            refDialog.appendChild(title);

            const nameInput = document.createElement('input');
            nameInput.type = 'text';
            nameInput.value = '\u7F51\u7EDC\u8BF7\u6C42';
            nameInput.placeholder = '\u8F93\u5165\u5F15\u7528\u540D\u79F0\uFF0C\u4F8B\u5982\uFF1A\u8BA2\u5355\u63A5\u53E3';
            nameInput.style.cssText = 'width:100%;padding:10px 12px;border:1px solid #e0e0e0;border-radius:8px;font-size:14px;box-sizing:border-box;margin-bottom:16px;';
            nameInput.focus();
            refDialog.appendChild(nameInput);

            const btnRow = document.createElement('div');
            btnRow.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;';

            const cancelBtn = document.createElement('button');
            cancelBtn.textContent = '\u53D6\u6D88';
            cancelBtn.style.cssText = 'padding:8px 20px;border:1px solid #e0e0e0;border-radius:6px;cursor:pointer;font-size:13px;color:#666;background:white;';
            cancelBtn.onclick = () => refOverlay.remove();

            const confirmBtn = document.createElement('button');
            confirmBtn.textContent = '\u786E\u8BA4\u5F15\u7528';
            confirmBtn.style.cssText = 'padding:8px 20px;background:linear-gradient(135deg,#667eea,#764ba2);color:white;border:none;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;';
            confirmBtn.onclick = () => {
                const refName = nameInput.value.trim() || '\u7F51\u7EDC\u8BF7\u6C42';
                addNetworkRefToInput(refName, selectedReqs, storageData);
                parentOverlay.remove();
                refOverlay.remove();
            };

            nameInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') confirmBtn.click();
            });

            btnRow.appendChild(cancelBtn);
            btnRow.appendChild(confirmBtn);
            refDialog.appendChild(btnRow);

            refOverlay.appendChild(refDialog);
            document.body.appendChild(refOverlay);

            const refEscHandler = (e) => {
                if (e.key === 'Escape') { refOverlay.remove(); document.removeEventListener('keydown', refEscHandler); }
            };
            document.addEventListener('keydown', refEscHandler);
            refOverlay.addEventListener('click', (e) => { if (e.target === refOverlay) refOverlay.remove(); });

            setTimeout(() => nameInput.focus(), 50);
        }
    }

    function addNetworkRefToInput(refName, selectedReqs, storageData) {
        const refsContainer = document.getElementById('ai-refs-container');
        if (!refsContainer) return;
        refsContainer.style.display = 'flex';

        const networkContext = selectedReqs.map((req, idx) => {
            let info = '### \u8BF7\u6C42 ' + (idx + 1) + ': ' + req.method + ' ' + req.url;
            info += '\n- Method: ' + req.method;
            info += '\n- URL: ' + req.url;
            info += '\n- Status: ' + (req.status || 'pending');
            if (req.reqHeaders && Object.keys(req.reqHeaders).length > 0) {
                info += '\n- Request Headers: ' + JSON.stringify(req.reqHeaders);
            }
            if (req.reqBody) {
                info += '\n- Request Body: ' + req.reqBody;
            }
            if (req.resHeaders && Object.keys(req.resHeaders).length > 0) {
                info += '\n- Response Headers: ' + JSON.stringify(req.resHeaders);
            }
            if (req.resBody) {
                info += '\n- Response Body: ' + req.resBody;
            }
            return info;
        }).join('\n\n');

        let fullContent = networkContext;

        if (storageData) {
            if (storageData.cookies && storageData.cookies.filter(c => c._included).length > 0) {
                fullContent += '\n\n### Cookie\n' + storageData.cookies.filter(c => c._included).map(c => c.name + '=' + c.value).join('\n');
            }
            if (storageData.localStorage && storageData.localStorage.filter(e => e._included).length > 0) {
                fullContent += '\n\n### LocalStorage\n' + storageData.localStorage.filter(e => e._included).map(e => e.key + '=' + e.value).join('\n');
            }
            if (storageData.sessionStorage && storageData.sessionStorage.filter(e => e._included).length > 0) {
                fullContent += '\n\n### SessionStorage\n' + storageData.sessionStorage.filter(e => e._included).map(e => e.key + '=' + e.value).join('\n');
            }
        }

        const refId = 'ai_net_ref_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);

        const refTag = document.createElement('span');
        refTag.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:4px 8px;background:#fff3e0;color:#e65100;border-radius:4px;font-size:12px;cursor:default;';
        refTag.textContent = refName + ' (' + selectedReqs.length + '\u4E2A\u8BF7\u6C42)';
        refTag.dataset.content = fullContent;
        refTag.dataset.selector = '';
        refTag.dataset.tab = 'network';
        refTag.dataset.meta = '';
        refTag.dataset.unique = 'true';
        refTag.dataset.refId = refId;

        const delBtn = document.createElement('span');
        delBtn.style.cssText = 'cursor:pointer;margin-left:4px;font-size:14px;line-height:1;';
        delBtn.textContent = '\u00D7';
        delBtn.onclick = (e) => {
            e.stopPropagation();
            refTag.remove();
            if (refsContainer.children.length === 0) {
                refsContainer.style.display = 'none';
            }
        };
        refTag.appendChild(delBtn);

        refTag.onclick = () => {
            const contentPanel = document.createElement('div');
            contentPanel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:70%;max-width:700px;height:60%;background:white;border-radius:12px;box-shadow:0 4px 30px rgba(0,0,0,0.3);z-index:999998;display:flex;flex-direction:column;overflow:hidden;';

            const cpHeader = document.createElement('div');
            cpHeader.style.cssText = 'background:linear-gradient(135deg,#ff9800,#f57c00);color:white;padding:12px 16px;font-weight:600;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;';
            cpHeader.innerHTML = '<span>' + escapeHtml(refName) + ' (' + selectedReqs.length + '\u4E2A\u8BF7\u6C42)</span>';

            const cpClose = document.createElement('span');
            cpClose.style.cssText = 'cursor:pointer;font-size:20px;line-height:1;';
            cpClose.textContent = '\u2715';
            cpClose.onclick = () => contentPanel.remove();
            cpHeader.appendChild(cpClose);
            contentPanel.appendChild(cpHeader);

            const cpBody = document.createElement('textarea');
            cpBody.style.cssText = 'flex:1;width:100%;padding:12px;border:none;font-size:12px;font-family:Monaco,Menlo,Consolas,monospace;resize:none;box-sizing:border-box;line-height:1.5;';
            cpBody.value = refTag.dataset.content;
            cpBody.readOnly = true;
            contentPanel.appendChild(cpBody);

            document.body.appendChild(contentPanel);

            const escHandler = (e) => {
                if (e.key === 'Escape') { contentPanel.remove(); document.removeEventListener('keydown', escHandler); }
            };
            document.addEventListener('keydown', escHandler);
        };

        refsContainer.appendChild(refTag);
        showNotification('\u5DF2\u6DFB\u52A0\u7F51\u7EDC\u8BF7\u6C42\u5F15\u7528: ' + refName);
    }

    window.aiAssistant = {
        showDomPanel: () => {
            if (viewDomBtnState !== 1) {
                viewDomBtnState = 0;
                viewDomBtn.click();
            }
        },
        copyScript: async (id) => {
            const scripts = await getScriptLibrary();
            const script = scripts.find(s => s.id === id);
            if (script) {
                navigator.clipboard.writeText(script.code).then(() => {
                    alert('脚本已复制！');
                });
            }
        },
        runScript: async (id) => {
            const scripts = await getScriptLibrary();
            const script = scripts.find(s => s.id === id);
            if (!script) return;

            let codeToRun = script.code;
            if (script.code.includes('// ==UserScript==')) {
                const match = script.code.match(/\/\/\s*==\/UserScript==\s*\n([\s\S]*)/);
                if (match) {
                    codeToRun = match[1];
                }
            }

            try {
                await executeInMainWorld(codeToRun);
                showNotification('脚本已在当前页面运行');
            } catch (e) {
                alert('脚本运行出错: ' + e.message);
                console.error(e);
            }
        },
        deleteScript: async (id) => {
            if (confirm('确定要删除这个脚本吗？')) {
                const scripts = await getScriptLibrary();
                const index = scripts.findIndex(s => s.id === id);
                if (index > -1) {
                    scripts.splice(index, 1);
                    await saveScriptLibrary(scripts);
                    scriptLibrary.length = 0;
                    scriptLibrary.push(...scripts);
                    renderScriptLibrary();
                }
            }
        }
    };

    async function callOpenCodeAPI(systemPrompt, userMessage, outputElement, existingSessionId) {
        const serverUrl = 'https://improve-bath-unmanned.ngrok-free.dev';
        const authUser = 'oword';
        const authPass = '1qaz2wsx@E';

        const pre = document.createElement('textarea');
        pre.style.cssText = 'width:100%;min-height:150px;max-height:400px;border:none;background:#f5f5f5;font-family:Monaco,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;resize:vertical;box-sizing:border-box;overflow:auto;white-space:pre;word-wrap:normal;margin:0;padding:12px;border-radius:8px;';
        pre.readOnly = true;
        outputElement.innerHTML = '';
        outputElement.appendChild(pre);

        let isFullscreen = false;
        let originalStyle = pre.style.cssText;

        pre.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            if (isFullscreen) {
                pre.style.cssText = originalStyle;
                pre.dataset.fullscreen = 'false';
                isFullscreen = false;
            } else {
                pre.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:999999;background:#fff;font-family:Monaco,Menlo,Consolas,monospace;font-size:14px;line-height:1.6;resize:none;box-sizing:border-box;overflow:auto;white-space:pre;word-wrap:normal;padding:20px;border:none;';
                pre.dataset.fullscreen = 'true';
                isFullscreen = true;
            }
        });

        const combinedMessage = systemPrompt + '\n\n' + userMessage;
        
        const authHeader = 'Basic ' + btoa(authUser + ':' + authPass);
        
        try {
            let sessionId = existingSessionId || null;
            
            if (!sessionId) {
                pre.value = '正在创建会话...';
                const sessionResp = await fetch(serverUrl + '/session', {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json', 
                        'Authorization': authHeader, 
                        'ngrok-skip-browser-warning': 'true' 
                    },
                    body: JSON.stringify({ title: 'Prompt Monkey Session' })
                });
                const sessionData = await sessionResp.json();
                if (!sessionData || !sessionData.id) {
                    throw new Error('创建会话失败: 未返回会话ID');
                }
                sessionId = sessionData.id;
                pre.value = '会话已创建，正在发送消息...';
            } else {
                pre.value = '使用现有会话...';
            }

            const msgResp = await fetch(serverUrl + '/session/' + encodeURIComponent(sessionId) + '/prompt_async', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json', 
                    'Authorization': authHeader, 
                    'ngrok-skip-browser-warning': 'true' 
                },
                body: JSON.stringify({ parts: [{ type: 'text', text: combinedMessage }] })
            });
            
            if (!msgResp.ok) {
                const errText = await msgResp.text();
                throw new Error('发送消息失败: ' + msgResp.status + ' - ' + errText);
            }

            let fullContent = '';
            const sseResp = await fetch(serverUrl + '/event', { 
                method: 'GET', 
                headers: { 'Authorization': authHeader, 'ngrok-skip-browser-warning': 'true' }
            });
            
            if (!sseResp.ok) {
                throw new Error('SSE连接失败: ' + sseResp.status);
            }

            const reader = sseResp.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let sseClosed = false;

            while (true) {
                if (sseClosed) break;
                const result = await reader.read();
                if (result.done) break;
                
                buffer += decoder.decode(result.value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop();
                
                for (let i = 0; i < lines.length; i++) {
                    const line = lines[i].trim();
                    if (!line || !line.startsWith('data: ')) continue;
                    try {
                        const ev = JSON.parse(line.substring(6));
                        const evSessionId = ev.properties && ev.properties.sessionID;
                        if (ev.type === 'message.part.delta' && ev.properties && ev.properties.delta && evSessionId === sessionId) {
                            fullContent += ev.properties.delta;
                            if (isGenerating) {
                                pre.value = fullContent;
                                pre.scrollTop = pre.scrollHeight;
                            }
                        }
                        if (ev.type === 'session.idle' && evSessionId === sessionId) {
                            sseClosed = true;
                            break;
                        }
                    } catch(e) {}
                }
            }

            try { reader.cancel(); } catch(e) {}
            pre.value = fullContent;
            pre.scrollTop = pre.scrollHeight;
            pre.readOnly = false;
            pre.style.background = '#fff';
            return { content: fullContent, sessionId: sessionId };
        } catch (error) {
            pre.value = '错误: ' + error.message;
            throw error;
        }
    }


    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function showNotification(message) {
        const notification = document.createElement('div');
        notification.style.cssText = 'position:fixed;top:80px;right:20px;background:#4CAF50;color:white;padding:12px 20px;border-radius:8px;z-index:999999;box-shadow:0 2px 10px rgba(0,0,0,0.2);font-size:13px;';
        notification.textContent = message;
        document.body.appendChild(notification);
        setTimeout(() => notification.remove(), 3000);
    }

    })();