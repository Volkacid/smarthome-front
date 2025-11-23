// WebSocket Client for Smart Home Integration
class WebSocketClient {
    constructor() {
        this.ws = null;
        this.config = null;
        this.configLoaded = false;
        this.configPromise = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectInterval = 5000; // 5 seconds
        this.connectionTimeout = 10000; // 10 seconds
        this.requestTimeout = 60000; // 60 seconds
        this.messageHandlers = new Map();
        this.pendingRequests = new Map();
        this.requestId = 0;
        
        // Ping-Pong tracking
        this.lastMessageTime = null;
        this.pingPongInterval = null;
        this.pingPongTimeout = 300000; // 5 minutes (ping-pong keeps connection alive but doesn't trigger onmessage)
        
        // Load config and store promise
        this.configPromise = this.loadConfig().then(() => {
            // Update settings from config after loading
            if (this.config) {
                this.maxReconnectAttempts = this.config.maxReconnectAttempts || 5;
                this.reconnectInterval = this.config.reconnectInterval || 5000;
                this.connectionTimeout = this.config.connectionTimeout || 10000;
                this.requestTimeout = this.config.requestTimeout || 60000;
            }
            this.configLoaded = true;
        });
        this.setupDefaultHandlers();
    }

    async loadConfig() {
        // Default config with all possible parameters
        const defaultConfig = {
            ws_endpoint: "ws://127.0.0.1:3333/ws/user",
            user_token: "",
            maxReconnectAttempts: 5,
            reconnectInterval: 5000,
            connectionTimeout: 10000,
            requestTimeout: 10000,
            debug: true,
            logLevel: 'info'
        };
        
        try {
            // First priority: try to fetch config.yaml
            try {
                const response = await fetch('config.yaml');
                if (response.ok) {
                    const text = await response.text();
                    const yamlConfig = this.parseYaml(text);
                    // Merge with defaults, yaml config takes priority
                    this.config = { ...defaultConfig, ...yamlConfig };
                    console.log('Config loaded from config.yaml:', this.config);
                    return;
                }
            } catch (yamlError) {
                console.warn('Failed to load config.yaml, trying fallback:', yamlError.message);
            }
            
            // Second priority: try to load from global config
            if (window.SmartHomeConfig) {
                this.config = { ...defaultConfig, ...window.SmartHomeConfig };
                console.log('Config loaded from global SmartHomeConfig:', this.config);
                return;
            }
            
            // Final fallback: use default config
            this.config = defaultConfig;
            console.warn('Using default config. Please provide config.yaml or SmartHomeConfig');
        } catch (error) {
            console.error('Error loading config:', error);
            this.config = defaultConfig;
        }
    }

    parseYaml(text) {
        const lines = text.split('\n');
        const config = {};
        
        lines.forEach(line => {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('#')) {
                const colonIndex = trimmed.indexOf(':');
                if (colonIndex > 0) {
                    const key = trimmed.substring(0, colonIndex).trim();
                    let value = trimmed.substring(colonIndex + 1).trim();
                    
                    // Remove quotes if present
                    value = value.replace(/^["']|["']$/g, '');
                    
                    // Try to parse as number if it looks like one
                    if (/^-?\d+$/.test(value)) {
                        config[key] = parseInt(value, 10);
                    } else if (/^-?\d+\.\d+$/.test(value)) {
                        config[key] = parseFloat(value);
                    } else if (value === 'true' || value === 'false') {
                        config[key] = value === 'true';
                    } else {
                        config[key] = value;
                    }
                }
            }
        });
        
        return config;
    }

    setupDefaultHandlers() {
        // Initialize data handlers
        this.dataHandlers = new WebSocketDataHandlers();
        
        // Handle join message
        this.messageHandlers.set('join_msg', (data) => {
            console.log('Received join message:', data);
            this.handleJoinMessage(data);
        });

        // Handle page messages
        const pageTypes = [
            'dashboard_page_msg',
            'lighting_page_msg', 
            'climate_page_msg',
            'devices_page_msg',
            'safety_page_msg',
            'energy_page_msg',
            'notifications_page_msg',
            'automation_page_msg',
            'weather_page_msg'
        ];

        pageTypes.forEach(pageType => {
            this.messageHandlers.set(pageType, (data) => {
                console.log(`Received ${pageType}:`, data);
                this.handlePageMessage(pageType, data);
            });
        });
    }

    async connect() {
        // Wait for config to load if it's not loaded yet
        if (!this.configLoaded && this.configPromise) {
            try {
                await this.configPromise;
            } catch (error) {
                console.error('Failed to load config:', error);
                return Promise.reject('Config loading failed');
            }
        }
        
        if (!this.config) {
            console.error('Config not loaded');
            return Promise.reject('Config not loaded');
        }

        return new Promise((resolve, reject) => {
            try {
                // Build WebSocket URL with token
                const wsUrl = this.buildWebSocketUrl();
                console.log('Connecting to WebSocket:', wsUrl);
                
                this.ws = new WebSocket(wsUrl);
                
                // Set connection timeout (extended for iOS Safari)
                const watchdogTimeout = this.getConnectionWatchdogTimeout();
                const timeout = setTimeout(() => {
                    if (this.ws.readyState === WebSocket.CONNECTING) {
                        this.ws.close();
                        reject(new Error('Connection timeout'));
                    }
                }, watchdogTimeout);

                this.ws.onopen = () => {
                    clearTimeout(timeout);
                    console.log('WebSocket connected');
                    this.isConnected = true;
                    this.reconnectAttempts = 0;
                    this.lastMessageTime = Date.now();
                    this.startPingPongMonitoring();
                    resolve();
                    
                    // After successful connection, the server should send join_msg
                    // It will be handled by the message handler automatically
                };

                this.ws.onmessage = (event) => {
                    // Update last message time for ping-pong monitoring
                    this.lastMessageTime = Date.now();
                    
                    try {
                        const message = JSON.parse(event.data);
                        this.handleMessage(message);
                    } catch (error) {
                        console.error('Failed to parse WebSocket message:', error);
                        if (window.toastSystem) {
                            window.toastSystem.error('Ошибка обработки сообщения от сервера', 5000);
                        }
                    }
                };

                this.ws.onclose = (event) => {
                    clearTimeout(timeout);
                    this.stopPingPongMonitoring();
                    console.log('WebSocket closed:', event.code, event.reason);
                    this.isConnected = false;
                    this.handleDisconnection(event);
                };

                this.ws.onerror = (error) => {
                    clearTimeout(timeout);
                    console.error('WebSocket error:', error);
                    reject(error);
                };

            } catch (error) {
                reject(error);
            }
        });
    }

    buildWebSocketUrl() {
        let baseUrl = this.config.ws_endpoint;
        const token = this.config.user_token;
        
        // Remove trailing ?token= if present (from config.yaml format)
        baseUrl = baseUrl.replace(/[?&]token=.*$/, '');
        
        // Add token as query parameter
        const separator = baseUrl.includes('?') ? '&' : '?';
        return `${baseUrl}${separator}token=${encodeURIComponent(token)}`;
    }

    send(message) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            const messageStr = JSON.stringify(message);
            console.log('Sending message:', message);
            this.ws.send(messageStr);
            return true;
        } else {
            console.warn('WebSocket not connected, cannot send message');
            return false;
        }
    }

    requestPage(pageId) {
        const requestId = ++this.requestId;
        
        // Map pageId to server expected format
        const pageIdMapping = {
            'lights': 'lighting',
            'security': 'safety'
        };
        
        const serverPageId = pageIdMapping[pageId] || pageId;
        
        const message = {
            type: 'get_page_msg',
            message: {
                page_id: serverPageId
            },
            request_id: requestId
        };

        return new Promise((resolve, reject) => {
            this.pendingRequests.set(requestId, { resolve, reject, pageId: serverPageId });
            
            if (!this.send(message)) {
                this.pendingRequests.delete(requestId);
                reject(new Error('Failed to send request'));
            }

            // Set timeout for request (60 seconds)
            const timeoutId = setTimeout(() => {
                if (this.pendingRequests.has(requestId)) {
                    this.pendingRequests.delete(requestId);
                    console.error(`Request ${requestId} timed out after 60 seconds`);
                    reject(new Error('Request timeout'));
                }
            }, this.requestTimeout);
            
            // Store timeout ID to clear if request succeeds
            const request = this.pendingRequests.get(requestId);
            if (request) {
                request.timeoutId = timeoutId;
            }
        });
    }

    // Send message and wait for specific response type
    sendAndWait(message, expectedResponseType) {
        const requestId = ++this.requestId;
        
        // Add request_id to message
        message.request_id = requestId;
        
        return new Promise((resolve, reject) => {
            // Store response type to match against
            this.pendingRequests.set(requestId, { resolve, reject, expectedType: expectedResponseType });
            
            if (!this.send(message)) {
                this.pendingRequests.delete(requestId);
                reject(new Error('Failed to send request'));
            }

            // Set timeout for request (60 seconds)
            const timeoutId = setTimeout(() => {
                if (this.pendingRequests.has(requestId)) {
                    this.pendingRequests.delete(requestId);
                    console.error(`Request ${requestId} timed out after 60 seconds`);
                    reject(new Error('Request timeout'));
                }
            }, this.requestTimeout);
            
            // Store timeout ID
            const request = this.pendingRequests.get(requestId);
            if (request) {
                request.timeoutId = timeoutId;
            }
        });
    }

    handleMessage(message) {
        console.log('Received message:', message);

        // Handle responses to requests with specific expected type
        if (message.request_id && this.pendingRequests.has(message.request_id)) {
            const request = this.pendingRequests.get(message.request_id);
            
            // If we're waiting for a specific response type, check it
            if (request.expectedType && message.type !== request.expectedType) {
                // Not the response we're waiting for, keep waiting
                console.log(`Waiting for ${request.expectedType}, got ${message.type}`);
                return;
            }
            
            this.pendingRequests.delete(message.request_id);
            
            // Clear timeout if it exists
            if (request.timeoutId) {
                clearTimeout(request.timeoutId);
            }
            
            request.resolve(message);
            return;
        }

        // Handle responses without request_id but with expected type
        if (this.pendingRequests.size > 0) {
            // Find any pending request waiting for this message type
            for (const [requestId, request] of this.pendingRequests.entries()) {
                if (request.expectedType && message.type === request.expectedType) {
                    // Found a matching request, resolve it
                    this.pendingRequests.delete(requestId);
                    
                    // Clear timeout if it exists
                    if (request.timeoutId) {
                        clearTimeout(request.timeoutId);
                    }
                    
                    request.resolve(message);
                    return;
                }
            }
        }

        // Handle page messages that might be responses to requests
        if (message.type && message.type.endsWith('_page_msg')) {
            // Check if we have a pending request for this page type
            const pageId = message.type.replace('_page_msg', '');
            const pendingRequest = Array.from(this.pendingRequests.values()).find(req => 
                req.pageId === pageId
            );
            
            if (pendingRequest) {
                const requestId = Array.from(this.pendingRequests.keys()).find(id => 
                    this.pendingRequests.get(id) === pendingRequest
                );
                this.pendingRequests.delete(requestId);
                pendingRequest.resolve(message);
                return;
            }
        }

        // Handle different message types
        if (message.type && this.messageHandlers.has(message.type)) {
            const handler = this.messageHandlers.get(message.type);
            handler(message.message || message);
        } else {
            console.warn('Unknown message type:', message.type);
        }
    }

    handleJoinMessage(data) {
        // Update UI with user info and weather
        if (window.connectionManager) {
            window.connectionManager.handleJoinMessage(data);
        }
    }

    handlePageMessage(pageType, data) {
        // Extract page ID from message type
        const pageId = pageType.replace('_page_msg', '');
        
        // Map server pageId back to client pageId
        const clientPageIdMapping = {
            'lighting': 'lights',
            'safety': 'security'
        };
        
        const clientPageId = clientPageIdMapping[pageId] || pageId;
        
        // Update page cache
        if (window.pageCacheManager) {
            window.pageCacheManager.cachePage(clientPageId, data);
        }

        // Process data with handlers
        if (this.dataHandlers) {
            this.dataHandlers.processPageData(clientPageId, data);
        }
        
        // Also make it available globally for updatePageData
        window.wsDataHandlers = this.dataHandlers;

        // Update UI
        if (window.dashboard && window.dashboard.updatePageData) {
            window.dashboard.updatePageData(clientPageId, data);
        }
    }

    handleDisconnection(event) {
        console.log('WebSocket disconnected:', event.code, event.reason);
        
        // Stop ping-pong monitoring immediately
        this.stopPingPongMonitoring();
        
        // Mark as disconnected
        this.isConnected = false;
        
        // Notify connection manager
        if (window.connectionManager) {
            window.connectionManager.handleWebSocketDisconnection(event);
        }

        // Don't try to reconnect here - let ConnectionManager handle it
        // Just notify that we're disconnected
        console.log('WebSocket disconnected with code:', event.code, event.reason);
    }

    disconnect() {
        this.stopPingPongMonitoring();
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
        this.isConnected = false;
    }

    // Add custom message handler
    addMessageHandler(type, handler) {
        this.messageHandlers.set(type, handler);
    }

    // Remove message handler
    removeMessageHandler(type) {
        this.messageHandlers.delete(type);
    }

    // Start ping-pong monitoring
    startPingPongMonitoring() {
        // Clear existing interval if any
        if (this.pingPongInterval) {
            clearInterval(this.pingPongInterval);
        }
        
        // WebSocket automatically manages ping-pong at the protocol level
        // These messages don't trigger 'onmessage' events, so we should only
        // monitor if there's a complete lack of text messages for extended periods
        
        // Increased timeout to 5 minutes since ping-pong keeps connection alive
        // but doesn't generate onmessage events
        this.pingPongTimeout = 300000; // 5 minutes
        
        // Check every 30 seconds if we received any text message in the last 5 minutes
        this.pingPongInterval = setInterval(() => {
            if (this.isConnected && this.lastMessageTime) {
                const timeSinceLastMessage = Date.now() - this.lastMessageTime;
                
                if (timeSinceLastMessage > this.pingPongTimeout) {
                    console.error('No text messages received for 5 minutes, checking connection...');
                    
                    // Check if WebSocket is still alive (ping-pong keeps it open)
                    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                        // Connection is alive at protocol level, just reset last message time
                        console.log('Connection is alive at protocol level, resetting timeout');
                        this.lastMessageTime = Date.now();
                    } else {
                        // WebSocket is not open, trigger reconnection
                        console.error('WebSocket is not open, reconnecting...');
                        
                        // Show toast notification
                        if (window.toastSystem) {
                            window.toastSystem.warning('Соединение потеряно, переподключение...', 5000);
                        }
                        
                        // Stop monitoring and reconnect
                        this.stopPingPongMonitoring();
                        this.isConnected = false;
                        
                        if (this.ws) {
                            this.ws.close();
                        }
                        
                        // Trigger reconnection
                        this.handleDisconnection({ code: 1006, reason: 'WebSocket connection lost' });
                    }
                }
            }
        }, 30000); // Check every 30 seconds
    }
    
    // Stop ping-pong monitoring
    stopPingPongMonitoring() {
        if (this.pingPongInterval) {
            clearInterval(this.pingPongInterval);
            this.pingPongInterval = null;
        }
    }

    // Determine appropriate watchdog timeout (Safari iOS needs longer)
    getConnectionWatchdogTimeout() {
        const defaultTimeout = this.connectionTimeout || 10000;
        if (this.isIosSafari()) {
            return Math.max(defaultTimeout, 30000);
        }
        return defaultTimeout;
    }

    isIosSafari() {
        if (typeof navigator === 'undefined') return false;
        const ua = navigator.userAgent || navigator.vendor || window.opera || '';
        const platform = navigator.platform || '';
        const isIOSDevice = /iPad|iPhone|iPod/.test(ua) ||
            (platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
        const isSafariEngine = /Safari/.test(ua) && !/Chrome|CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
        return isIOSDevice && isSafariEngine;
    }

    // Get connection status
    getConnectionStatus() {
        return {
            isConnected: this.isConnected,
            readyState: this.ws ? this.ws.readyState : WebSocket.CLOSED,
            reconnectAttempts: this.reconnectAttempts,
            maxReconnectAttempts: this.maxReconnectAttempts,
            lastMessageTime: this.lastMessageTime
        };
    }
}

// Export for use in other modules
window.WebSocketClient = WebSocketClient;
