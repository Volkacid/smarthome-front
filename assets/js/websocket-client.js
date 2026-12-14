
// Соответствие идентификаторов страниц: клиент <-> сервер
const PAGE_ID_TO_SERVER = { lights: 'lighting', security: 'safety' };
const PAGE_ID_TO_CLIENT = { lighting: 'lights', safety: 'security' };

class WebSocketClient {
    constructor() {
        this.ws = null;
        this.config = null;
        this.configLoaded = false;
        this.configPromise = null;
        this.isConnected = false;
        // Переподключением управляет ConnectionManager, здесь счётчики не нужны
        this.connectionTimeout = 10000; // 10 seconds
        this.requestTimeout = 10000; // 10 seconds
        this.messageHandlers = new Map();
        this.pendingRequests = new Map();
        this.requestId = 0;
        
        this.lastMessageTime = null;
        this.pingPongInterval = null;
        this.pingPongTimeout = 300000; // 5 minutes (ping-pong keeps connection alive but doesn't trigger onmessage)
        
        this.configPromise = this.loadConfig().then(() => {
            if (this.config) {
                this.connectionTimeout = this.config.connectionTimeout || 10000;
                this.requestTimeout = this.config.requestTimeout || 10000;
            }
            this.configLoaded = true;
        });
        this.setupDefaultHandlers();
    }

    async loadConfig() {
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
        this.dataHandlers = new WebSocketDataHandlers();
        
        this.messageHandlers.set('join_msg', (data) => {
            console.log('Received join message:', data);
            this.handleJoinMessage(data);
        });

        this.messageHandlers.set('accent_color_msg', (data) => window.accentTheme.apply(data.color));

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
                const wsUrl = this.buildWebSocketUrl();
                console.log('Connecting to WebSocket:', wsUrl);

                const ws = new WebSocket(wsUrl);
                this.ws = ws;
                let opened = false;

                // Set connection timeout (extended for iOS Safari)
                const watchdogTimeout = this.getConnectionWatchdogTimeout();
                const timeout = setTimeout(() => {
                    if (ws.readyState === WebSocket.CONNECTING) {
                        ws.close();
                        reject(new Error('Таймаут подключения'));
                    }
                }, watchdogTimeout);

                ws.onopen = () => {
                    clearTimeout(timeout);
                    opened = true;
                    console.log('WebSocket connected');
                    this.isConnected = true;
                    this.lastMessageTime = Date.now();
                    this.startPingPongMonitoring();
                    resolve();
                };

                ws.onmessage = (event) => {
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

                ws.onclose = (event) => {
                    clearTimeout(timeout);
                    this.stopPingPongMonitoring();
                    console.log('WebSocket closed:', event.code, event.reason);
                    this.isConnected = false;
                    this.rejectPendingRequests(new Error('Соединение потеряно'));

                    // Неудачная попытка подключения уходит в reject — ConnectionManager
                    // не должен получить её второй раз как разрыв соединения
                    if (!opened) {
                        reject(new Error('Сервер недоступен'));
                        return;
                    }
                    this.handleDisconnection(event);
                };

                // За ошибкой всегда следует close, обработка там
                ws.onerror = (error) => {
                    console.error('WebSocket error:', error);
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

    // Общая обвязка запроса: отправка, регистрация ожидания, таймаут
    trackRequest(requestId, message, extra, timeoutMs = this.requestTimeout) {
        return new Promise((resolve, reject) => {
            const request = Object.assign({ resolve, reject }, extra);
            this.pendingRequests.set(requestId, request);

            if (!this.send(message)) {
                this.pendingRequests.delete(requestId);
                reject(new Error('Failed to send request'));
                return;
            }

            request.timeoutId = setTimeout(() => {
                if (this.pendingRequests.has(requestId)) {
                    this.pendingRequests.delete(requestId);
                    console.error(`Request ${requestId} timed out after ${timeoutMs} ms`);
                    reject(new Error('Request timeout'));
                }
            }, timeoutMs);
        });
    }

    // Снятие запроса с ожидания вместе с его таймаутом
    settleRequest(requestId, request, settle) {
        this.pendingRequests.delete(requestId);
        if (request.timeoutId) {
            clearTimeout(request.timeoutId);
        }
        settle();
    }

    // После разрыва ответов уже не будет — не держим запросы до таймаута
    rejectPendingRequests(error) {
        this.pendingRequests.forEach((request, requestId) => {
            this.settleRequest(requestId, request, () => request.reject(error));
        });
    }

    requestPage(pageId, timeoutMs) {
        const requestId = ++this.requestId;
        const serverPageId = PAGE_ID_TO_SERVER[pageId] || pageId;

        const message = {
            type: 'get_page_msg',
            message: {
                page_id: serverPageId
            },
            request_id: requestId
        };

        return this.trackRequest(requestId, message, { pageId: serverPageId }, timeoutMs);
    }

    sendAndWait(message, expectedResponseType) {
        const requestId = ++this.requestId;
        // Не мутируем объект вызывающей стороны
        const envelope = Object.assign({}, message, { request_id: requestId });

        return this.trackRequest(requestId, envelope, { expectedType: expectedResponseType });
    }

    handleMessage(message) {
        console.log('Received message:', message);

        if (message.request_id && this.pendingRequests.has(message.request_id)) {
            const request = this.pendingRequests.get(message.request_id);

            if (request.expectedType && message.type !== request.expectedType) {
                // Сервер вернул статус вместо ожидаемых данных — это ошибка запроса,
                // её нужно отдать вызывающей стороне, а не молча ждать таймаута
                if (message.type === 'response_status_msg') {
                    const errorText = message.message?.error || 'Сервер вернул ошибку';
                    this.settleRequest(message.request_id, request,
                        () => request.reject(new Error(errorText)));
                    return;
                }

                // Что-то другое — продолжаем ждать нужный тип
                console.log(`Waiting for ${request.expectedType}, got ${message.type}`);
                return;
            }

            this.settleRequest(message.request_id, request, () => request.resolve(message));
            return;
        }

        // Ответ без request_id: сопоставляем по ожидаемому типу.
        // Только для сообщений без идентификатора — иначе можно закрыть чужой запрос.
        if (!message.request_id && this.pendingRequests.size > 0) {
            for (const [requestId, request] of this.pendingRequests.entries()) {
                if (request.expectedType && message.type === request.expectedType) {
                    this.settleRequest(requestId, request, () => request.resolve(message));
                    return;
                }
            }

            if (message.type && message.type.endsWith('_page_msg')) {
                const pageId = message.type.replace('_page_msg', '');
                for (const [requestId, request] of this.pendingRequests.entries()) {
                    if (request.pageId === pageId) {
                        this.settleRequest(requestId, request, () => request.resolve(message));
                        return;
                    }
                }
            }
        }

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

    // Обработка страничных сообщений, пришедших без запроса (server push).
    // Ответы на requestPage() резолвятся промисом и сюда не попадают.
    handlePageMessage(pageType, data) {
        const serverPageId = pageType.replace('_page_msg', '');
        const clientPageId = PAGE_ID_TO_CLIENT[serverPageId] || serverPageId;

        if (window.dashboard && window.dashboard.updatePageData) {
            window.dashboard.updatePageData(clientPageId, data);
        } else if (this.dataHandlers) {
            this.dataHandlers.processPageData(clientPageId, data);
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
            // Отвязываемся до close(): иначе onclose этого сокета придёт в ConnectionManager
            // как разрыв уже нового соединения и запустит ещё одно переподключение
            const ws = this.ws;
            ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
            ws.close();
            this.ws = null;
        }
        this.isConnected = false;
        this.rejectPendingRequests(new Error('Соединение закрыто'));
    }

    addMessageHandler(type, handler) {
        this.messageHandlers.set(type, handler);
    }

    removeMessageHandler(type) {
        this.messageHandlers.delete(type);
    }

    startPingPongMonitoring() {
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

    getConnectionStatus() {
        return {
            isConnected: this.isConnected,
            readyState: this.ws ? this.ws.readyState : WebSocket.CLOSED,
            pendingRequests: this.pendingRequests.size,
            lastMessageTime: this.lastMessageTime
        };
    }
}

window.WebSocketClient = WebSocketClient;
