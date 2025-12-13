// Connection Manager for WebSocket communication
class ConnectionManager {
    constructor() {
        this.wsClient = null;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectInterval = 15000; // 15 seconds
        this.connectionTimeout = 10000;
        this.isConnected = false;
        this.isDataLoaded = false;
        this.isManualRetry = false; // Flag for manual retry button
        this.isReconnecting = false; // Flag to prevent multiple simultaneous reconnection attempts
        this.loadingScreen = document.getElementById('loading-screen');
        this.appContainer = document.getElementById('app-container');
        this.connectionStatus = document.getElementById('connection-status');
        this.connectionText = document.getElementById('connection-text');
        this.pageLoading = document.getElementById('page-loading');
        
        this.loadingStates = {
            CONNECTING: 'connecting',
            WAITING: 'waiting', 
            LOADING: 'loading',
            ERROR: 'error',
            SUCCESS: 'success'
        };
        
        this.init();
        this.applyTheme();
    }

    applyTheme() {
        // Get theme from localStorage or default to light
        const savedTheme = localStorage.getItem('theme') || 'light';
        document.documentElement.setAttribute('data-theme', savedTheme);
        console.log('Applied theme to loading screen:', savedTheme);
    }

    init() {
        this.setupEventListeners();
        this.startConnection();
    }

    setupEventListeners() {
        // Retry connection button
        const retryBtn = document.getElementById('retry-connection');
        if (retryBtn) {
            retryBtn.addEventListener('click', () => {
                this.startConnection();
            });
        }
    }

    async startConnection() {
        // Prevent multiple simultaneous reconnection attempts
        if (this.isReconnecting) {
            console.log('Reconnection already in progress, skipping duplicate attempt');
            return;
        }
        
        // Reset attempts counter if this is a manual retry
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            this.reconnectAttempts = 0;
            this.isManualRetry = true;
        }
        
        // Set reconnecting flag
        this.isReconnecting = true;
        
        // Close and cleanup old connection if it exists
        if (this.wsClient) {
            console.log('Closing old WebSocket connection before creating new one');
            this.wsClient.disconnect();
            this.wsClient = null;
        }
        
        this.updateLoadingState(this.loadingStates.CONNECTING, 'Подключение к серверу', 'Установка соединения...', 0);
        this.showConnectionStatus('connecting', 'Подключение...');
        
        try {
            // Initialize WebSocket client (only one instance should exist)
            this.wsClient = new WebSocketClient();
            
            // Connect to WebSocket
            await this.wsClient.connect();
            this.onConnectionSuccess();
            
        } catch (error) {
            console.error('WebSocket connection failed:', error);
            this.onConnectionError(`Ошибка подключения: ${error.message}`);
        }
    }

    onConnectionSuccess() {
        this.isConnected = true;
        this.isReconnecting = false; // Reset reconnecting flag on success
        this.reconnectAttempts = 0; // Reset attempts counter on success
        this.isManualRetry = false; // Reset manual retry flag
        this.updateLoadingState(this.loadingStates.WAITING, 'Ожидание данных', 'Получение данных с сервера...', 30);
        this.showConnectionStatus('connected', 'Подключено');
        
        // Wait for join_msg before requesting any page data
        // requestInitialData() will be called after join_msg is received
    }

    async requestInitialData() {
        try {
            // Get saved view from localStorage
            const savedView = localStorage.getItem('currentView') || 'dashboard';
            
            this.updateLoadingState(this.loadingStates.LOADING, 'Загрузка данных', `Получение данных ${savedView}...`, 60);
            
            // Request only the saved page (not dashboard and notifications)
            const pageData = await this.wsClient.requestPage(savedView);
            console.log(`${savedView} data received:`, pageData);
            
            this.updateProgress(100, 'Завершение инициализации...');
            
            setTimeout(() => {
                this.onDataLoaded();
            }, 500);
            
        } catch (error) {
            console.error('Failed to load initial data:', error);
            this.onConnectionError('Ошибка загрузки данных');
        }
    }

    async onDataLoaded() {
        this.isDataLoaded = true;
        this.updateLoadingState(this.loadingStates.LOADING, 'Загрузка панели', 'Инициализация интерфейса...', 90);
        
        // Initialize dashboard and notifications system
        window.dashboard = new SmartHomeDashboard();
        window.notificationsSystem = new NotificationsSystem();
        
        // Get saved view and show it
        const savedView = localStorage.getItem('currentView') || 'dashboard';
        console.log(`Loading initial page: ${savedView}`);
        
        // Hide all views first
        document.querySelectorAll('.view-container').forEach(container => {
            container.style.display = 'none';
        });
        document.querySelectorAll('.page').forEach(page => {
            page.style.display = 'none';
        });
        
        // Show the saved page
        window.dashboard.showPage(savedView);
        
        // Wait for DOM to render
        await new Promise(resolve => setTimeout(resolve, 200));
        
        // Load and update page data
        const pageData = await this.wsClient.requestPage(savedView);
        console.log(`Loaded ${savedView} page data:`, pageData);
        
        // Update UI with the data
        if (window.dashboard) {
            window.dashboard.updatePageData(savedView, pageData.message);
            window.dashboard.isInitializing = false;
            window.dashboard.currentView = savedView;
        }
        
        this.updateLoadingState(this.loadingStates.SUCCESS, 'Готово!', 'Панель управления загружена', 100);
        
        setTimeout(() => {
            this.hideLoadingScreen();
        }, 1000);
    }

    onConnectionError(errorMessage) {
        this.isConnected = false;
        this.reconnectAttempts++;
        
        this.updateLoadingState(this.loadingStates.ERROR, 'Ошибка подключения', errorMessage, 0);
        this.showConnectionStatus('error', 'Ошибка подключения');
        
        // Show retry button only after all automatic attempts are exhausted
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            this.showRetryButton();
            this.isReconnecting = false; // Reset flag when all attempts are exhausted
        } else {
            this.hideRetryButton();
        }
        
        // Auto-retry if under max attempts
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            console.log(`Попытка переподключения ${this.reconnectAttempts}/${this.maxReconnectAttempts} через ${this.reconnectInterval/1000} секунд`);
            
            // Show reconnection message with animated dots
            this.showReconnectionMessage();
            
            // Reset reconnecting flag before next attempt
            this.isReconnecting = false;
            
            setTimeout(() => {
                this.startConnection();
            }, this.reconnectInterval);
        }
    }

    handleJoinMessage(data) {
        console.log('Handling join message:', data);
        
        // Update user info in header
        if (data.current_user) {
            this.updateUserInfo(data.current_user);
        }
        
        // Update weather info
        if (data.weather) {
            this.updateWeatherInfo(data.weather);
        }
        
        // Update notification badge
        if (data.unread_notifications !== undefined) {
            this.updateNotificationBadge(data.unread_notifications);
        }
        
        // Now request initial page data after join_msg
        this.requestInitialData();
    }

    updateUserInfo(user) {
        const userElements = document.querySelectorAll('.user-name, .user-avatar');
        userElements.forEach(element => {
            if (element.classList.contains('user-name')) {
                element.textContent = user.name;
            }
            if (element.classList.contains('user-avatar')) {
                element.style.backgroundImage = `url(${user.avatar})`;
            }
        });
    }

    updateWeatherInfo(weather) {
        const weatherElements = document.querySelectorAll('.weather-temp, .weather-icon');
        weatherElements.forEach(element => {
            if (element.classList.contains('weather-temp')) {
                element.textContent = `${weather.temp_current}°${weather.temp_unit}`;
            }
            if (element.classList.contains('weather-icon')) {
                element.className = `weather-icon ${weather.icon}`;
            }
        });
    }

    updateNotificationBadge(count) {
        const badge = document.getElementById('notification-badge');
        if (badge) {
            if (count > 0) {
                badge.textContent = count;
                badge.style.display = 'inline-block';
            } else {
                badge.style.display = 'none';
            }
        }
    }

    handleWebSocketDisconnection(event) {
        console.log('WebSocket disconnected:', event);
        this.isConnected = false;
        
        // Уничтожаем все графики при разрыве соединения
        if (window.dashboard && typeof window.dashboard.destroyAllCharts === 'function') {
            window.dashboard.destroyAllCharts();
        }
        
        if (event.code !== 1000) { // Not a normal closure
            this.onConnectionError('Соединение потеряно');
        }
    }

    showReconnectionMessage() {
        const messageEl = document.getElementById('loading-message');
        if (messageEl) {
            messageEl.innerHTML = 'Попытка присоединения<span class="loading-dots">...</span>';
        }
    }

    updateLoadingState(state, title, message, progress) {
        const loadingScreen = this.loadingScreen;
        const titleEl = document.getElementById('loading-title');
        const messageEl = document.getElementById('loading-message');
        const progressFill = document.getElementById('progress-fill');
        const progressText = document.getElementById('progress-text');
        
        // Update classes
        loadingScreen.className = `loading-screen ${state}`;
        
        // Update content
        if (titleEl) titleEl.textContent = title;
        if (messageEl) messageEl.textContent = message;
        
        // Update progress
        this.updateProgress(progress, message);
    }

    updateProgress(progress, message) {
        const progressFill = document.getElementById('progress-fill');
        const progressText = document.getElementById('progress-text');
        
        if (progressFill) {
            progressFill.style.width = `${progress}%`;
        }
        if (progressText) {
            progressText.textContent = `${progress}%`;
        }
        if (message) {
            const messageEl = document.getElementById('loading-message');
            if (messageEl) messageEl.textContent = message;
        }
    }

    showRetryButton() {
        const loadingActions = document.getElementById('loading-actions');
        if (loadingActions) {
            loadingActions.style.display = 'block';
        }
    }

    hideRetryButton() {
        const loadingActions = document.getElementById('loading-actions');
        if (loadingActions) {
            loadingActions.style.display = 'none';
        }
    }

    showConnectionStatus(status, text) {
        if (this.connectionStatus) {
            this.connectionStatus.className = `connection-status ${status}`;
            this.connectionStatus.style.display = 'inline-flex';
        }
        if (this.connectionText) {
            this.connectionText.textContent = text;
        }
    }

    hideConnectionStatus() {
        if (this.connectionStatus) {
            this.connectionStatus.style.display = 'none';
        }
    }

    showPageLoading(message = 'Загрузка данных...') {
        if (this.pageLoading) {
            const loadingText = this.pageLoading.querySelector('.page-loading-text');
            if (loadingText) {
                loadingText.textContent = message;
            }
            this.pageLoading.style.display = 'flex';
            this.pageLoading.classList.remove('hidden');
        }
    }

    hidePageLoading() {
        if (this.pageLoading) {
            this.pageLoading.classList.add('hidden');
            setTimeout(() => {
                if (this.pageLoading) {
                    this.pageLoading.style.display = 'none';
                }
            }, 300);
        }
    }

    hideLoadingScreen() {
        if (this.loadingScreen) {
            this.loadingScreen.classList.add('hidden');
        }
        
        // Show app container with proper styling
        if (this.appContainer) {
            this.appContainer.style.opacity = '1';
            this.appContainer.style.visibility = 'visible';
            
            // Force reflow to ensure styles are applied
            this.appContainer.offsetHeight;
            
            // Debug: Check if container is properly visible
            console.log('App container visibility:', {
                opacity: this.appContainer.style.opacity,
                visibility: this.appContainer.style.visibility,
                display: getComputedStyle(this.appContainer).display,
                width: getComputedStyle(this.appContainer).width,
                height: getComputedStyle(this.appContainer).height
            });
        }
        
        this.hideRetryButton();
        
        // Initialize dashboard after loading
        setTimeout(() => {
            this.initializeDashboard();
        }, 500);
    }

    initializeDashboard() {
        // This will be called after loading screen is hidden
        console.log('Dashboard initialization complete');
        
        // Dashboard and page are already initialized in onDataLoaded()
        // No need to do anything here
    }


    // WebSocket methods (for future implementation)
    connectWebSocket() {
        // Future WebSocket implementation
        const wsUrl = 'ws://localhost:8080/ws';
        
        try {
            this.ws = new WebSocket(wsUrl);
            
            this.ws.onopen = () => {
                console.log('WebSocket connected');
                this.onConnectionSuccess();
            };
            
            this.ws.onmessage = (event) => {
                const data = JSON.parse(event.data);
                this.handleWebSocketMessage(data);
            };
            
            this.ws.onclose = () => {
                console.log('WebSocket disconnected');
                this.onConnectionError('Соединение потеряно');
            };
            
            this.ws.onerror = (error) => {
                console.error('WebSocket error:', error);
                this.onConnectionError('Ошибка соединения');
            };
            
        } catch (error) {
            console.error('Failed to create WebSocket:', error);
            this.onConnectionError('Не удалось подключиться');
        }
    }

    handleWebSocketMessage(data) {
        // Handle incoming WebSocket messages
        console.log('Received data:', data);
        
        // Update dashboard with real data
        if (data.type === 'devices') {
            // Update devices
        } else if (data.type === 'sensors') {
            // Update sensors
        } else if (data.type === 'energy') {
            // Update energy data
        }
    }

    disconnect() {
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
        this.isConnected = false;
        this.isDataLoaded = false;
    }
}

// Smart Home Dashboard JavaScript - Updated
class SmartHomeDashboard {
    constructor() {
        this.currentView = 'dashboard';
        this.currentTheme = this.getSystemTheme();
        this.sidebarCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
        this.currentCityIndex = 0;
        this.isInitializing = true; // Flag to prevent duplicate loading during initialization
        this.currentSensorId = null;
        this.currentSensorType = null;
        this.currentSensorName = '';
        this.currentSensorLocation = '';
        this.cities = [
            {
                name: 'Москва',
                temperature: 22,
                feelsLike: 24,
                humidity: 65,
                windSpeed: 12,
                pressure: 1013,
                visibility: 10,
                icon: 'cloud-sun',
                weatherClass: 'animated-cloud'
            },
            {
                name: 'Санкт-Петербург',
                temperature: 18,
                feelsLike: 16,
                humidity: 80,
                windSpeed: 15,
                pressure: 1008,
                visibility: 8,
                icon: 'cloud-rain',
                weatherClass: 'animated-rain'
            },
            {
                name: 'Екатеринбург',
                temperature: 15,
                feelsLike: 13,
                humidity: 70,
                windSpeed: 8,
                pressure: 1015,
                visibility: 12,
                icon: 'snowflake',
                weatherClass: 'animated-snow'
            }
        ];
        // Debounce timers for brightness sliders (key: roomId or deviceId, value: timeoutId)
        this.brightnessDebounceTimers = new Map();
        // Debounce timers for effect speed sliders (key: roomId, value: timeoutId)
        this.effectSpeedDebounceTimers = new Map();
        this.paletteStorageKey = 'lightingRoomPaletteColors';
        this.roomPaletteColors = this.loadRoomPaletteColors();
        
        this.devices = {
            lights: {
                'living-room-light': { on: true, brightness: 75, color: '#ffffff', effect: 'none' },
                'bedroom-light': { on: false, brightness: 50, color: '#ffffff', effect: 'none' },
                'kitchen-light': { on: true, brightness: 90, color: '#ffffff', effect: 'none' }
            },
            climate: {
                'thermostat': { temperature: 22, targetTemperature: 22, mode: 'auto', on: true, previousMode: 'auto' },
                'humidifier': { humidity: 45, on: true },
                'co2-sensor': { co2: 420, on: true, threshold: 900 }
            },
            security: {
                'system': { mode: 'armed', on: true },
                'camera': { on: true },
                'motion-sensors': { 
                    'living-room': false, 
                    'kitchen': false, 
                    'entrance': false 
                }
            },
            automations: {
                'morning-mode': { on: true },
                'sleep-mode': { on: true },
                'energy-save': { on: false }
            },
            smartDevices: {
                // Living Room Devices
                'tv-living-room': { on: true, power: 85, room: 'living-room' },
                'music-system': { on: false, power: 0, room: 'living-room' },
                'ac-living-room': { on: true, power: 1200, room: 'living-room' },
                'smart-plug-bedroom': { on: true, power: 25, room: 'living-room' },
                'charging-station': { on: false, power: 0, room: 'living-room' },
                'smart-projector': { on: false, power: 0, room: 'living-room' },
                'game-console': { on: true, power: 180, room: 'living-room' },
                'smart-dimmer': { on: true, power: 15, room: 'living-room' },
                'smart-speaker': { on: true, power: 25, room: 'living-room' },
                'robot-vacuum': { on: false, power: 0, room: 'living-room' },
                'smart-vacuum': { on: false, power: 0, room: 'living-room' },
                'smart-outlet-1': { on: false, power: 0, room: 'living-room' },
                'smart-outlet-2': { on: false, power: 0, room: 'living-room' },
                'smart-outlet-3': { on: false, power: 0, room: 'living-room' },
                'smart-outlet-4': { on: false, power: 0, room: 'living-room' },
                'smart-outlet-5': { on: false, power: 0, room: 'living-room' },
                'smart-outlet-6': { on: false, power: 0, room: 'living-room' },
                'smart-outlet-7': { on: false, power: 0, room: 'living-room' },
                'smart-outlet-8': { on: false, power: 0, room: 'living-room' },
                'smart-outlet-9': { on: false, power: 0, room: 'living-room' },
                
                // Kitchen Devices
                'refrigerator': { on: true, power: 150, room: 'kitchen' },
                'dishwasher': { on: false, power: 0, room: 'kitchen' },
                'coffee-machine': { on: true, power: 800, room: 'kitchen' },
                'microwave': { on: false, power: 0, room: 'kitchen' },
                'oven': { on: false, power: 0, room: 'kitchen' },
                'stove': { on: true, power: 2000, room: 'kitchen' },
                'hood': { on: true, power: 80, room: 'kitchen' },
                'smart-plug-bathroom': { on: false, power: 0, room: 'kitchen' },
                'smart-fridge': { on: true, power: 180, room: 'kitchen' },
                'smart-stove': { on: true, power: 2200, room: 'kitchen' },
                'smart-kettle': { on: false, power: 0, room: 'kitchen' },
                
                // Bedroom Devices
                'smart-outlet-bedroom': { on: true, power: 25, room: 'bedroom' },
                'charging-station': { on: true, power: 15, room: 'bedroom' },
                'bedside-lamp': { on: false, power: 0, room: 'bedroom' },
                'bedroom-fan': { on: false, power: 0, room: 'bedroom' },
                'bedroom-humidifier': { on: true, power: 40, room: 'bedroom' },
                'smart-alarm': { on: true, power: 5, room: 'bedroom' },
                'wireless-charger': { on: false, power: 0, room: 'bedroom' },
                'smart-blinds': { on: false, power: 0, room: 'bedroom' },
                'air-freshener': { on: true, power: 10, room: 'bedroom' },
                'smart-thermometer': { on: true, power: 5, room: 'bedroom' },
                'smart-alarm-2': { on: false, power: 0, room: 'bedroom' },
                'smart-lamp': { on: true, power: 12, room: 'bedroom' },
                
                // Bathroom Devices
                'towel-warmer': { on: true, power: 300, room: 'bathroom' },
                'smart-outlet-bathroom': { on: false, power: 0, room: 'bathroom' },
                'hair-dryer': { on: false, power: 0, room: 'bathroom' },
                'bathroom-light': { on: true, power: 20, room: 'bathroom' },
                'bathroom-ventilation': { on: true, power: 50, room: 'bathroom' },
                'smart-mirror': { on: false, power: 0, room: 'bathroom' },
                'floor-heating': { on: true, power: 800, room: 'bathroom' },
                'water-heater': { on: true, power: 1500, room: 'bathroom' },
                'smart-faucet': { on: false, power: 0, room: 'bathroom' },
                'smart-shower': { on: true, power: 100, room: 'bathroom' },
                'smart-bathtub': { on: false, power: 0, room: 'bathroom' },
                'smart-toilet': { on: true, power: 50, room: 'bathroom' }
            }
        };

        this.sensors = {
            temperature: [],
            humidity: [],
            co2: []
        };

        // Network devices data
        this.networkDevices = [
            { id: 'device-001', name: 'Телевизор Samsung', ip: '192.168.1.101', status: 'online', lastSeen: null },
            { id: 'device-002', name: 'Умная лампа гостиная', ip: '192.168.1.102', status: 'online', lastSeen: null },
            { id: 'device-003', name: 'Кондиционер LG', ip: '192.168.1.103', status: 'online', lastSeen: null },
            { id: 'device-004', name: 'Холодильник Bosch', ip: '192.168.1.104', status: 'online', lastSeen: null },
            { id: 'device-005', name: 'Умная розетка кухня', ip: '192.168.1.105', status: 'online', lastSeen: null },
            { id: 'device-006', name: 'Датчик движения вход', ip: '192.168.1.106', status: 'online', lastSeen: null },
            { id: 'device-007', name: 'Камера безопасности', ip: '192.168.1.107', status: 'online', lastSeen: null },
            { id: 'device-008', name: 'Термостат Nest', ip: '192.168.1.108', status: 'online', lastSeen: null },
            { id: 'device-009', name: 'Умная колонка Alexa', ip: '192.168.1.109', status: 'offline', lastSeen: '2025-01-05 14:30:15' },
            { id: 'device-010', name: 'Робот-пылесос Xiaomi', ip: '192.168.1.110', status: 'offline', lastSeen: '2025-01-05 12:15:42' },
            { id: 'device-011', name: '', ip: '192.168.1.111', status: 'online', lastSeen: null },
            { id: 'device-012', name: null, ip: '192.168.1.112', status: 'offline', lastSeen: '2025-01-05 08:30:20' }
        ];
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.applyTheme();
        this.applySidebarState();
        // restoreCurrentView() is now handled in ConnectionManager.loadInitialPageData()
        this.updateTime();
        this.initializeDeviceGrid();
        this.startRealTimeUpdates();
        this.initEnergyCharts();
        
        // Debug: Log available methods
        console.log('SmartHomeDashboard methods:', Object.getOwnPropertyNames(Object.getPrototypeOf(this)));
        console.log('initEnergyCharts exists:', typeof this.initEnergyCharts);
    }

    // Универсальные методы для работы с графиками
    createUniversalChart(canvasId, chartData, options = {}) {
        let canvas = document.getElementById(canvasId);
        if (!canvas) {
            let container = document.querySelector(`#${canvasId}-container`);
            if (!container) {
                container = document.querySelector(`#charts-modal .chart-container`) || document.querySelector('.chart-container');
            }
            if (container) {
                container.innerHTML = `<canvas id="${canvasId}"></canvas>`;
                canvas = container.querySelector('canvas');
            }
        }
        if (!canvas) return null;

        const container = canvas.parentElement;
        if (container) {
            const overlay = container.querySelector('.chart-loading-overlay');
            if (overlay) {
                overlay.remove();
            }
        }

        const ctx = canvas.getContext('2d');
        
        // Уничтожаем предыдущий график, если он существует
        const existingChart = this.getChartInstance(canvasId);
        if (existingChart) {
            existingChart.destroy();
        }

        const defaultOptions = {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: options.showLegend !== false,
                    position: 'top',
                    labels: {
                        color: 'var(--text-primary)',
                        font: {
                            size: 12
                        }
                    }
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    backgroundColor: 'var(--bg-card)',
                    titleColor: 'var(--text-primary)',
                    bodyColor: 'var(--text-primary)',
                    borderColor: 'var(--border-color)',
                    borderWidth: 1,
                    cornerRadius: 8,
                    displayColors: true
                },
                zoom: {
                    pan: {
                        enabled: true,
                        mode: 'x'
                    },
                    zoom: {
                        wheel: {
                            enabled: true
                        },
                        pinch: {
                            enabled: true
                        },
                        mode: 'x'
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: options.beginAtZero !== false,
                    grid: {
                        color: 'rgba(0, 0, 0, 0.1)'
                    },
                    title: {
                        display: !!options.yAxisTitle,
                        text: options.yAxisTitle
                    }
                },
                x: {
                    grid: {
                        color: 'rgba(0, 0, 0, 0.1)'
                    },
                    title: {
                        display: !!options.xAxisTitle,
                        text: options.xAxisTitle
                    }
                }
            }
        };

        const finalOptions = { ...defaultOptions, ...options.chartOptions };
        const additionalPlugins = [];

        const missingInfo = options.missingSegments;
        if (missingInfo?.segments?.length) {
            additionalPlugins.push({
                id: `missingDataShade_${canvasId}`,
                afterDatasetsDraw: (chartInstance) => {
                    const { ctx: chartCtx, chartArea } = chartInstance;
                    const xScale = chartInstance.scales.x;
                    if (!chartArea || !xScale) return;

                    const { top, bottom } = chartArea;
                    const { segments, labels, datasetData } = missingInfo;

                    const getLabelValue = (index) => {
                        if (labels && index >= 0 && index < labels.length) {
                            return labels[index];
                        }
                        const point = datasetData?.[index];
                        if (point && typeof point === 'object' && 'x' in point) {
                            return point.x;
                        }
                        return index;
                    };

                    const getPixelForIndex = (index) => xScale.getPixelForValue(getLabelValue(index));

                    chartCtx.save();
                    chartCtx.fillStyle = 'rgba(0, 0, 0, 0.15)';

                    segments.forEach(segment => {
                        const startIndex = segment.startIndex;
                        const endIndex = segment.endIndex;

                        if (startIndex < 0 || endIndex < 0) {
                            return;
                        }

                        let startX = getPixelForIndex(startIndex);
                        let endX;

                        if (endIndex < (labels?.length ?? datasetData.length) - 1) {
                            endX = getPixelForIndex(endIndex + 1);
                        } else {
                            endX = getPixelForIndex(endIndex);
                            const prevX = endIndex > 0 ? getPixelForIndex(endIndex - 1) : endX - 10;
                            endX = endX + Math.max(6, endX - prevX);
                        }

                        if (!Number.isFinite(startX) || !Number.isFinite(endX)) {
                            return;
                        }

                        if (endX < startX) {
                            const tmp = endX;
                            endX = startX;
                            startX = tmp;
                        }

                        const width = Math.max(6, endX - startX);
                        chartCtx.fillRect(startX, top, width, bottom - top);
                    });

                    chartCtx.restore();
                }
            });
        }
        
        const chartConfig = {
            type: chartData.type || 'line',
            data: chartData,
            options: finalOptions
        };

        if (additionalPlugins.length) {
            chartConfig.plugins = additionalPlugins;
        }
        
        const chart = new Chart(ctx, chartConfig);

        // Сохраняем ссылку на график
        this.setChartInstance(canvasId, chart);
        
        return chart;
    }

    getChartInstance(canvasId) {
        const chartKey = `${canvasId}_chart`;
        return this[chartKey] || null;
    }

    setChartInstance(canvasId, chart) {
        const chartKey = `${canvasId}_chart`;
        this[chartKey] = chart;
    }

    destroyChart(canvasId) {
        const chart = this.getChartInstance(canvasId);
        if (chart) {
            chart.destroy();
            this.setChartInstance(canvasId, null);
        }
    }

    destroyAllCharts() {
        // Список всех возможных ID графиков
        const chartIds = [
            'energy-page-chart',
            'energy-chart',
            'dashboard-chart',
            'lighting-chart',
            'climate-chart',
            'devices-chart',
            'safety-chart',
            'notifications-chart',
            'automation-chart',
            'weather-chart'
        ];
        
        chartIds.forEach(canvasId => {
            this.destroyChart(canvasId);
        });
    }

    updateChart(canvasId, newData) {
        const chart = this.getChartInstance(canvasId);
        if (chart) {
            chart.data = newData;
            chart.update();
        }
    }

    closeEnergyModal() {
        const modal = document.getElementById('energy-charts-modal');
        modal.style.display = 'none';
        document.body.style.overflow = 'auto';
        
        // Уничтожаем график при закрытии модального окна
        this.destroyChart('energy-chart');
    }

    setupEventListeners() {
        // Sidebar navigation
        document.querySelectorAll('.menu-item').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                const view = item.dataset.view;
                this.switchView(view);
            });
        });

        // Sidebar toggle for mobile
        const sidebarToggle = document.querySelector('.sidebar-toggle');
        if (sidebarToggle) {
            sidebarToggle.addEventListener('click', () => {
                document.querySelector('.sidebar').classList.toggle('open');
            });
        }

        // Close sidebar when clicking outside on mobile
        document.addEventListener('click', (e) => {
            const sidebar = document.querySelector('.sidebar');
            const sidebarToggleBtn = document.querySelector('.sidebar-toggle');
            
            if (window.innerWidth <= 768 && sidebarToggleBtn) {
                if (sidebar.classList.contains('open') && 
                    !sidebar.contains(e.target) && 
                    !sidebarToggleBtn.contains(e.target)) {
                    sidebar.classList.remove('open');
                }
            }
        });

        // Quick action buttons
        document.querySelectorAll('.quick-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = btn.dataset.action;
                this.handleQuickAction(action);
            });
        });



        // Color picker - use event delegation
        document.addEventListener('click', async (e) => {
            if (e.target.closest('.color-option')) {
                const option = e.target.closest('.color-option');
                const color = option.dataset.color;
                const roomId = this.getRoomIdFromElement(option);
                
                if (roomId) {
                    const lightCard = option.closest('.light-card');
                    
                    console.log('Color option clicked:', color, 'Room:', roomId);
                    
                    // Send to server
                    const success = await this.sendColorRoomMessage(roomId, color);
                    if (success) {
                        this.updateColorSelection(option);
                        
                        // Update color input to sync with selected color option
                        const colorInput = lightCard?.querySelector('.color-input');
                        if (colorInput) {
                            colorInput.value = color;
                        }

                        if (option.classList.contains('current')) {
                            this.updateCurrentColorIndicator(lightCard, color);
                        }
                    }
                } else {
                    // Fallback to old device-based logic
                    const device = this.getDeviceFromColorOption(option);
                this.updateLightColor(device, color);
                    this.updateColorSelection(option);
                }
            }
        });

        // Color input - use event delegation
        document.addEventListener('change', async (e) => {
            if (e.target.classList.contains('color-input')) {
                const input = e.target;
                const color = input.value;
                const roomId = this.getRoomIdFromElement(input);
                
                if (roomId) {
                    const lightCard = input.closest('.light-card');
                    
                    console.log('Color input changed:', color, 'Room:', roomId);
                    
                    // Send to server
                    const success = await this.sendColorRoomMessage(roomId, color);
                    if (success) {
                        this.updateColorInputSelection(input);
                        
                        // Update active color option to sync with color input
                        const colorOptions = lightCard?.querySelectorAll('.color-option');
                        if (colorOptions) {
                            colorOptions.forEach(option => {
                                option.classList.remove('active');
                                if (option.dataset.color === color) {
                                    option.classList.add('active');
                                }
                            });
                        }

                        this.setStoredPaletteColor(roomId, color);
                        this.updateCurrentColorIndicator(lightCard, color);
                    }
                } else {
                    // Fallback to old device-based logic
                    const device = this.getDeviceFromColorInput(input);
                this.updateLightColor(device, color);
                    this.updateColorInputSelection(input);
                }
            }
        });

        // Effect buttons - use event delegation
        document.addEventListener('click', async (e) => {
            if (e.target.closest('.effect-btn')) {
                const btn = e.target.closest('.effect-btn');
                const effect = btn.dataset.effect;
                const roomId = this.getRoomIdFromElement(btn);
                
                if (roomId) {
                    console.log('Effect button clicked:', effect, 'Room:', roomId);
                    
                    // Get current speed from slider
                    const lightCard = btn.closest('.light-card');
                    const speedSlider = lightCard?.querySelector('.effect-speed-slider');
                    const speed = speedSlider ? parseInt(speedSlider.value) : 50;
                    
                    // Send to server
                    const success = await this.sendEffectRoomMessage(roomId, effect, speed);
                    if (success) {
                        this.updateEffectSelection(btn);
                        
                        // Update speed control visibility - show immediately when effect is selected
                        const speedControl = lightCard?.querySelector('.effect-speed-control');
                        if (speedControl) {
                            speedControl.style.display = effect !== 'none' ? 'block' : 'none';
                        }
                        
                        // Reset effect select when button effect is selected
                        const effectSelect = lightCard?.querySelector('.effect-select');
                        if (effectSelect && ['none', 'fade', 'rainbow'].includes(effect)) {
                            effectSelect.value = effectSelect.options[0]?.value || '';
                        }
                    }
                } else {
                    // Fallback to old device-based logic
                    const device = this.getDeviceFromEffectButton(btn);
                this.updateLightEffect(device, effect);
                    this.updateEffectSelection(btn);
                }
            }
        });
        
        // Effect select (additional effects) - use event delegation
        document.addEventListener('change', async (e) => {
            if (e.target.classList.contains('effect-select')) {
                const select = e.target;
                const effect = select.value;
                const roomId = select.dataset.roomId || this.getRoomIdFromElement(select);
                
                if (roomId && effect) {
                    console.log('Effect select changed:', effect, 'Room:', roomId);
                    
                    // Get current speed from slider
                    const lightCard = select.closest('.light-card');
                    const speedSlider = lightCard?.querySelector('.effect-speed-slider');
                    const speed = speedSlider ? parseInt(speedSlider.value) : 50;
                    
                    // Send to server
                    const success = await this.sendEffectRoomMessage(roomId, effect, speed);
                    if (success) {
                        // Update speed control visibility - show immediately when effect is selected
                        const speedControl = lightCard?.querySelector('.effect-speed-control');
                        if (speedControl) {
                            speedControl.style.display = effect !== 'none' ? 'block' : 'none';
                        }
                        
                        // Update effect buttons - remove active class from all buttons
                        const effectButtons = lightCard?.querySelectorAll('.effect-btn');
                        if (effectButtons) {
                            effectButtons.forEach(btn => {
                                btn.classList.remove('active');
                            });
                        }
                    }
                }
            }
        });
        
        // Effect speed slider - use event delegation with debounce
        document.addEventListener('input', async (e) => {
            if (e.target.classList.contains('effect-speed-slider')) {
                const slider = e.target;
                const value = slider.value;
                const roomId = slider.dataset.roomId || this.getRoomIdFromElement(slider);
                
                // Update UI immediately for instant feedback
                const speedValue = slider.nextElementSibling;
                if (speedValue && speedValue.classList.contains('effect-speed-value')) {
                    speedValue.textContent = value;
                }
                
                if (roomId) {
                    // Get current effect
                    const lightCard = slider.closest('.light-card');
                    let currentEffect = 'none';
                    
                    // Check active effect button
                    const activeButton = lightCard?.querySelector('.effect-btn.active');
                    if (activeButton) {
                        currentEffect = activeButton.dataset.effect;
                    } else {
                        // Check effect select
                        const effectSelect = lightCard?.querySelector('.effect-select');
                        if (effectSelect && effectSelect.value) {
                            currentEffect = effectSelect.value;
                        }
                    }
                    
                    // Don't send if effect is 'none'
                    if (currentEffect === 'none') {
                        return;
                    }
                    
                    // Cancel previous debounce timer for this room
                    const existingTimer = this.effectSpeedDebounceTimers.get(roomId);
                    if (existingTimer) {
                        clearTimeout(existingTimer);
                    }
                    
                    // Set new debounce timer (send after 400ms of inactivity)
                    const timerId = setTimeout(async () => {
                        console.log('Effect speed changed (debounced):', value, 'Effect:', currentEffect, 'Room:', roomId);
                        
                        // Send to server
                        const success = await this.sendEffectRoomMessage(roomId, currentEffect, parseInt(value));
                        if (!success) {
                            console.warn('Failed to update effect speed for room:', roomId);
                        }
                        
                        // Remove timer from map after execution
                        this.effectSpeedDebounceTimers.delete(roomId);
                    }, 400);
                    
                    this.effectSpeedDebounceTimers.set(roomId, timerId);
                }
            }
        });
        
        // Effect speed slider - send immediately on change (when user releases slider)
        document.addEventListener('change', async (e) => {
            if (e.target.classList.contains('effect-speed-slider')) {
                const slider = e.target;
                const value = slider.value;
                const roomId = slider.dataset.roomId || this.getRoomIdFromElement(slider);
                
                // Cancel any pending debounce timer and send immediately
                if (roomId) {
                    const existingTimer = this.effectSpeedDebounceTimers.get(roomId);
                    if (existingTimer) {
                        clearTimeout(existingTimer);
                        this.effectSpeedDebounceTimers.delete(roomId);
                    }
                    
                    // Get current effect
                    const lightCard = slider.closest('.light-card');
                    let currentEffect = 'none';
                    
                    // Check active effect button
                    const activeButton = lightCard?.querySelector('.effect-btn.active');
                    if (activeButton) {
                        currentEffect = activeButton.dataset.effect;
                    } else {
                        // Check effect select
                        const effectSelect = lightCard?.querySelector('.effect-select');
                        if (effectSelect && effectSelect.value) {
                            currentEffect = effectSelect.value;
                        }
                    }
                    
                    // Don't send if effect is 'none'
                    if (currentEffect === 'none') {
                        return;
                    }
                    
                    console.log('Effect speed changed (immediate on release):', value, 'Effect:', currentEffect, 'Room:', roomId);
                    
                    // Send to server immediately
                    await this.sendEffectRoomMessage(roomId, currentEffect, parseInt(value));
                }
            }
        });

        // Device toggle buttons - use event delegation
        document.addEventListener('click', async (e) => {
            if (e.target.closest('.toggle-btn')) {
                const btn = e.target.closest('.toggle-btn');
                if (!btn) return;
                
                const device = btn.dataset.device;
                const deviceCard = btn.closest('.device-card');
                const lightCard = btn.closest('.light-card');
                
                console.log('Toggle button clicked:', device, deviceCard, lightCard);
                
                // Check if it's a lighting room
                if (lightCard) {
                    const roomId = lightCard.dataset.roomId;
                    if (roomId) {
                        const success = await this.toggleRoomLight(roomId);
                        if (!success) {
                            console.error('Failed to toggle room light');
                        }
                        return;
                    }
                }
                
                if (!device) {
                    console.log('No device ID found on toggle button');
                    return;
                }
                
                // Check if it's a climate device
                if (deviceCard && deviceCard.classList.contains('climate-card')) {
                    this.toggleClimateCard(device);
                } else {
                    this.toggleDevice(device);
                }
            }
        });

        // Mode buttons - use event delegation
        document.addEventListener('click', async (e) => {
            if (e.target.closest('.mode-btn')) {
                const btn = e.target.closest('.mode-btn');
                if (!btn) return;
                
                const mode = btn.dataset.mode;
                const container = btn.closest('.mode-buttons-grid') || btn.closest('.mode-buttons');
                
                console.log('Mode button clicked:', mode, container);
                
                if (mode && container) {
                    // Check if this is a thermostat mode button
                    const thermostatCard = container.closest('[data-device="thermostat"]');
                    const isThermostat = thermostatCard && thermostatCard.classList.contains('climate-card');
                    
                    if (isThermostat) {
                        // Send mode change to server
                        const success = await this.sendThermostatModeMessage(mode);
                        if (success) {
                            // Save current mode as previousMode before changing
                            const currentMode = this.devices.climate.thermostat.mode;
                            if (currentMode && currentMode !== mode) {
                                this.devices.climate.thermostat.previousMode = currentMode;
                            }
                            
                            this.updateMode(mode, container);
                            this.updateModeSelection(btn, container);
                            this.devices.climate.thermostat.mode = mode;
                        } else {
                            // Revert UI on error - find previously active button
                            const previouslyActive = container.querySelector('.mode-btn.active');
                            if (previouslyActive) {
                                previouslyActive.classList.add('active');
                                btn.classList.remove('active');
                            }
                        }
                    } else {
                        // For other devices (e.g., security), just update locally
                        this.updateMode(mode, container);
                        this.updateModeSelection(btn, container);
                    }
                } else {
                    console.log('Missing mode or container:', { mode, container });
                }
            }
        });

        // Brightness sliders - use event delegation with debounce
        document.addEventListener('input', async (e) => {
            if (e.target.classList.contains('brightness-slider')) {
                const slider = e.target;
                const value = slider.value;
                const roomId = this.getRoomIdFromElement(slider);
                
                // Update UI immediately for instant feedback
                const brightnessValue = slider.nextElementSibling;
                if (brightnessValue) {
                    brightnessValue.textContent = `${value}%`;
                }
                
                if (roomId) {
                    // Cancel previous debounce timer for this room
                    const existingTimer = this.brightnessDebounceTimers.get(roomId);
                    if (existingTimer) {
                        clearTimeout(existingTimer);
                    }
                    
                    // Set new debounce timer (send after 400ms of inactivity)
                    const timerId = setTimeout(async () => {
                        console.log('Brightness changed (debounced):', value, 'Room:', roomId);
                        
                        // Send to server
                        const success = await this.sendBrightnessRoomMessage(roomId, parseInt(value, 10));
                        if (!success) {
                            // If failed, revert UI value could be added here if needed
                            console.warn('Failed to update brightness for room:', roomId);
                        }
                        
                        // Remove timer from map after execution
                        this.brightnessDebounceTimers.delete(roomId);
                    }, 400);
                    
                    this.brightnessDebounceTimers.set(roomId, timerId);
                } else {
                    // Fallback to old device-based logic
                    const device = this.getDeviceFromSlider(slider);
                    if (device) {
                        // Cancel previous debounce timer for this device
                        const existingTimer = this.brightnessDebounceTimers.get(device);
                        if (existingTimer) {
                            clearTimeout(existingTimer);
                        }
                        
                        // Set new debounce timer for device-based brightness
                        const timerId = setTimeout(() => {
                this.updateBrightness(device, value);
                            this.brightnessDebounceTimers.delete(device);
                        }, 400);
                        
                        this.brightnessDebounceTimers.set(device, timerId);
                    }
                }
            }
        });
        
        // Brightness sliders - send immediately on change (when user releases slider)
        document.addEventListener('change', async (e) => {
            if (e.target.classList.contains('brightness-slider')) {
                const slider = e.target;
                const value = slider.value;
                const roomId = this.getRoomIdFromElement(slider);
                
                // Cancel any pending debounce timer and send immediately
                if (roomId) {
                    const existingTimer = this.brightnessDebounceTimers.get(roomId);
                    if (existingTimer) {
                        clearTimeout(existingTimer);
                        this.brightnessDebounceTimers.delete(roomId);
                    }
                    
                    // Get current color
                    const lightCard = slider.closest('.light-card');
                    const colorInput = lightCard?.querySelector('.color-input');
                    
                    let colorHex = '#ffffff';
                    if (colorInput) {
                        colorHex = colorInput.value;
                    } else {
                        const activeColorOption = lightCard?.querySelector('.color-option.active');
                        if (activeColorOption) {
                            colorHex = activeColorOption.dataset.color || '#ffffff';
                        }
                    }
                    
                    console.log('Brightness changed (immediate on release):', value, 'Color:', colorHex, 'Room:', roomId);
                    
                    // Send to server immediately
                    await this.sendBrightnessRoomMessage(roomId, parseInt(value, 10));
                } else {
                    // Fallback to old device-based logic
                    const device = this.getDeviceFromSlider(slider);
                    if (device) {
                        const existingTimer = this.brightnessDebounceTimers.get(device);
                        if (existingTimer) {
                            clearTimeout(existingTimer);
                            this.brightnessDebounceTimers.delete(device);
                        }
                        
                        // Send immediately
                        this.updateBrightness(device, value);
                    }
                }
            }
        });

        // Temperature slider - use event delegation with debounce
        let temperatureSliderTimeout = null;
        document.addEventListener('input', (e) => {
            if (e.target.classList.contains('temperature-slider')) {
                const slider = e.target;
                const value = slider.value;
                
                // Update UI immediately
                this.updateTemperature(value);
                
                // Clear previous timeout
                if (temperatureSliderTimeout) {
                    clearTimeout(temperatureSliderTimeout);
                }
                
                // Debounce: send to server after user stops sliding (500ms)
                temperatureSliderTimeout = setTimeout(async () => {
                    // Check if this is a thermostat slider
                    const thermostatCard = slider.closest('[data-device="thermostat"]');
                    const isThermostat = thermostatCard && thermostatCard.classList.contains('climate-card');
                    
                    if (isThermostat) {
                        await this.sendThermostatTemperatureMessage(value);
                    }
                    temperatureSliderTimeout = null;
                }, 500);
            }
        });
        
        // Also send on change (when user releases slider)
        document.addEventListener('change', async (e) => {
            if (e.target.classList.contains('temperature-slider')) {
                const slider = e.target;
                const value = slider.value;
                
                // Clear debounce timeout if exists
                if (temperatureSliderTimeout) {
                    clearTimeout(temperatureSliderTimeout);
                    temperatureSliderTimeout = null;
                }
                
                // Check if this is a thermostat slider
                const thermostatCard = slider.closest('[data-device="thermostat"]');
                const isThermostat = thermostatCard && thermostatCard.classList.contains('climate-card');
                
                if (isThermostat) {
                    await this.sendThermostatTemperatureMessage(value);
                }
            }
        });

        // Humidity slider
        document.querySelectorAll('.humidity-slider').forEach(slider => {
            slider.addEventListener('input', (e) => {
                const value = e.target.value;
                this.updateHumidity(value);
            });
        });

        // CO2 threshold slider
        document.querySelectorAll('.threshold-slider').forEach(slider => {
            slider.addEventListener('input', (e) => {
                const value = e.target.value;
                this.updateCO2Threshold(value);
            });
        });

        // Automation toggle buttons
        document.querySelectorAll('.automation-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const automation = btn.dataset.automation;
                this.toggleAutomation(automation);
            });
        });

        // Weather widget click
        const weatherWidget = document.querySelector('.weather-widget');
        if (weatherWidget) {
            weatherWidget.addEventListener('click', () => {
                this.switchView('weather');
            });
        }

        // Theme toggle
        const themeToggle = document.getElementById('theme-toggle');
        if (themeToggle) {
            themeToggle.addEventListener('click', () => {
                this.toggleTheme();
            });
        }

        // Sidebar toggle
        const sidebarToggleBtn = document.getElementById('sidebar-toggle-btn');
        if (sidebarToggleBtn) {
            sidebarToggleBtn.addEventListener('click', () => {
                this.toggleSidebar();
            });
        }

        // Climate items click handlers
        document.querySelectorAll('.clickable-climate').forEach(item => {
            item.addEventListener('click', async (e) => {
                const type = item.dataset.type;
                await this.showSensorsModal(type);
            });
        });

        // Modal close handlers
        const modalClose = document.getElementById('modal-close');
        if (modalClose) {
            modalClose.addEventListener('click', () => {
                this.closeModal();
            });
        }

        const sensorsModal = document.getElementById('sensors-modal');
        if (sensorsModal) {
            sensorsModal.addEventListener('click', (e) => {
                if (e.target.id === 'sensors-modal') {
                    this.closeModal();
                }
            });
        }

        // Charts modal close handlers
        const chartsModalClose = document.getElementById('charts-modal-close');
        if (chartsModalClose) {
            chartsModalClose.addEventListener('click', () => {
                this.closeChartsModal();
            });
        }

        const chartsModal = document.getElementById('charts-modal');
        if (chartsModal) {
            chartsModal.addEventListener('click', (e) => {
                if (e.target.id === 'charts-modal') {
                    this.closeChartsModal();
                }
            });
        }

        // Chart controls
        const refreshChartBtn = document.getElementById('refresh-chart');
        if (refreshChartBtn) {
            refreshChartBtn.addEventListener('click', () => {
                this.refreshChart();
            });
        }

        const resetZoomBtn = document.getElementById('reset-zoom');
        if (resetZoomBtn) {
            resetZoomBtn.addEventListener('click', () => {
                this.resetChartZoom();
            });
        }

        const timeframeSelect = document.getElementById('chart-timeframe');
        const granularitySelect = document.getElementById('chart-granularity');
        
        if (timeframeSelect) {
            timeframeSelect.addEventListener('change', () => {
                this.updateChart();
            });
        }
        
        if (granularitySelect) {
            granularitySelect.addEventListener('change', () => {
                this.updateChart();
            });
        }


        // Handle window resize to update text truncation
        window.addEventListener('resize', () => {
            setTimeout(() => {
                document.querySelectorAll('.smart-device .device-header h4').forEach(header => {
                    this.checkTextTruncation(header);
                });
            }, 100);
        });

        // Network status click handlers - unified for entire area
        document.querySelector('.network-stat-item.online').addEventListener('click', () => {
            this.showDevicesModal('online');
        });

        document.querySelector('.network-stat-item.offline').addEventListener('click', () => {
            this.showDevicesModal('offline');
        });

        // Initialize device states after DOM is ready
        setTimeout(() => {
            console.log('Device states initialized');
        }, 100);

    }

    loadPageFromCache(view) {
        // Simplified cache loading - just show the page
        this.showPage(view);
    }

    // Show page
    showPage(view) {
        const viewElement = document.getElementById(`${view}-view`) || document.getElementById(`${view}-page`);
        if (viewElement) {
            viewElement.style.display = 'block';
            
            // Update active menu item
            document.querySelectorAll('.menu-item').forEach(item => {
                item.classList.remove('active');
            });
            document.querySelector(`[data-view="${view}"]`)?.classList.add('active');
            
            // Update page title
            const pageTitle = document.querySelector('.page-title');
            if (pageTitle) {
                const titles = {
                    dashboard: 'Дашборд',
                    lights: 'Освещение',
                    climate: 'Климат',
                    devices: 'Устройства',
                    security: 'Безопасность',
                    energy: 'Энергия',
                    automation: 'Автоматизация',
                    weather: 'Погода',
                    notifications: 'Уведомления',
                    settings: 'Настройки'
                };
                pageTitle.textContent = titles[view] || 'Панель управления';
            }
            
            // Setup notifications page event listeners when switching to notifications
            if (view === 'notifications' && window.notificationsSystem) {
                window.notificationsSystem.setupNotificationsPageListeners();
            }
            
            // Initialize CO2 display when switching to climate page
            if (view === 'climate') {
                this.updateCO2Display();
                this.updateCO2Labels();
                this.updateThresholdLabelPosition();
            }
        }
    }

    // Update page with data
    updatePageWithData(view, data) {
        console.log(`Updating ${view} with data:`, data);
        // This method will be implemented based on specific page requirements
        // For now, we'll just log the data
    }



    switchView(view) {
        // Don't show loading during initialization
        if (this.isInitializing) {
            console.log('Skipping switchView during initialization');
            return;
        }
        
        console.log('switchView called with view:', view);
        
        // Show page loading indicator
        if (window.showPageLoading) {
            window.showPageLoading('Загрузка страницы...');
        }

        // Hide all views
        document.querySelectorAll('.view-container').forEach(container => {
            container.style.display = 'none';
        });
        
        // Hide all pages
        document.querySelectorAll('.page').forEach(page => {
            page.style.display = 'none';
        });

        // Load data via WebSocket if connected
        if (window.connectionManager && window.connectionManager.wsClient && window.connectionManager.wsClient.isConnected) {
            window.connectionManager.wsClient.requestPage(view)
                .then(pageData => {
                    console.log(`Received ${view} page data:`, pageData);
                    this.showPage(view);
                    
                    // Update UI with received data
                    if (pageData.message) {
                        this.updatePageData(view, pageData.message);
                    }
                    
                    if (window.hidePageLoading) {
                        window.hidePageLoading();
                    }
                })
                .catch(error => {
                    console.error(`Failed to load ${view} page:`, error);
                    
                    // Show error message to user
                    this.showPageError(view, error.message);
                    
                    // Show page anyway with cached data if available
                    this.showPage(view);
                    if (window.hidePageLoading) {
                        window.hidePageLoading();
                    }
                });
        } else {
            // Fallback: show page without WebSocket data
            setTimeout(() => {
                this.showPage(view);
                
                if (window.hidePageLoading) {
                    window.hidePageLoading();
                }
            }, 500);
        }

        // Update active menu item
        document.querySelectorAll('.menu-item').forEach(item => {
            item.classList.remove('active');
        });
        document.querySelector(`[data-view="${view}"]`).classList.add('active');

        // Update page title
        const titles = {
            'dashboard': 'Дашборд',
            'lights': 'Освещение',
            'climate': 'Климат',
            'devices': 'Устройства',
            'security': 'Безопасность',
            'energy': 'Энергия',
            'automation': 'Автоматизация',
            'weather': 'Погода',
            'notifications': 'Уведомления'
        };
        document.querySelector('.page-title').textContent = titles[view];

        this.currentView = view;
        
        // Save current view to localStorage
        localStorage.setItem('currentView', view);
    }

    // restoreCurrentView() method removed - now handled in ConnectionManager.loadInitialPageData()

    handleQuickAction(action) {
        switch (action) {
            case 'all-lights-off':
                this.turnOffAllLights();
                break;
            case 'all-lights-on':
                this.turnOnAllLights();
                break;
            case 'security-mode':
                this.toggleSecurityMode();
                break;
            case 'energy-save':
                this.toggleEnergySaveMode();
                break;
        }
        this.showNotification(`Выполнено: ${this.getActionName(action)}`);
    }

    getActionName(action) {
        const names = {
            'all-lights-off': 'Выключить все светильники',
            'all-lights-on': 'Включить все светильники',
            'security-mode': 'Переключить режим безопасности',
            'energy-save': 'Переключить режим экономии энергии'
        };
        return names[action] || action;
    }

    turnOffAllLights() {
        Object.keys(this.devices.lights).forEach(light => {
            this.devices.lights[light].on = false;
        });
        // Note: updateDeviceStates method removed in new architecture
    }

    turnOnAllLights() {
        Object.keys(this.devices.lights).forEach(light => {
            this.devices.lights[light].on = true;
        });
        // Note: updateDeviceStates method removed in new architecture
    }

    toggleSecurityMode() {
        const currentMode = this.devices.security.system.mode;
        const newMode = currentMode === 'armed' ? 'disarmed' : 'armed';
        this.devices.security.system.mode = newMode;
        // Note: updateDeviceStates method removed in new architecture
    }

    toggleEnergySaveMode() {
        this.devices.automations['energy-save'].on = !this.devices.automations['energy-save'].on;
        // Note: updateDeviceStates method removed in new architecture
    }

    toggleDevice(deviceId) {
        if (this.devices.lights[deviceId]) {
            this.devices.lights[deviceId].on = !this.devices.lights[deviceId].on;
        } else if (this.devices.climate[deviceId]) {
            this.devices.climate[deviceId].on = !this.devices.climate[deviceId].on;
        } else if (this.devices.smartDevices[deviceId]) {
            this.toggleSmartDevice(deviceId);
            return; // toggleSmartDevice handles its own UI updates
        }
        // Note: updateDeviceStates method removed in new architecture
        // UI updates are handled by WebSocket data handlers
    }

    async toggleRoomLight(roomId) {
        if (!window.connectionManager?.wsClient?.isConnected) {
            console.warn('WebSocket not connected, cannot toggle room light');
            return false;
        }

        try {
            // Get current room state from DOM
            const lightCard = document.querySelector(`[data-room-id="${roomId}"]`);
            if (!lightCard) {
                console.error('Room card not found:', roomId);
                return false;
            }

            // Get current color and brightness from UI
            const colorInput = lightCard.querySelector('.color-input');
            const brightnessSlider = lightCard.querySelector('.brightness-slider');
            const brightnessValue = lightCard.querySelector('.brightness-value');
            
            // Get current color from active color option or color input
            let currentColorHex = '#ffffff';
            const activeColorOption = lightCard.querySelector('.color-option.active');
            if (activeColorOption) {
                currentColorHex = activeColorOption.dataset.color || '#ffffff';
            } else if (colorInput) {
                currentColorHex = colorInput.value;
            }
            
            // Get current brightness
            const currentBrightnessPercent = brightnessSlider ? parseInt(brightnessSlider.value, 10) : 100;
            
            // Convert current color to RGB to check if it's black (0,0,0)
            const currentRgb = this.hexToRgb(currentColorHex);
            const isBrightnessZero = currentBrightnessPercent === 0;
            const isColorBlack = currentRgb ? (currentRgb.r === 0 && currentRgb.g === 0 && currentRgb.b === 0) : false;
            const isCurrentlyOff = isBrightnessZero && (isColorBlack || !currentRgb);
            
            // Determine new state: if currently off (black + 0%), turn on; otherwise turn off
            const newBrightnessPercent = isCurrentlyOff ? 100 : 0;
            
            const newColorHex = isCurrentlyOff ? '#ffffff' : '#000000';

            // First, update color
            const colorSuccess = await this.sendColorRoomMessage(roomId, newColorHex);
            if (!colorSuccess) {
                if (window.toastSystem) {
                    window.toastSystem.error('Не удалось изменить цвет при переключении освещения');
                }
                return false;
            }

            // Then, update brightness
            const brightnessSuccess = await this.sendBrightnessRoomMessage(roomId, newBrightnessPercent);
            if (!brightnessSuccess) {
                // Attempt to revert color to previous state if brightness update failed
                await this.sendColorRoomMessage(roomId, currentColorHex);
                if (window.toastSystem) {
                    window.toastSystem.error('Не удалось изменить яркость при переключении освещения');
                }
                return false;
            }

            console.log('Room light toggled successfully:', roomId, 'enabled:', !isCurrentlyOff);

            // Update UI elements immediately
            if (brightnessSlider) {
                brightnessSlider.value = newBrightnessPercent;
            }
            if (brightnessValue) {
                brightnessValue.textContent = `${newBrightnessPercent}%`;
            }
            
            // Update color input
            if (colorInput) {
                colorInput.value = newColorHex;
            }
            
            // Update active color option
            const allColorOptions = lightCard.querySelectorAll('.color-option');
            allColorOptions.forEach(option => {
                option.classList.remove('active');
            });
            
            const targetOption = lightCard.querySelector(`[data-color="${newColorHex}"]`);
            if (targetOption) {
                targetOption.classList.add('active');
            }
            
            const currentColorOption = lightCard.querySelector('.color-option.current');
            if (currentColorOption) {
                currentColorOption.style.backgroundColor = newColorHex;
            }
            
            return true;
        } catch (error) {
            console.error('Failed to send room toggle:', error);
            return false;
        }
    }

    updateBrightness(device, value) {
        if (this.devices.lights[device]) {
            this.devices.lights[device].brightness = parseInt(value);
            const brightnessValue = document.querySelector(`[data-device="${device}"]`)?.closest('.device-card')?.querySelector('.brightness-value');
            if (brightnessValue) {
                brightnessValue.textContent = `${value}%`;
            }
        }
    }

    updateTemperature(value) {
        this.devices.climate.thermostat.targetTemperature = parseInt(value);
        const temperatureTargetValue = document.querySelector('.temperature-target-value');
        if (temperatureTargetValue) {
            temperatureTargetValue.textContent = `${value}°C`;
        }
    }

    updateHumidity(value) {
        this.devices.climate.humidifier.humidity = parseInt(value);
        const humidityValue = document.querySelector('.humidity-value');
        if (humidityValue) {
            humidityValue.textContent = `${value}%`;
        }
    }

    updateCO2Threshold(value) {
        this.devices.climate['co2-sensor'].threshold = parseInt(value);
        const thresholdValue = document.querySelector('.threshold-value');
        if (thresholdValue) {
            thresholdValue.textContent = `${value} ppm`;
        }
        
        // Update slider position to show threshold
        const thresholdSlider = document.querySelector('.threshold-slider');
        if (thresholdSlider) {
            thresholdSlider.value = value;
            
            // Force visual update of slider thumb position
            thresholdSlider.style.setProperty('--slider-value', value);
        }
    }

    updateLightColor(device, color) {
        if (this.devices.lights[device]) {
            this.devices.lights[device].color = color;
            // Update the color input value
            const deviceCard = document.querySelector(`[data-device="${device}"]`)?.closest('.device-card');
            if (deviceCard) {
                const colorInput = deviceCard.querySelector('.color-input');
                if (colorInput) {
                    colorInput.value = color;
                }
            }
        }
    }

    updateColorSelection(selectedOption) {
        // Try to find light-card first (for rooms), then device-card (for devices)
        const lightCard = selectedOption.closest('.light-card');
        const deviceCard = selectedOption.closest('.device-card');
        const container = lightCard || deviceCard;
        
        if (container) {
            container.querySelectorAll('.color-option').forEach(option => {
            option.classList.remove('active');
        });
        selectedOption.classList.add('active');
        }
    }

    updateColorInputSelection(colorInput) {
        // Try to find light-card first (for rooms), then device-card (for devices)
        const lightCard = colorInput.closest('.light-card');
        const deviceCard = colorInput.closest('.device-card');
        const container = lightCard || deviceCard;
        
        if (container) {
            // Update color options to match the input value
        const color = colorInput.value;
            container.querySelectorAll('.color-option').forEach(option => {
            option.classList.remove('active');
            if (option.dataset.color === color) {
                option.classList.add('active');
            }
        });
        }
    }

    updateLightEffect(device, effect) {
        if (this.devices.lights[device]) {
            this.devices.lights[device].effect = effect;
            this.applyLightEffect(device, effect);
        }
    }

    applyLightEffect(device, effect) {
        const deviceCard = document.querySelector(`[data-device="${device}"]`)?.closest('.device-card');
        if (deviceCard) {
            const lightIcon = deviceCard.querySelector('.device-btn i');
            
            if (lightIcon) {
                // Remove all effect classes
                lightIcon.classList.remove('light-effect-fade', 'light-effect-rainbow', 'light-effect-pulse');
        
                // Apply new effect
                if (effect !== 'none') {
                    lightIcon.classList.add(`light-effect-${effect}`);
                }
            }
        }
    }

    updateEffectSelection(selectedBtn) {
        // Try to find light-card first (for rooms), then device-card (for devices)
        const lightCard = selectedBtn.closest('.light-card');
        const deviceCard = selectedBtn.closest('.device-card');
        const container = lightCard || deviceCard;
        
        if (container) {
            container.querySelectorAll('.effect-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        selectedBtn.classList.add('active');
        }
    }

    getDeviceFromColorOption(colorOption) {
        const deviceCard = colorOption.closest('.device-card');
        const toggleBtn = deviceCard.querySelector('.toggle-btn');
        return toggleBtn ? toggleBtn.dataset.device : null;
    }

    getDeviceFromColorInput(colorInput) {
        const deviceCard = colorInput.closest('.device-card');
        const toggleBtn = deviceCard.querySelector('.toggle-btn');
        return toggleBtn ? toggleBtn.dataset.device : null;
    }

    getDeviceFromEffectButton(effectBtn) {
        const deviceCard = effectBtn.closest('.device-card');
        const toggleBtn = deviceCard.querySelector('.toggle-btn');
        return toggleBtn ? toggleBtn.dataset.device : null;
    }

    getRoomIdFromElement(element) {
        // Try to find room_id from data attribute or room name
        const lightCard = element.closest('.light-card');
        if (lightCard) {
            return lightCard.dataset.roomId || lightCard.dataset.roomName;
        }
        return null;
    }

    hexToRgb(hex) {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16)
        } : null;
    }

    loadRoomPaletteColors() {
        try {
            const stored = localStorage.getItem(this.paletteStorageKey);
            return stored ? JSON.parse(stored) : {};
        } catch (error) {
            console.warn('Failed to load palette colors from storage:', error);
            return {};
        }
    }

    saveRoomPaletteColors() {
        try {
            localStorage.setItem(this.paletteStorageKey, JSON.stringify(this.roomPaletteColors));
        } catch (error) {
            console.warn('Failed to save palette colors to storage:', error);
        }
    }

    getStoredPaletteColor(roomId) {
        if (!roomId) return null;
        return this.roomPaletteColors?.[roomId] || null;
    }

    setStoredPaletteColor(roomId, color) {
        if (!roomId) return;
        if (color) {
            this.roomPaletteColors[roomId] = color;
        } else if (this.roomPaletteColors[roomId]) {
            delete this.roomPaletteColors[roomId];
        }
        this.saveRoomPaletteColors();
    }

    updateCurrentColorIndicator(lightCard, color) {
        if (!lightCard || !color) return;
        const currentColorOption = lightCard.querySelector('.color-option.current');
        if (currentColorOption) {
            currentColorOption.style.backgroundColor = color;
            currentColorOption.dataset.color = color;
        }
    }

    async sendColorRoomMessage(roomId, colorHex) {
        if (!window.connectionManager?.wsClient?.isConnected) {
            console.warn('WebSocket not connected, cannot send color update');
            return false;
        }

        try {
            const rgb = this.hexToRgb(colorHex);
            if (!rgb) {
                console.error('Invalid color hex:', colorHex);
                return false;
            }

            const message = {
                type: 'set_color_room_msg',
                message: {
                    room_id: roomId,
                    color: {
                        r: rgb.r,
                        g: rgb.g,
                        b: rgb.b
                    }
                }
            };

            console.log('Sending color update:', message);
            const response = await window.connectionManager.wsClient.sendAndWait(message, 'response_status_msg');
            
            if (response && response.message && response.message.is_success) {
                console.log('Color updated successfully for room:', roomId, 'color:', colorHex);
                return true;
            } else {
                const error = response?.message?.error || 'Неизвестная ошибка';
                console.error('Failed to update color:', error);
                
                if (window.toastSystem) {
                    window.toastSystem.error(`Ошибка изменения цвета: ${error}`);
                }
                return false;
            }
        } catch (error) {
            console.error('Failed to send color update:', error);
            return false;
        }
    }

    async sendBrightnessRoomMessage(roomId, brightnessPercent) {
        if (!window.connectionManager?.wsClient?.isConnected) {
            console.warn('WebSocket not connected, cannot send brightness update');
            return false;
        }

        try {
            const percentNumber = Number(brightnessPercent);
            if (Number.isNaN(percentNumber)) {
                console.error('Invalid brightness percent:', brightnessPercent);
                return false;
            }

            const clampedPercent = Math.max(0, Math.min(100, percentNumber));
            const brightnessByte = Math.round((clampedPercent / 100) * 255);

            const message = {
                type: 'set_brightness_room_msg',
                message: {
                    room_id: roomId,
                    brightness: brightnessByte
                }
            };

            console.log('Sending brightness update:', message);
            const response = await window.connectionManager.wsClient.sendAndWait(message, 'response_status_msg');

            if (response && response.message && response.message.is_success) {
                console.log('Brightness updated successfully for room:', roomId, 'brightnessPercent:', clampedPercent);
                return true;
            } else {
                const error = response?.message?.error || 'Неизвестная ошибка';
                console.error('Failed to update brightness:', error);

                if (window.toastSystem) {
                    window.toastSystem.error(`Ошибка изменения яркости: ${error}`);
                }
                return false;
            }
        } catch (error) {
            console.error('Failed to send brightness update:', error);
            return false;
        }
    }

    async sendEffectRoomMessage(roomId, effectId, speed = 50) {
        if (!window.connectionManager?.wsClient?.isConnected) {
            console.warn('WebSocket not connected, cannot send effect update');
            return false;
        }

        try {
            const message = {
                type: 'set_effect_room_msg',
                message: {
                    room_id: roomId,
                    effect_id: effectId,
                    speed: Math.max(1, Math.min(100, parseInt(speed))) // Clamp speed between 1-100 and convert to uint8
                }
            };

            console.log('Sending effect update:', message);
            const response = await window.connectionManager.wsClient.sendAndWait(message, 'response_status_msg');
            
            if (response && response.message && response.message.is_success) {
                console.log('Effect updated successfully for room:', roomId, 'effect:', effectId);
                return true;
            } else {
                const error = response?.message?.error || 'Неизвестная ошибка';
                console.error('Failed to update effect:', error);
                
                if (window.toastSystem) {
                    window.toastSystem.error(`Ошибка изменения эффекта: ${error}`);
                }
                return false;
            }
        } catch (error) {
            console.error('Failed to send effect update:', error);
            return false;
        }
    }

    /**
     * Convert thermostat mode string to uint8
     * @param {string|number} mode - Mode string: 'auto', 'cool', 'dehumidify', 'heat', 'disabled' or number (0-3, 255)
     * @returns {number} Mode number: 0=auto, 1=cool, 2=dry, 3=heat, 255=disabled
     */
    getThermostatModeNumber(mode) {
        // If already a number, return it (but validate)
        if (typeof mode === 'number') {
            return (mode === 255 || (mode >= 0 && mode <= 3)) ? mode : 0;
        }
        
        const modeMap = {
            'auto': 0,
            'cool': 1,
            'dehumidify': 2,
            'dry': 2, // Alias for dehumidify
            'heat': 3,
            'disabled': 255
        };
        return modeMap[mode] !== undefined ? modeMap[mode] : 0; // Default to auto
    }

    /**
     * Send thermostat mode change message to server
     * @param {string|number} mode - Mode string ('auto', 'cool', 'dehumidify', 'heat', 'disabled') or number (0-3, 255)
     * @returns {Promise<boolean>} Success status
     */
    async sendThermostatModeMessage(mode) {
        if (!window.connectionManager?.wsClient?.isConnected) {
            console.warn('WebSocket not connected, cannot send thermostat mode update');
            return false;
        }

        try {
            // Convert string mode to number if needed
            let modeNumber = typeof mode === 'string' ? this.getThermostatModeNumber(mode) : parseInt(mode);
            
            // Validate mode number (0-3 or 255)
            if (isNaN(modeNumber) || (modeNumber !== 255 && (modeNumber < 0 || modeNumber > 3))) {
                console.error('Invalid thermostat mode:', mode);
                return false;
            }

            const message = {
                type: 'set_thermostat_mode_msg',
                message: {
                    mode: modeNumber
                }
            };

            console.log('Sending thermostat mode update:', message);
            const response = await window.connectionManager.wsClient.sendAndWait(message, 'response_status_msg');
            
            if (response && response.message && response.message.is_success) {
                console.log('Thermostat mode updated successfully:', modeNumber);
                return true;
            } else {
                const error = response?.message?.error || 'Неизвестная ошибка';
                console.error('Failed to update thermostat mode:', error);
                
                if (window.toastSystem) {
                    window.toastSystem.error(`Ошибка изменения режима термостата: ${error}`);
                }
                return false;
            }
        } catch (error) {
            console.error('Failed to send thermostat mode update:', error);
            return false;
        }
    }

    /**
     * Send thermostat target temperature change message to server
     * @param {number|string} temperature - Target temperature (16-30)
     * @returns {Promise<boolean>} Success status
     */
    async sendThermostatTemperatureMessage(temperature) {
        if (!window.connectionManager?.wsClient?.isConnected) {
            console.warn('WebSocket not connected, cannot send thermostat temperature update');
            return false;
        }

        try {
            const tempNumber = parseInt(temperature);
            
            // Validate temperature (typically 16-30 for thermostats)
            if (isNaN(tempNumber) || tempNumber < 16 || tempNumber > 30) {
                console.error('Invalid thermostat temperature:', temperature);
                return false;
            }

            const message = {
                type: 'set_thermostat_temperature_msg',
                message: {
                    temperature: tempNumber
                }
            };

            console.log('Sending thermostat temperature update:', message);
            const response = await window.connectionManager.wsClient.sendAndWait(message, 'response_status_msg');
            
            if (response && response.message && response.message.is_success) {
                console.log('Thermostat temperature updated successfully:', tempNumber);
                return true;
            } else {
                const error = response?.message?.error || 'Неизвестная ошибка';
                console.error('Failed to update thermostat temperature:', error);
                
                if (window.toastSystem) {
                    window.toastSystem.error(`Ошибка изменения температуры термостата: ${error}`);
                }
                return false;
            }
        } catch (error) {
            console.error('Failed to send thermostat temperature update:', error);
            return false;
        }
    }

    updateMode(mode, container) {
        console.log('updateMode called:', mode, container);
        
        if (container && container.closest('.climate-card')) {
            this.devices.climate.thermostat.mode = mode;
            console.log('Thermostat mode updated to:', mode);
        } else if (container && container.closest('.security-card')) {
            this.devices.security.system.mode = mode;
            console.log('Security mode updated to:', mode);
        } else {
            console.log('No matching container found for mode update');
        }
    }

    updateModeSelection(selectedBtn, container) {
        if (!container || !selectedBtn) return;
        
        const modeButtons = container.querySelectorAll('.mode-btn');
        if (modeButtons.length === 0) return;
        
        modeButtons.forEach(btn => {
            btn.classList.remove('active');
        });
        selectedBtn.classList.add('active');
    }


    toggleAutomation(automationId) {
        this.devices.automations[automationId].on = !this.devices.automations[automationId].on;
        // Note: updateDeviceStates method removed in new architecture
    }

    getDeviceFromSlider(slider) {
        const deviceCard = slider.closest('.device-card');
        const toggleBtn = deviceCard.querySelector('.toggle-btn');
        return toggleBtn ? toggleBtn.dataset.device : null;
    }



    startRealTimeUpdates() {
        // Real-time updates are now handled by WebSocket data
        console.log('Real-time updates enabled via WebSocket');
    }



    showNotification(message) {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = 'notification';
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: rgba(76, 175, 80, 0.95);
            color: white;
            padding: 1rem 1.5rem;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
            z-index: 10000;
            animation: slideIn 0.3s ease-out;
        `;

        // Add animation styles
        const style = document.createElement('style');
        style.textContent = `
            @keyframes slideIn {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            @keyframes slideOut {
                from { transform: translateX(0); opacity: 1; }
                to { transform: translateX(100%); opacity: 0; }
            }
        `;
        document.head.appendChild(style);

        document.body.appendChild(notification);

        // Remove notification after 3 seconds
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease-out';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 3000);
    }

    updateWeatherData() {
        // Update weather widget in header
        const weatherWidget = document.querySelector('.weather-widget span');
        if (weatherWidget) {
            weatherWidget.textContent = '22°C';
        }

        // Update current temperature on weather page
        const currentTemp = document.getElementById('current-temp');
        if (currentTemp) {
            currentTemp.textContent = '22°C';
        }
    }

    simulateWeatherChanges() {
        // Simulate weather data changes
        const currentTemp = 22;
        const variation = (Math.random() - 0.5) * 2; // ±1°C
        const newTemp = Math.round((currentTemp + variation) * 10) / 10;

        // Update weather widget
        const weatherWidget = document.querySelector('.weather-widget span');
        if (weatherWidget) {
            weatherWidget.textContent = `${newTemp}°C`;
        }

        // Update current temperature on weather page
        const currentTempElement = document.getElementById('current-temp');
        if (currentTempElement) {
            currentTempElement.textContent = `${newTemp}°C`;
        }

        // Update hourly forecast temperatures (8 values, every 3 hours)
        const hourTemps = document.querySelectorAll('.hour-temp');
        const baseTemps = [22, 23, 19, 16, 14, 16, 20, 25]; // Base temperatures for 8 periods (every 3 hours)
        
        hourTemps.forEach((temp, index) => {
            const baseTemp = baseTemps[index] || 20;
            const variation = (Math.random() - 0.5) * 2;
            const newTemp = Math.round((baseTemp + variation) * 10) / 10;
            temp.textContent = `${newTemp}°`;
        });

        // Update daily forecast temperatures
        const dayHighs = document.querySelectorAll('.day-high');
        const dayLows = document.querySelectorAll('.day-low');
        
        dayHighs.forEach((high, index) => {
            const baseHigh = 25 - index * 0.5;
            const variation = (Math.random() - 0.5) * 3;
            const newHigh = Math.round((baseHigh + variation) * 10) / 10;
            high.textContent = `${newHigh}°`;
        });

        dayLows.forEach((low, index) => {
            const baseLow = 16 - index * 0.3;
            const variation = (Math.random() - 0.5) * 2;
            const newLow = Math.round((baseLow + variation) * 10) / 10;
            low.textContent = `${newLow}°`;
        });
    }

    getSystemTheme() {
        // Check if user has a saved theme preference
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme) {
            return savedTheme;
        }
        
        // Check system preference
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            return 'dark';
        }
        
        return 'light';
    }

    toggleTheme() {
        this.currentTheme = this.currentTheme === 'light' ? 'dark' : 'light';
        this.applyTheme();
        localStorage.setItem('theme', this.currentTheme);
    }

    applyTheme() {
        document.documentElement.setAttribute('data-theme', this.currentTheme);
        
        // Update theme toggle slider
        const themeToggle = document.getElementById('theme-toggle');
        
        if (this.currentTheme === 'dark') {
            themeToggle.title = 'Переключить на светлую тему';
        } else {
            themeToggle.title = 'Переключить на темную тему';
        }
    }

    toggleSidebar() {
        this.sidebarCollapsed = !this.sidebarCollapsed;
        const sidebar = document.querySelector('.sidebar');
        const toggleBtn = document.getElementById('sidebar-toggle-btn');
        
        if (!sidebar || !toggleBtn) return;
        
        const icon = toggleBtn.querySelector('i');
        if (!icon) return;
        
        if (this.sidebarCollapsed) {
            sidebar.classList.add('collapsed');
            icon.className = 'fas fa-chevron-right';
            toggleBtn.title = 'Развернуть меню';
        } else {
            sidebar.classList.remove('collapsed');
            icon.className = 'fas fa-chevron-left';
            toggleBtn.title = 'Свернуть меню';
        }
        
        // Save sidebar state
        localStorage.setItem('sidebarCollapsed', this.sidebarCollapsed);
    }

    applySidebarState() {
        if (this.sidebarCollapsed) {
            const sidebar = document.querySelector('.sidebar');
            const toggleBtn = document.getElementById('sidebar-toggle-btn');
            
            if (!sidebar || !toggleBtn) return;
            
            const icon = toggleBtn.querySelector('i');
            if (!icon) return;
            
            sidebar.classList.add('collapsed');
            icon.className = 'fas fa-chevron-right';
            toggleBtn.title = 'Развернуть меню';
        }
    }

    updateCO2Display() {
        const co2Value = this.devices.climate['co2-sensor'].co2;
        
        // Update dashboard CO2 value
        const dashboardCO2 = document.querySelector('.climate-overview .climate-value');
        if (dashboardCO2 && dashboardCO2.textContent.includes('ppm')) {
            dashboardCO2.textContent = `${co2Value} ppm`;
        }
        
        // Update climate page CO2 value
        const climateCO2 = document.querySelector('.co2-value');
        if (climateCO2) {
            climateCO2.textContent = `${co2Value} ppm`;
        }
        
        // Update CO2 status based on threshold
        const statusText = document.querySelector('.co2-status-text');
        if (statusText) {
            const threshold = this.devices.climate['co2-sensor'].threshold;
            if (co2Value >= 1500) {
                statusText.textContent = 'Опасность';
                statusText.className = 'co2-status-text danger';
            } else if (co2Value > threshold) {
                statusText.textContent = 'Превышение';
                statusText.className = 'co2-status-text warning';
            } else {
                statusText.textContent = 'Норма';
                statusText.className = 'co2-status-text';
            }
        }
        
        // Update CO2 chart
        const co2Fill = document.querySelector('.co2-fill');
        if (co2Fill) {
            // Show current CO2 level as blue fill
            const sliderMin = 400;
            const sliderMax = 1500;
            const sliderRange = sliderMax - sliderMin;
            const currentPosition = co2Value - sliderMin;
            const percentage = Math.min((currentPosition / sliderRange) * 100, 100);
            co2Fill.style.width = `${percentage}%`;
        }
        
        // Update threshold slider position
        const thresholdSlider = document.querySelector('.threshold-slider');
        if (thresholdSlider) {
            const threshold = this.devices.climate['co2-sensor'].threshold;
            thresholdSlider.value = threshold;
            
            // Force visual update of slider thumb position
            thresholdSlider.style.setProperty('--slider-value', threshold);
        }
        
        // Update CO2 labels positioning
        this.updateCO2Labels();
        
        // Update threshold label positioning
        this.updateThresholdLabelPosition();
    }

    updateCO2Labels() {
        const labelsContainer = document.querySelector('.co2-labels');
        if (!labelsContainer) return;
        
        const sliderMin = 400;
        const sliderMax = 1500;
        const sliderRange = sliderMax - sliderMin;
        
        // Clear existing labels
        labelsContainer.innerHTML = '';
        
        // Create labels for key points
        const labelValues = [400, 700, 1000, 1500];
        
        labelValues.forEach(value => {
            const label = document.createElement('span');
            label.textContent = value;
            label.style.position = 'absolute';
            
            // Calculate position as percentage
            const position = ((value - sliderMin) / sliderRange) * 100;
            
            // Adjust positioning to keep labels within bounds
            if (value === sliderMin) {
                // First label - align to left edge
                label.style.left = '0%';
                label.style.transform = 'none';
            } else if (value === sliderMax) {
                // Last label - align to right edge
                label.style.left = '100%';
                label.style.transform = 'translateX(-100%)';
            } else {
                // Middle labels - center them
                label.style.left = `${position}%`;
                label.style.transform = 'translateX(-50%)';
            }
            
            labelsContainer.appendChild(label);
        });
        
        // Update container styles
        labelsContainer.style.position = 'relative';
        labelsContainer.style.display = 'block';
        labelsContainer.style.fontSize = '0.7rem';
        labelsContainer.style.color = '#666';
        labelsContainer.style.marginTop = '0.5rem';
    }

    updateThresholdLabelPosition() {
        const thresholdControl = document.querySelector('.co2-threshold-control');
        const thresholdLabel = document.querySelector('.co2-threshold-control label');
        const thresholdDisplay = document.querySelector('.threshold-display');
        
        if (!thresholdControl || !thresholdLabel || !thresholdDisplay) return;
        
        // Position the label in the center and lower
        thresholdLabel.style.left = '50%';
        thresholdLabel.style.transform = 'translateX(-50%)';
        thresholdLabel.style.top = '30px'; // Увеличено для смещения ниже
        
        // Position the threshold value below the label, also centered and lower
        thresholdDisplay.style.left = '50%';
        thresholdDisplay.style.transform = 'translateX(-50%)';
        thresholdDisplay.style.top = '55px'; // Увеличено для смещения ниже и под надписью
    }

    formatSensorValue(type, value) {
        if (value === null || value === undefined || Number.isNaN(Number(value))) {
            return '—';
        }

        const numeric = Number(value);

        switch (type) {
            case 'temperature':
                return `${numeric.toFixed(1)}°C`;
            case 'humidity':
                return `${numeric.toFixed(1)}%`;
            case 'co2':
                return `${Math.round(numeric)} ppm`;
            default:
                return `${numeric}`;
        }
    }

    formatSensorLastUpdate(timestamp) {
        if (!timestamp) {
            return 'Время обновления неизвестно';
        }

        const milliseconds = timestamp > 1e12 ? timestamp : timestamp * 1000;
        if (!Number.isFinite(milliseconds) || milliseconds <= 0) {
            return 'Время обновления неизвестно';
        }
        const date = new Date(milliseconds);
        return `Обновлено: ${date.toLocaleString('ru-RU', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        })}`;
    }

    getTimeframePeriodSeconds(timeframe) {
        const map = {
            '3hours': 3 * 60 * 60,
            '6hours': 6 * 60 * 60,
            '12hours': 12 * 60 * 60,
            '1day': 24 * 60 * 60,
            '3days': 3 * 24 * 60 * 60,
            '1week': 7 * 24 * 60 * 60,
            '1month': 30 * 24 * 60 * 60
        };
        return map[timeframe] || map['1week'];
    }

    getGranularitySeconds(granularity) {
        const map = {
            '1min': 60,
            '5min': 5 * 60,
            '15min': 15 * 60,
            '30min': 30 * 60,
            '1hour': 60 * 60,
            '6hours': 6 * 60 * 60,
            '1day': 24 * 60 * 60
        };
        return map[granularity] || map['15min'];
    }

    async fetchSensors(sensorType) {
        if (!sensorType) {
            return [];
        }

        if (!window.connectionManager?.wsClient?.isConnected) {
            console.warn('WebSocket not connected, using cached sensors');
            return this.sensors[sensorType] || [];
        }

        try {
            const message = {
                type: 'get_sensors_msg',
                message: {
                    sensor_type: sensorType
                }
            };

            const response = await window.connectionManager.wsClient.sendAndWait(message, 'get_sensors_resp_msg');
            const devices = response?.message?.devices;
            const list = Array.isArray(devices) ? devices : devices ? [devices] : [];

            const normalized = list.map(device => {
                const lastValue = typeof device?.last_value === 'number' ? device.last_value : null;
                return {
                    id: device?.id || device?.device_id || '',
                    name: device?.name || device?.device_name || 'Неизвестный датчик',
                    location: device?.description || '',
                    lastValue,
                    formattedValue: this.formatSensorValue(sensorType, lastValue),
                    lastUpdate: device?.last_update || null,
                    status: lastValue !== null ? 'online' : 'offline'
                };
            });

            this.sensors[sensorType] = normalized;
            return normalized;
        } catch (error) {
            console.error('Failed to fetch sensors:', error);
            if (window.toastSystem) {
                window.toastSystem.error('Не удалось загрузить список датчиков');
            }
            return this.sensors[sensorType] || [];
        }
    }

    async fetchSensorMetrics({ sensorType, deviceId, timeframe, granularity }) {
        if (!window.connectionManager?.wsClient?.isConnected) {
            throw new Error('WebSocket not connected');
        }

        try {
            const periodSeconds = this.getTimeframePeriodSeconds(timeframe);
            const granularitySeconds = this.getGranularitySeconds(granularity);

            const message = {
                type: 'get_metrics_msg',
                message: {
                    label: sensorType,
                    period: periodSeconds,
                    granularity: granularitySeconds,
                    device_id: deviceId || ''
                }
            };

            const resp = await window.connectionManager.wsClient.sendAndWait(message, 'get_metrics_resp_msg');
            console.log('get_metrics_resp_msg', { request: message, response: resp });
            return resp;
        } catch (error) {
            console.error('Failed to fetch sensor metrics:', error);
            if (window.toastSystem) {
                window.toastSystem.error('Не удалось загрузить метрики датчика');
            }
            throw error;
        }
    }

    transformMetricsToChartData(response, sensorType, deviceId) {
        if (!response?.message) {
            return null;
        }

        const message = response.message;
        const devices = Array.isArray(message.devices) ? message.devices : message.devices ? [message.devices] : [];
        const targetDevice = deviceId ? devices.find(device => device.device_id === deviceId || device.id === deviceId) : devices[0];

        if (!targetDevice || !Array.isArray(targetDevice.values) || targetDevice.values.length === 0) {
            return null;
        }

        const startTimestamp = message.start_timestamp ? (message.start_timestamp > 1e12 ? message.start_timestamp : message.start_timestamp * 1000) : Date.now();
        const granularitySeconds = message.granularity || this.getGranularitySeconds('15min');
        const granularityMs = granularitySeconds * 1000;

        const points = targetDevice.values.map((rawValue, index) => {
            const numericValue = typeof rawValue === 'number' ? rawValue : Number(rawValue);
            const timestamp = startTimestamp + index * granularityMs;
            return {
                x: timestamp,
                y: Number.isFinite(numericValue) ? Math.round(numericValue * 100) / 100 : null
            };
        }).filter(point => point.y !== null);

        if (points.length === 0) {
            return null;
        }

        return {
            type: sensorType,
            deviceId: targetDevice.device_id || targetDevice.id,
            deviceName: targetDevice.device_name || targetDevice.name || this.currentSensorName,
            points,
            values: points.map(point => point.y),
            labels: points.map(point => point.x),
            granularity: granularitySeconds,
            startTimestamp
        };
    }

    simulateCO2Changes() {
        const currentCO2 = this.devices.climate['co2-sensor'].co2;
        const threshold = this.devices.climate['co2-sensor'].threshold;
        const variation = (Math.random() - 0.5) * 20; // ±10 ppm
        const newCO2 = Math.max(300, Math.min(1500, currentCO2 + variation));
        this.devices.climate['co2-sensor'].co2 = Math.round(newCO2);
        this.updateCO2Display();
        
        // Check threshold and show notification if exceeded
        if (newCO2 > threshold) {
            this.showNotification(`Внимание! Уровень CO2 превысил порог: ${newCO2} ppm > ${threshold} ppm`);
        }
    }

    async showSensorsModal(type) {
        const modal = document.getElementById('sensors-modal');
        const modalTitle = document.getElementById('modal-title');
        const sensorList = document.getElementById('sensor-list');
        
        // Set modal title based on type
        const titles = {
            temperature: 'Датчики температуры',
            humidity: 'Датчики влажности',
            co2: 'Датчики CO2'
        };
        
        modalTitle.textContent = titles[type] || 'Датчики';
        
        // Show loading state while data is being fetched
        sensorList.innerHTML = `
            <div class="sensor-loading" style="display: flex; align-items: center; justify-content: center; padding: 1.5rem; color: var(--text-secondary);">
                <i class="fas fa-spinner fa-spin" style="margin-right: 10px;"></i>
                Загрузка списка датчиков...
            </div>
        `;

        let sensors = [];
        try {
            sensors = await this.fetchSensors(type);
        } catch (error) {
            console.error('Unable to load sensors:', error);
        }

        // Clear previous content
        sensorList.innerHTML = '';
        
        if (!sensors || sensors.length === 0) {
            sensorList.innerHTML = `
                <div class="sensor-empty" style="text-align: center; padding: 1.5rem; color: var(--text-secondary);">
                    <i class="fas fa-info-circle" style="display: block; margin-bottom: 0.75rem;"></i>
                    Нет данных для отображения
                </div>
            `;
        } else {
        sensors.forEach(sensor => {
            const sensorItem = document.createElement('div');
            sensorItem.className = 'sensor-item';
            sensorItem.style.cursor = 'pointer';
                sensorItem.dataset.sensorId = sensor.id || '';
            
                const statusClass = sensor.status === 'online' ? 'status-online' : 'status-offline';
            
            // Проверяем, прошло ли больше 3 часов с последнего обновления
            let isStale = false;
            let updateText = '';
            if (sensor.lastUpdate) {
                const milliseconds = sensor.lastUpdate > 1e12 ? sensor.lastUpdate : sensor.lastUpdate * 1000;
                if (Number.isFinite(milliseconds) && milliseconds > 0) {
                    const updateTime = new Date(milliseconds);
                    const now = new Date();
                    const hoursSinceUpdate = (now - updateTime) / (1000 * 60 * 60);
                    isStale = hoursSinceUpdate > 3;
                    updateText = this.formatSensorLastUpdate(sensor.lastUpdate);
                }
            }
            
            const staleClass = isStale ? 'sensor-update-stale' : '';
            const valueStaleClass = isStale ? 'sensor-value-stale' : '';
            
            sensorItem.innerHTML = `
                <div class="sensor-info">
                    <div class="sensor-name">${sensor.name}</div>
                        <div class="sensor-location">${sensor.location || ''}</div>
                </div>
                    <div class="sensor-value ${statusClass} ${valueStaleClass}">${sensor.formattedValue}</div>
                <div class="sensor-chart-icon">
                    <i class="fas fa-chart-line"></i>
                </div>
            `;

                const valueEl = sensorItem.querySelector('.sensor-value');
                if (valueEl) {
                    // Добавляем элемент с временем обновления
                    if (updateText) {
                        const updateEl = document.createElement('div');
                        updateEl.className = `sensor-update-time ${staleClass}`;
                        updateEl.textContent = updateText.replace('Обновлено: ', '');
                        sensorItem.appendChild(updateEl);
                    }
                }
            
            // Добавляем обработчик клика для открытия графика
            sensorItem.addEventListener('click', () => {
                    this.showSensorChart(type, sensor);
            });
            
            sensorList.appendChild(sensorItem);
        });
        }
        
        // Show modal
        modal.style.display = 'block';
        document.body.style.overflow = 'hidden';
    }

    initializeDeviceGrid() {
        // Check text truncation for all visible device headers
        setTimeout(() => {
            document.querySelectorAll('.smart-device .device-header h4').forEach(header => {
                this.checkTextTruncation(header);
            });
        }, 100);
    }

    updateDeviceGrid(deviceCount) {
        const roomSections = document.querySelectorAll('.room-section');
        
        roomSections.forEach(section => {
            const devicesRow = section.querySelector('.devices-row');
            if (devicesRow) {
                // Remove existing device count classes
                devicesRow.classList.remove('devices-1', 'devices-2', 'devices-3', 'devices-4', 'devices-5', 'devices-6', 'devices-7', 'devices-8', 'devices-9', 'devices-10', 'devices-11', 'devices-12', 'devices-13', 'devices-14', 'devices-15');
                
                // Add new class based on device count
                devicesRow.classList.add(`devices-${deviceCount}`);
                
                // Show/hide devices based on count
                const devices = devicesRow.querySelectorAll('.smart-device');
                devices.forEach((device, index) => {
                    if (index < deviceCount) {
                        device.style.display = 'block';
                        // Update device names and statuses based on grid size
                        this.updateDeviceNames(device, deviceCount);
                        
                        // Check text truncation after name update
                        const deviceHeader = device.querySelector('.device-header h4');
                        if (deviceHeader) {
                            this.checkTextTruncation(deviceHeader);
                        }
                    } else {
                        device.style.display = 'none';
                    }
                });
            }
        });
    }

    updateDeviceNames(deviceElement, deviceCount) {
        const deviceHeader = deviceElement.querySelector('.device-header h4');
        const statusSpan = deviceElement.querySelector('.device-status span');
        
        // Update device name
        if (deviceHeader) {
            const originalName = deviceHeader.getAttribute('data-original-name');
            
            // Store original name if not already stored
            if (!originalName) {
                deviceHeader.setAttribute('data-original-name', deviceHeader.textContent);
            }
            
            const fullName = originalName || deviceHeader.textContent;
            
            // Apply name shortening based on device count
            let displayName = fullName;
            
            if (deviceCount >= 5) {
                // Most compact - use abbreviations
                displayName = this.getShortName(fullName);
            }
            
            deviceHeader.textContent = displayName;
            
            // Check if text is actually truncated and apply fade effect only if needed
            this.checkTextTruncation(deviceHeader);
        }
        
        // Update status text
        if (statusSpan) {
            const originalStatus = statusSpan.getAttribute('data-original-status');
            
            // Store original status if not already stored
            if (!originalStatus) {
                statusSpan.setAttribute('data-original-status', statusSpan.textContent);
            }
            
            const fullStatus = originalStatus || statusSpan.textContent;
            
            // Apply status shortening based on grid columns
            let displayStatus = fullStatus;
            
            // Determine grid columns based on device count
            let gridColumns = 2; // Default 2 columns
            if (deviceCount > 6) {
                gridColumns = 3; // 3 columns for 7+ devices
            }
            
            // Apply status shortening based on grid columns
            if (gridColumns === 3) {
                // 3 columns - use short status
                displayStatus = this.getShortStatus(fullStatus);
            } else {
                // 2 columns - use full status
                displayStatus = fullStatus;
            }
            
            statusSpan.textContent = displayStatus;
        }
    }

    getShortName(name) {
        const shortNames = {
            // Living Room Devices
            'Телевизор': 'Телевизор',
            'Музыкальная система': 'Музыкальная',
            'Кондиционер': 'Кондиц.',
            'Умная розетка (спальня)': 'Умная розетка',
            'Зарядная станция': 'Зарядная',
            'Умный проектор': 'Умный проектор',
            'Игровая приставка': 'Игровая приставка',
            'Умный диммер': 'Умный диммер',
            'Умная колонка': 'Умная колонка',
            'Робот-пылесос': 'Робот-пылесос',
            'Умный пылесос': 'Умный пылесос',
            'Умная розетка': 'Умн. розетка',
            'Умная розетка 2': 'Умн. розетка 2',
            'Умная розетка 3': 'Умн. розетка 3',
            'Умная розетка 4': 'Умн. розетка 4',
            'Умная розетка 5': 'Умн. розетка 5',
            'Умная розетка 6': 'Умн. розетка 6',
            'Умная розетка 7': 'Умн. розетка 7',
            'Умная розетка 8': 'Умн. розетка 8',
            'Умная розетка 9': 'Умн. розетка 9',
            
            // Kitchen Devices
            'Холодильник': 'Холодильник',
            'Посудомоечная машина': 'Посудомойка',
            'Кофемашина': 'Кофемашина',
            'Микроволновка': 'Микроволновка',
            'Духовой шкаф': 'Духовой шкаф',
            'Варочная панель': 'Варочная панель',
            'Вытяжка': 'Вытяжка',
            'Умная розетка (ванная)': 'Умная розетка',
            'Умный холодильник': 'Умный холодильник',
            'Умная плита': 'Умная плита',
            'Умный чайник': 'Умный чайник',
            
            // Bedroom Devices
            'Умная розетка': 'Умная розетка',
            'Прикроватная лампа': 'Прикроватная',
            'Вентилятор': 'Вентилятор',
            'Увлажнитель': 'Увлажнитель',
            'Умный будильник': 'Умный будильник',
            'Беспроводная зарядка': 'Беспроводная зарядка',
            'Умные шторы': 'Умные шторы',
            'Ароматизатор': 'Ароматизатор',
            'Умный термометр': 'Умный термометр',
            'Умный будильник 2': 'Умный будильник 2',
            'Умная лампа': 'Умная лампа',
            
            // Bathroom Devices
            'Полотенцесушитель': 'Полотенцесушитель',
            'Фен': 'Фен',
            'Светильник': 'Светильник',
            'Умное зеркало': 'Умное зеркало',
            'Подогрев пола': 'Подогрев пола',
            'Водонагреватель': 'Водонагреватель',
            'Умный кран': 'Умный кран',
            'Умный душ': 'Умный душ',
            'Умная ванна': 'Умная ванна',
            'Умный туалет': 'Умный туалет'
        };
        
        let result = shortNames[name] || name;
        
        // Ensure minimum 6 characters for readability
        if (result.length < 6 && name.length >= 6) {
            result = name.substring(0, 6);
        }
        
        return result;
    }

    getShortStatus(status) {
        if (status === 'Включен' || status === 'Включена') return 'Вкл';
        if (status === 'Выключен' || status === 'Выключена') return 'Выкл';
        return status;
    }

    closeModal() {
        const modal = document.getElementById('sensors-modal');
        modal.style.display = 'none';
        document.body.style.overflow = 'auto';
    }

    closeChartsModal() {
        const modal = document.getElementById('charts-modal');
        modal.style.display = 'none';
        document.body.style.overflow = 'auto';
        
        // Уничтожаем график при закрытии модального окна
        this.destroyChart('sensor-chart');
    }

    toggleSmartDevice(deviceId) {
        const device = this.devices.smartDevices[deviceId];
        if (device) {
            device.on = !device.on;
            
            // Update UI
            this.updateSmartDeviceUI(deviceId);
            
            // Show notification
            const deviceName = this.getDeviceName(deviceId);
            const status = device.on ? 'включено' : 'выключено';
            this.showNotification(`${deviceName} ${status}`);
        }
    }

    updateSmartDeviceUI(deviceId) {
        const device = this.devices.smartDevices[deviceId];
        const button = document.querySelector(`[data-device="${deviceId}"]`);
        const deviceElement = button?.closest('.smart-device');
        const statusSpan = deviceElement?.querySelector('.device-status span');
        
        if (button && device && statusSpan) {
            if (device.on) {
                button.classList.add('active');
                statusSpan.setAttribute('data-original-status', 'Включен');
                statusSpan.textContent = 'Включен';
            } else {
                button.classList.remove('active');
                statusSpan.setAttribute('data-original-status', 'Выключен');
                statusSpan.textContent = 'Выключен';
            }
            
            // Update names and statuses based on current grid size
            this.updateDeviceNames(deviceElement, 3); // Default device count
            
            // Check text truncation after UI update
            const deviceHeader = deviceElement.querySelector('.device-header h4');
            if (deviceHeader) {
                this.checkTextTruncation(deviceHeader);
            }
        }
    }

    getDeviceName(deviceId) {
        const names = {
            // Living Room Devices
            'tv-living-room': 'Телевизор',
            'music-system': 'Музыкальная система',
            'ac-living-room': 'Кондиционер',
            'smart-plug-bedroom': 'Умная розетка (спальня)',
            'charging-station': 'Зарядная станция',
            'smart-projector': 'Умный проектор',
            'game-console': 'Игровая приставка',
            'smart-dimmer': 'Умный диммер',
            'smart-speaker': 'Умная колонка',
            'robot-vacuum': 'Робот-пылесос',
            'smart-vacuum': 'Умный пылесос',
            'smart-outlet-1': 'Умная розетка',
            'smart-outlet-2': 'Умная розетка 2',
            'smart-outlet-3': 'Умная розетка 3',
            'smart-outlet-4': 'Умная розетка 4',
            'smart-outlet-5': 'Умная розетка 5',
            'smart-outlet-6': 'Умная розетка 6',
            'smart-outlet-7': 'Умная розетка 7',
            'smart-outlet-8': 'Умная розетка 8',
            'smart-outlet-9': 'Умная розетка 9',
            
            // Kitchen Devices
            'refrigerator': 'Холодильник',
            'dishwasher': 'Посудомоечная машина',
            'coffee-machine': 'Кофемашина',
            'microwave': 'Микроволновка',
            'oven': 'Духовой шкаф',
            'stove': 'Варочная панель',
            'hood': 'Вытяжка',
            'smart-plug-bathroom': 'Умная розетка (ванная)',
            'smart-fridge': 'Умный холодильник',
            'smart-stove': 'Умная плита',
            'smart-kettle': 'Умный чайник',
            
            // Bedroom Devices
            'smart-outlet-bedroom': 'Умная розетка',
            'bedside-lamp': 'Прикроватная лампа',
            'bedroom-fan': 'Вентилятор',
            'bedroom-humidifier': 'Увлажнитель',
            'smart-alarm': 'Умный будильник',
            'wireless-charger': 'Беспроводная зарядка',
            'smart-blinds': 'Умные шторы',
            'air-freshener': 'Ароматизатор',
            'smart-thermometer': 'Умный термометр',
            'smart-alarm-2': 'Умный будильник 2',
            'smart-lamp': 'Умная лампа',
            
            // Bathroom Devices
            'towel-warmer': 'Полотенцесушитель',
            'smart-outlet-bathroom': 'Умная розетка',
            'hair-dryer': 'Фен',
            'bathroom-light': 'Светильник',
            'bathroom-ventilation': 'Вытяжка',
            'smart-mirror': 'Умное зеркало',
            'floor-heating': 'Подогрев пола',
            'water-heater': 'Водонагреватель',
            'smart-faucet': 'Умный кран',
            'smart-shower': 'Умный душ',
            'smart-bathtub': 'Умная ванна',
            'smart-toilet': 'Умный туалет'
        };
        return names[deviceId] || 'Устройство';
    }

    getDeviceTypeName(type) {
        if (!type) return 'Неизвестно';
        
        const typeNames = {
            'light': 'Лампочка',
            'switch': 'Выключатель',
            'outlet': 'Розетка',
            'sensor': 'Датчик',
            'camera': 'Камера',
            'thermostat': 'Термостат',
            'humidifier': 'Увлажнитель',
            'fan': 'Вентилятор',
            'lock': 'Замок',
            'door': 'Дверь',
            'window': 'Окно',
            'alarm': 'Сигнализация',
            'tv': 'Телевизор',
            'speaker': 'Колонка',
            'vacuum': 'Пылесос',
            'refrigerator': 'Холодильник',
            'dishwasher': 'Посудомоечная машина',
            'coffee_machine': 'Кофемашина',
            'microwave': 'Микроволновка',
            'oven': 'Духовка',
            'projector': 'Проектор',
            'console': 'Игровая приставка',
            'charger': 'Зарядное устройство',
            'dimmer': 'Диммер',
            'blinds': 'Шторы',
            'mirror': 'Зеркало',
            'heater': 'Обогреватель',
            'kettle': 'Чайник',
            'lamp': 'Лампа',
            'light': 'Светильник'
        };
        
        // Convert to lowercase for case-insensitive matching
        const lowerType = type.toLowerCase();
        return typeNames[lowerType] || type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();
    }

    getDeviceTypeIcon(type) {
        if (!type) return 'fas fa-question-circle';
        
        const typeIcons = {
            'light': 'fas fa-lightbulb',
            'switch': 'fas fa-toggle-on',
            'outlet': 'fas fa-plug',
            'sensor': 'fas fa-radar',
            'camera': 'fas fa-video',
            'thermostat': 'fas fa-thermometer-half',
            'humidifier': 'fas fa-tint',
            'fan': 'fas fa-fan',
            'lock': 'fas fa-lock',
            'door': 'fas fa-door-open',
            'window': 'fas fa-window-maximize',
            'alarm': 'fas fa-bell',
            'tv': 'fas fa-tv',
            'speaker': 'fas fa-volume-up',
            'vacuum': 'fas fa-broom',
            'refrigerator': 'fas fa-ice-cream',
            'dishwasher': 'fas fa-soap',
            'coffee_machine': 'fas fa-coffee',
            'microwave': 'fas fa-microchip',
            'oven': 'fas fa-fire',
            'projector': 'fas fa-projector',
            'console': 'fas fa-gamepad',
            'charger': 'fas fa-battery-full',
            'dimmer': 'fas fa-sliders-h',
            'blinds': 'fas fa-window-restore',
            'mirror': 'fas fa-mirror',
            'heater': 'fas fa-fire-alt',
            'kettle': 'fas fa-mug-hot',
            'lamp': 'fas fa-lightbulb',
            'light': 'fas fa-lightbulb'
        };
        
        const lowerType = type.toLowerCase();
        return typeIcons[lowerType] || 'fas fa-cube';
    }

    updateNetworkStats() {
        const onlineCount = this.networkDevices.filter(device => device.status === 'online').length;
        const offlineCount = this.networkDevices.filter(device => device.status === 'offline').length;
        
        const onlineElement = document.getElementById('online-devices');
        const offlineElement = document.getElementById('offline-devices');
        
        if (onlineElement) {
            onlineElement.textContent = onlineCount;
        }
        if (offlineElement) {
            offlineElement.textContent = offlineCount;
        }
    }

    async showDevicesModal(status) {
        const modal = document.getElementById('devices-modal');
        const modalTitle = document.getElementById('devices-modal-title');
        const devicesList = document.getElementById('devices-list');
        
        if (!modal) {
            this.createDevicesModal();
            this.showDevicesModal(status);
            return;
        }
        
        // Set modal title based on status
        modalTitle.textContent = status === 'online' ? 'Онлайн устройства' : 'Оффлайн устройства';
        
        // Load devices from server
        let devices = [];
        if (window.connectionManager?.wsClient?.isConnected) {
            try {
                const message = {
                    type: 'get_devices_msg',
                    message: {
                        is_online: status === 'online'
                    }
                };
                
                const response = await window.connectionManager.wsClient.sendAndWait(message, 'get_devices_resp_msg');
                
                if (response && response.message && response.message.devices) {
                    devices = response.message.devices.map(device => ({
                        id: device.id,
                        name: device.name,
                        type: device.type,
                        status: status,
                        ip: device.address || '',
                        lastSeen: device.last_seen ? new Date(device.last_seen * 1000).toLocaleString('ru-RU') : null
                    }));
                }
            } catch (error) {
                console.error('Failed to load devices:', error);
                // Fallback to local devices
                devices = this.networkDevices.filter(device => device.status === status);
            }
        } else {
            // Fallback to local devices if not connected
            devices = this.networkDevices.filter(device => device.status === status);
        }
        
        // Clear and populate devices list
        devicesList.innerHTML = '';
        
        devices.forEach(device => {
            const deviceItem = document.createElement('div');
            deviceItem.className = `device-item ${status}-device`;
            deviceItem.dataset.deviceId = device.id;
            
            // Handle empty or null device names
            const displayName = device.name && device.name.trim() ? device.name : 'Новое устройство';
            const deviceType = device.type || '';
            const deviceTypeName = this.getDeviceTypeName(deviceType);
            const deviceTypeIcon = this.getDeviceTypeIcon(deviceType);
            
            deviceItem.innerHTML = `
                <div class="device-info">
                    <div class="device-name">${displayName}</div>
                    <div class="device-id">ID: ${device.id}</div>
                    <div class="device-details">
                        <div class="device-type">
                            <i class="${deviceTypeIcon}"></i>
                            <span>${deviceTypeName}</span>
                        </div>
                        ${status === 'online' ? 
                            `<div><i class="fas fa-network-wired"></i> ${device.ip}</div>` : 
                            `<div><i class="fas fa-clock"></i> ${device.lastSeen || 'Неизвестно'}</div>`
                        }
                    </div>
                </div>
                <div class="device-actions">
                    <button class="rename-device-btn" data-device-id="${device.id}" title="Переименовать устройство">
                        <i class="fas fa-edit"></i>
                    </button>
                        <button class="delete-device-btn" data-device-id="${device.id}" title="Удалить устройство">
                            <i class="fas fa-trash"></i>
                        </button>
                </div>
            `;
            
            devicesList.appendChild(deviceItem);
        });
        
        // Add event listeners for delete buttons
        devicesList.querySelectorAll('.delete-device-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const deviceId = btn.dataset.deviceId;
                this.deleteDevice(deviceId);
            });
        });

        // Add event listeners for rename buttons
        devicesList.querySelectorAll('.rename-device-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const deviceId = btn.dataset.deviceId;
                this.renameDevice(deviceId);
            });
        });
        
        // Show modal
        modal.style.display = 'block';
        document.body.style.overflow = 'hidden';
    }

    createDevicesModal() {
        // Create devices modal HTML
        const modalHTML = `
            <div class="modal" id="devices-modal">
                <div class="modal-content devices-modal-content">
                    <div class="modal-header">
                        <h3 id="devices-modal-title">Устройства</h3>
                        <button class="modal-close" id="devices-modal-close">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div class="devices-list" id="devices-list">
                            <!-- Список устройств будет заполнен JavaScript -->
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        
        // Add event listeners
        document.getElementById('devices-modal-close').addEventListener('click', () => {
            this.closeDevicesModal();
        });
        
        document.getElementById('devices-modal').addEventListener('click', (e) => {
            if (e.target.id === 'devices-modal') {
                this.closeDevicesModal();
            }
        });
    }

    closeDevicesModal() {
        const modal = document.getElementById('devices-modal');
        if (modal) {
            modal.style.display = 'none';
            document.body.style.overflow = 'auto';
        }
    }

    async deleteDevice(deviceId) {
        // Try to find device in current list or by deviceId
        let device = this.networkDevices.find(d => d.id === deviceId);
        
        // If not found, try to get from modal
        if (!device) {
            const deviceElement = document.querySelector(`[data-device-id="${deviceId}"]`);
            if (deviceElement) {
                const deviceNameElement = deviceElement.querySelector('.device-name');
                device = {
                    id: deviceId,
                    name: deviceNameElement ? deviceNameElement.textContent : 'Устройство'
                };
            }
        }
        
        if (!device) {
            console.error('Device not found:', deviceId);
            return;
        }
        
        // Show confirmation dialog
        const confirmed = confirm(`Вы уверены, что хотите удалить устройство "${device.name}"?`);
        
        if (confirmed) {
            // Send delete request to server
            if (window.connectionManager?.wsClient?.isConnected) {
                try {
                    const message = {
                        type: 'delete_device_msg',
                        message: {
                            device_id: deviceId
                        }
                    };
                    
                    const response = await window.connectionManager.wsClient.sendAndWait(message, 'response_status_msg');
                    
                    if (response && response.message && response.message.is_success) {
                        // Remove device from array if exists
            this.networkDevices = this.networkDevices.filter(d => d.id !== deviceId);
            
            // Update network stats
            this.updateNetworkStats();
            
                        // Show notification
            this.showNotification(`Устройство "${device.name}" удалено`);
            
                        // Refresh the modal to show updated list
                const modalTitle = document.getElementById('devices-modal-title');
                if (modalTitle) {
                    const status = modalTitle.textContent.includes('Онлайн') ? 'online' : 'offline';
                            await this.showDevicesModal(status);
                        }
                    } else {
                        const error = response?.message?.error || 'Неизвестная ошибка';
                        // Show error toast
                        if (window.toastSystem) {
                            window.toastSystem.error(`Не удалось удалить устройство: ${error}`);
                        } else {
                            alert(`Не удалось удалить устройство: ${error}`);
                        }
                    }
                } catch (error) {
                    console.error('Failed to delete device:', error);
                    // Show error toast
                    if (window.toastSystem) {
                        window.toastSystem.error('Не удалось удалить устройство. Проверьте подключение к серверу.');
                    } else {
                        alert('Не удалось удалить устройство. Проверьте подключение к серверу.');
                    }
                }
            } else {
                alert('Нет подключения к серверу.');
            }
        }
    }

    async renameDevice(deviceId) {
        // Try to find device in current list or by deviceId
        let device = this.networkDevices.find(d => d.id === deviceId);
        
        // If not found, try to get from modal
        if (!device) {
            const deviceElement = document.querySelector(`[data-device-id="${deviceId}"]`);
            if (deviceElement) {
                const deviceNameElement = deviceElement.querySelector('.device-name');
                const name = deviceNameElement ? deviceNameElement.textContent : '';
                device = {
                    id: deviceId,
                    name: name
                };
            }
        }
        
        if (!device) {
            console.error('Device not found:', deviceId);
            return;
        }

        const currentName = device.name && device.name.trim() ? device.name : 'Новое устройство';
        const newName = prompt(`Введите новое имя для устройства:`, currentName);
        
        if (newName !== null && newName.trim() !== '') {
            const trimmedName = newName.trim();
            
            // Send rename request to server
            if (window.connectionManager?.wsClient?.isConnected) {
                try {
                    const message = {
                        type: 'rename_device_msg',
                        message: {
                            device_id: deviceId,
                            new_name: trimmedName
                        }
                    };
                    
                    const response = await window.connectionManager.wsClient.sendAndWait(message, 'response_status_msg');
                    
                    if (response && response.message && response.message.is_success) {
                        // Update device name in local array if exists
                        const localDevice = this.networkDevices.find(d => d.id === deviceId);
                        if (localDevice) {
                            localDevice.name = trimmedName;
            }
            
            // Show notification
                        this.showNotification(`Устройство переименовано в "${trimmedName}"`);
                        
                        // Refresh the modal to show updated list
                        const modalTitle = document.getElementById('devices-modal-title');
                        if (modalTitle) {
                            const status = modalTitle.textContent.includes('Онлайн') ? 'online' : 'offline';
                            await this.showDevicesModal(status);
                        }
                    } else {
                        const error = response?.message?.error || 'Неизвестная ошибка';
                        // Show error toast
                        if (window.toastSystem) {
                            window.toastSystem.error(`Не удалось переименовать устройство: ${error}`);
                        } else {
                            alert(`Не удалось переименовать устройство: ${error}`);
                        }
                    }
                } catch (error) {
                    console.error('Failed to rename device:', error);
                    // Show error toast
                    if (window.toastSystem) {
                        window.toastSystem.error('Не удалось переименовать устройство. Проверьте подключение к серверу.');
                    } else {
                        alert('Не удалось переименовать устройство. Проверьте подключение к серверу.');
                    }
                }
            } else {
                alert('Нет подключения к серверу.');
            }
        }
    }

    updateTime() {
        // Update current time display if exists
        const timeElements = document.querySelectorAll('.current-time');
        const now = new Date();
        const timeString = now.toLocaleTimeString('ru-RU', { 
            hour: '2-digit', 
            minute: '2-digit',
            second: '2-digit'
        });
        
        timeElements.forEach(element => {
            element.textContent = timeString;
        });
    }

    checkTextTruncation(element) {
        // Remove any existing truncated class
        element.classList.remove('truncated');
        
        // Check if the text is actually overflowing
        if (element.scrollWidth > element.clientWidth) {
            element.classList.add('truncated');
        }
    }

    // Enable device controls
    enableDeviceControls(deviceCard) {
        // Enable all controls except toggle buttons
        const controls = deviceCard.querySelectorAll('input, button:not(.toggle-btn), .mode-btn, .color-option');
        controls.forEach(control => {
            control.disabled = false;
            control.style.pointerEvents = 'auto';
            control.style.opacity = '1';
        });
        
        // Enable sliders
        const sliders = deviceCard.querySelectorAll('input[type="range"]');
        sliders.forEach(slider => {
            slider.disabled = false;
            slider.style.opacity = '1';
        });
        
        // Enable mode buttons
        const modeButtons = deviceCard.querySelectorAll('.mode-btn');
        modeButtons.forEach(btn => {
            btn.disabled = false;
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
        });
    }

    // Disable device controls
    disableDeviceControls(deviceCard) {
        // Disable all controls except toggle buttons
        const controls = deviceCard.querySelectorAll('input, button:not(.toggle-btn), .mode-btn, .color-option');
        controls.forEach(control => {
            control.disabled = true;
            control.style.pointerEvents = 'none';
            control.style.opacity = '0.5';
        });
        
        // Disable sliders
        const sliders = deviceCard.querySelectorAll('input[type="range"]');
        sliders.forEach(slider => {
            slider.disabled = true;
            slider.style.opacity = '0.5';
        });
        
        // Disable mode buttons
        const modeButtons = deviceCard.querySelectorAll('.mode-btn');
        modeButtons.forEach(btn => {
            btn.disabled = true;
            btn.style.opacity = '0.5';
            btn.style.pointerEvents = 'none';
        });
    }

    // Toggle climate card on/off with control locking
    async toggleClimateCard(device) {
        const deviceCard = document.querySelector(`[data-device="${device}"]`);
        if (!deviceCard) return;

        // Toggle device state
        if (this.devices.climate[device]) {
            const wasOn = this.devices.climate[device].on;
            const isOn = !wasOn;

            // Special handling for thermostat
            if (device === 'thermostat') {
                if (isOn) {
                    // Turning on: restore previous mode
                    const previousMode = this.devices.climate[device].previousMode || 'auto';
                    const success = await this.sendThermostatModeMessage(previousMode);
                    
                    if (success) {
                        this.devices.climate[device].on = true;
                        this.devices.climate[device].mode = previousMode;
                        this.updateThermostatUI(deviceCard, true, previousMode);
                    } else {
                        // Revert toggle button on error
                        const toggleBtn = deviceCard.querySelector('.toggle-btn');
                        if (toggleBtn) {
                            toggleBtn.classList.add('off');
                        }
                        return;
                    }
                } else {
                    // Turning off: save current mode and send disabled mode (255)
                    const currentMode = this.devices.climate[device].mode || 'auto';
                    this.devices.climate[device].previousMode = currentMode;
                    
                    const success = await this.sendThermostatModeMessage(255);
                    
                    if (success) {
                        this.devices.climate[device].on = false;
                        this.updateThermostatUI(deviceCard, false, null);
                    } else {
                        // Revert toggle button on error
                        const toggleBtn = deviceCard.querySelector('.toggle-btn');
                        if (toggleBtn) {
                            toggleBtn.classList.remove('off');
                        }
                        return;
                    }
                }
            } else {
                // For other climate devices (humidifier, co2-sensor), just update local state
                this.devices.climate[device].on = isOn;
                this.updateClimateDeviceUI(deviceCard, isOn);
            }
        }
    }

    updateThermostatUI(deviceCard, isOn, mode) {
        const statusIndicator = deviceCard.querySelector('.status-indicator');
        const statusText = deviceCard.querySelector('.device-status span:last-child');
        const toggleBtn = deviceCard.querySelector('.toggle-btn');

        if (isOn) {
            statusIndicator.classList.remove('inactive');
            statusIndicator.classList.add('active');
            statusText.textContent = 'Активен';
            toggleBtn.classList.remove('off');
            deviceCard.classList.remove('device-disabled');
            this.enableDeviceControls(deviceCard);
            
            // Update mode button selection if mode is provided
            if (mode) {
                const modeButtons = deviceCard.querySelectorAll('.mode-btn');
                modeButtons.forEach(btn => {
                    btn.classList.remove('active');
                    if (btn.dataset.mode === mode) {
                        btn.classList.add('active');
                    }
                });
            }
        } else {
            statusIndicator.classList.remove('active');
            statusIndicator.classList.add('inactive');
            statusText.textContent = 'Неактивен';
            toggleBtn.classList.add('off');
            deviceCard.classList.add('device-disabled');
            this.disableDeviceControls(deviceCard);
        }
    }

    updateClimateDeviceUI(deviceCard, isOn) {
        const statusIndicator = deviceCard.querySelector('.status-indicator');
        const statusText = deviceCard.querySelector('.device-status span:last-child');
        const toggleBtn = deviceCard.querySelector('.toggle-btn');

        if (isOn) {
            statusIndicator.classList.remove('inactive');
            statusIndicator.classList.add('active');
            statusText.textContent = 'Активен';
            toggleBtn.classList.remove('off');
            deviceCard.classList.remove('device-disabled');
            this.enableDeviceControls(deviceCard);
        } else {
            statusIndicator.classList.remove('active');
            statusIndicator.classList.add('inactive');
            statusText.textContent = 'Неактивен';
            toggleBtn.classList.add('off');
            deviceCard.classList.add('device-disabled');
            this.disableDeviceControls(deviceCard);
        }
    }

    // Методы для работы с графиками
    showSensorChart(type, sensor) {
        if (!sensor) return;
        this.currentSensorType = type;
        this.currentSensorName = sensor.name;
        this.currentSensorLocation = sensor.location || '';
        this.currentSensorId = sensor.id || null;
        
        // Устанавливаем заголовок модального окна
        const modalTitle = document.getElementById('charts-modal-title');
        const locationSuffix = sensor.location ? ` (${sensor.location})` : '';
        modalTitle.textContent = `График ${this.getSensorTypeTitle(type)} - ${sensor.name}${locationSuffix}`;
        
        // Показываем модальное окно
        const modal = document.getElementById('charts-modal');
        modal.style.display = 'block';
        document.body.style.overflow = 'hidden';
        
        // Загружаем данные и создаем график
        this.loadChartData();
    }

    getSensorTypeTitle(type) {
        const titles = {
            temperature: 'температуры',
            humidity: 'влажности',
            co2: 'CO₂'
        };
        return titles[type] || 'датчика';
    }

    async loadChartData() {
        if (!this.currentSensorType || !this.currentSensorId) {
            console.warn('Sensor chart requested without selected sensor');
            return;
        }

        const timeframe = document.getElementById('chart-timeframe').value;
        const granularity = document.getElementById('chart-granularity').value;
        
        try {
            // Показываем индикатор загрузки
            this.showChartLoading();
            
            let chartData;
            try {
                const response = await this.fetchSensorMetrics({
                    sensorType: this.currentSensorType,
                    deviceId: this.currentSensorId,
                    timeframe,
                    granularity
                });

                chartData = this.transformMetricsToChartData(response, this.currentSensorType, this.currentSensorId);
            } catch (error) {
                chartData = null;
            }

            if (!chartData || !chartData.points || chartData.points.length === 0) {
                console.warn('Metrics data unavailable, falling back to generated data');
                const fallback = await this.generateHistoricalData(
                this.currentSensorType, 
                timeframe, 
                granularity
            );

                const fallbackPoints = fallback.data.map(point => {
                    if (typeof point === 'object' && point !== null && 'x' in point && 'y' in point) {
                        return { x: point.x, y: point.y };
                    }
                    if (Array.isArray(point) && point.length >= 2) {
                        return { x: point[0], y: point[1] };
                    }
                    if (typeof point === 'number') {
                        return { x: Date.now(), y: point };
                    }
                    return null;
                }).filter(Boolean);

                chartData = {
                    type: fallback.type,
                    points: fallbackPoints,
                    values: fallbackPoints.map(point => point.y),
                    labels: fallbackPoints.map(point => point.x)
                };
            }
            
            // Создаем график
            this.createChart(chartData);
            
            // Обновляем статистику
            this.updateChartStats(chartData);
            
        } catch (error) {
            console.error('Ошибка загрузки данных графика:', error);
            this.showChartError();
        }
    }

    showChartLoading() {
        const chartContainer = document.querySelector('#charts-modal .chart-container');
        if (!chartContainer) return;

        chartContainer.innerHTML = `
            <div class="chart-loading-overlay" style="display: flex; align-items: center; justify-content: center; height: 100%; color: var(--text-secondary);">
                <i class="fas fa-spinner fa-spin" style="margin-right: 10px;"></i>
                Загрузка данных...
            </div>
            <canvas id="sensor-chart"></canvas>
        `;
    }

    showChartError() {
        const chartContainer = document.querySelector('.chart-container');
        chartContainer.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: center; height: 100%; color: #f44336;">
                <i class="fas fa-exclamation-triangle" style="margin-right: 10px;"></i>
                Ошибка загрузки данных
            </div>
        `;
    }

    async generateHistoricalData(type, timeframe, granularity, startDate = null, endDate = null) {
        // Имитируем задержку API
        await new Promise(resolve => setTimeout(resolve, 300));
        
        const now = new Date();
        const end = endDate || now;
        const start = startDate || new Date(end.getTime() - this.getTimeframeDuration(timeframe));
        
        const interval = this.getGranularityDuration(granularity);
        const points = Math.floor((end.getTime() - start.getTime()) / interval);
        
        const data = [];
        
        // Базовые значения для разных типов датчиков
        const baseValues = {
            temperature: 22,
            humidity: 45,
            co2: 420
        };
        
        const baseValue = baseValues[type];
        
        for (let i = 0; i <= points; i++) {
            const timestamp = new Date(start.getTime() + (i * interval));
            
            // Генерируем реалистичные данные с трендами и шумом
            let value = baseValue;
            
            // Добавляем суточный цикл для температуры
            if (type === 'temperature') {
                const hour = timestamp.getHours();
                const dailyCycle = Math.sin((hour - 6) * Math.PI / 12) * 3; // ±3°C цикл
                value += dailyCycle;
                
                // Добавляем недельный цикл (слегка прохладнее в выходные)
                const dayOfWeek = timestamp.getDay();
                if (dayOfWeek === 0 || dayOfWeek === 6) { // Выходные
                    value -= 0.5;
                }
            }
            
            // Добавляем случайный шум
            const noise = (Math.random() - 0.5) * (type === 'co2' ? 20 : (type === 'humidity' ? 5 : 2));
            value += noise;
            
            // Добавляем небольшой тренд
            const trend = (Math.random() - 0.5) * 0.1;
            value += trend * i;
            
            // Ограничиваем значения в разумных пределах
            if (type === 'temperature') {
                value = Math.max(16, Math.min(30, value));
            } else if (type === 'humidity') {
                value = Math.max(20, Math.min(80, value));
            } else if (type === 'co2') {
                value = Math.max(300, Math.min(1500, value));
            }
            
            data.push({
                x: timestamp.getTime(),
                y: Math.round(value * 10) / 10
            });
        }
        
        return {
            data,
            type,
            timeframe,
            granularity,
            startDate: start.getTime(),
            endDate: end.getTime()
        };
    }

    getTimeframeDuration(timeframe) {
        const timeframes = {
            '3hours': 3 * 60 * 60 * 1000,
            '6hours': 6 * 60 * 60 * 1000,
            '12hours': 12 * 60 * 60 * 1000,
            '1day': 24 * 60 * 60 * 1000,
            '3days': 3 * 24 * 60 * 60 * 1000,
            '1week': 7 * 24 * 60 * 60 * 1000,
            '1month': 30 * 24 * 60 * 60 * 1000
        };
        return timeframes[timeframe] || timeframes['1week'];
    }

    getGranularityDuration(granularity) {
        const granularities = {
            '1min': 1 * 60 * 1000,
            '5min': 5 * 60 * 1000,
            '15min': 15 * 60 * 1000,
            '30min': 30 * 60 * 1000,
            '1hour': 60 * 60 * 1000,
            '6hours': 6 * 60 * 60 * 1000,
            '1day': 24 * 60 * 60 * 1000
        };
        return granularities[granularity] || granularities['15min'];
    }

    getOptimalGranularity(timeSpan) {
        // Определяем оптимальную детализацию на основе временного диапазона
        if (timeSpan < 2 * 60 * 60 * 1000) { // Менее 2 часов
            return '1min';
        } else if (timeSpan < 6 * 60 * 60 * 1000) { // Менее 6 часов
            return '5min';
        } else if (timeSpan < 12 * 60 * 60 * 1000) { // Менее 12 часов
            return '15min';
        } else if (timeSpan < 3 * 24 * 60 * 60 * 1000) { // Менее 3 дней
            return '30min';
        } else if (timeSpan < 7 * 24 * 60 * 60 * 1000) { // Менее недели
            return '1hour';
        } else if (timeSpan < 30 * 24 * 60 * 60 * 1000) { // Менее месяца
            return '6hours';
        } else {
            return '1day'; // Для месяца и более
        }
    }

    createChart(chartData) {
        // Настройки цветов в зависимости от типа датчика
        const colors = {
            temperature: {
                border: 'rgb(255, 99, 132)',
                background: 'rgba(255, 99, 132, 0.1)'
            },
            humidity: {
                border: 'rgb(54, 162, 235)',
                background: 'rgba(54, 162, 235, 0.1)'
            },
            co2: {
                border: 'rgb(255, 205, 86)',
                background: 'rgba(255, 205, 86, 0.1)'
            }
        };
        
        const color = colors[chartData.type] || colors.temperature;
        
        const datasetData = chartData.points || chartData.data || [];
        const labels = chartData.labels || datasetData.map(point => (typeof point === 'object' && point !== null) ? point.x : point);
        const datasetValues = chartData.values || datasetData.map(point => (typeof point === 'object' && point !== null && 'y' in point) ? point.y : point);
        const missingSegments = this.getMissingDataSegments(datasetValues);
        
        // Сохраняем исходные данные для динамического обновления
        this.fullChartData = {
            ...chartData,
            points: datasetData,
            values: datasetValues,
            labels
        };
        
        const universalChartData = {
                labels,
                datasets: [{
                    label: this.getSensorTypeTitle(chartData.type),
                    data: datasetData.map(point => {
                        if (typeof point === 'number') {
                            return point;
                        }
                        if (point && typeof point === 'object' && 'x' in point && 'y' in point) {
                            return { x: point.x, y: point.y };
                        }
                        return null;
                    }).filter(Boolean),
                    borderColor: color.border,
                    backgroundColor: color.background,
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 2,
                    pointHoverRadius: 5,
                    pointBackgroundColor: color.border,
                    pointBorderColor: color.border
                }]
        };

        const options = {
            showLegend: true,
            yAxisTitle: this.getYAxisLabel(chartData.type),
            xAxisTitle: 'Время',
            beginAtZero: false,
            chartOptions: {
                scales: {
                    x: {
                        type: 'time',
                        display: true,
                        title: {
                            display: true,
                            text: 'Время',
                            color: 'var(--text-primary)'
                        },
                        ticks: {
                            color: 'var(--text-secondary)',
                            maxTicksLimit: 15,
                            source: 'auto'
                        },
                        grid: {
                            color: 'var(--border-color)',
                            drawBorder: false
                        },
                        time: {
                            displayFormats: {
                                minute: 'HH:mm',
                                hour: 'HH:mm',
                                day: 'MMM dd'
                            }
                        }
                    },
                    y: {
                        display: true,
                        title: {
                            display: true,
                            text: this.getYAxisLabel(chartData.type),
                            color: 'var(--text-primary)'
                        },
                        ticks: {
                            color: 'var(--text-secondary)'
                        },
                        grid: {
                            color: 'var(--border-color)',
                            drawBorder: false
                        }
                    }
                },
                interaction: {
                    mode: 'nearest',
                    axis: 'x',
                    intersect: false
                },
                animation: {
                    duration: 1000,
                    easing: 'easeInOutQuart'
                },
                plugins: {
                    zoom: {
                        pan: {
                            enabled: true,
                            mode: 'x',
                            modifierKey: 'ctrl'
                        },
                        zoom: {
                            wheel: {
                                enabled: true,
                                modifierKey: 'ctrl'
                            },
                            pinch: {
                                enabled: true
                            },
                            mode: 'x',
                            onZoom: ({chart}) => {
                                this.handleZoomChange(chart);
                            }
                        },
                        limits: {
                            x: {
                                min: 'original',
                                max: 'original'
                            }
                        }
                    }
                }
            }
        };
        options.missingSegments = {
            segments: missingSegments,
            labels,
            datasetData
        };
        
        this.currentChart = this.createUniversalChart('sensor-chart', universalChartData, options);
    }

    getYAxisLabel(type) {
        const labels = {
            temperature: 'Температура (°C)',
            humidity: 'Влажность (%)',
            co2: 'CO₂ (ppm)'
        };
        return labels[type] || 'Значение';
    }

    updateChartStats(chartData) {
        const dataValues = Array.isArray(chartData?.values)
            ? chartData.values
            : Array.isArray(chartData?.points)
                ? chartData.points
                    .map(point => {
                        if (typeof point === 'number') return point;
                        if (point && typeof point === 'object' && 'y' in point) return point.y;
                        if (Array.isArray(point) && point.length) return point[1];
                        return null;
                    })
                    .filter(value => Number.isFinite(value))
                : Array.isArray(chartData?.data)
                    ? chartData.data
                    : [];

        const stats = this.calculateStats(dataValues);
        const statsContainer = document.getElementById('chart-stats');
        
        const units = {
            temperature: '°C',
            humidity: '%',
            co2: 'ppm'
        };
        
        const unit = units[chartData.type] || '';
        
        statsContainer.innerHTML = `
            <div class="chart-stat-item">
                <div class="chart-stat-value">${stats.min}${unit}</div>
                <div class="chart-stat-label">Минимум</div>
            </div>
            <div class="chart-stat-item">
                <div class="chart-stat-value">${stats.max}${unit}</div>
                <div class="chart-stat-label">Максимум</div>
            </div>
            <div class="chart-stat-item">
                <div class="chart-stat-value">${stats.avg}${unit}</div>
                <div class="chart-stat-label">Среднее</div>
            </div>
            <div class="chart-stat-item">
                <div class="chart-stat-value">${stats.current}${unit}</div>
                <div class="chart-stat-label">Текущее</div>
            </div>
        `;
    }

    calculateStats(data) {
        if (!Array.isArray(data) || data.length === 0) {
            return {
                min: 0,
                max: 0,
                avg: 0,
                current: 0
            };
        }

        const numericData = data
            .map(value => Number(value))
            .filter(value => Number.isFinite(value) && value !== 0);

        if (numericData.length === 0) {
            return {
                min: 0,
                max: 0,
                avg: 0,
                current: 0
            };
        }

        const min = Math.min(...numericData);
        const max = Math.max(...numericData);
        const avg = numericData.reduce((a, b) => a + b, 0) / numericData.length;

        let current = 0;
        for (let i = data.length - 1; i >= 0; i--) {
            const numericValue = Number(data[i]);
            if (Number.isFinite(numericValue) && numericValue !== 0) {
                current = numericValue;
                break;
            }
        }
        
        return {
            min: Math.round(min * 10) / 10,
            max: Math.round(max * 10) / 10,
            avg: Math.round(avg * 10) / 10,
            current: Math.round(current * 10) / 10
        };
    }

    getMissingDataSegments(values) {
        if (!Array.isArray(values) || !values.length) {
            return [];
        }

        const segments = [];
        let startIndex = null;

        values.forEach((rawValue, index) => {
            const numericValue = Number(rawValue);
            const isMissing = Number.isFinite(numericValue) ? numericValue === 0 : rawValue === 0;

            if (isMissing) {
                if (startIndex === null) {
                    startIndex = index;
                }
            } else if (startIndex !== null) {
                segments.push({
                    startIndex,
                    endIndex: index - 1
                });
                startIndex = null;
            }
        });

        if (startIndex !== null) {
            segments.push({
                startIndex,
                endIndex: values.length - 1
            });
        }

        return segments;
    }

    updateChart() {
        if (this.currentSensorType) {
            this.loadChartData();
        }
    }

    refreshChart() {
        if (this.currentSensorType) {
            this.loadChartData();
        }
    }

    resetChartZoom() {
        if (this.currentChart) {
            this.currentChart.resetZoom();
        }
    }

    async handleZoomChange(chart) {
        if (!chart || !chart.scales.x) return;
        
        const xScale = chart.scales.x;
        const startTime = xScale.min;
        const endTime = xScale.max;
        const timeSpan = endTime - startTime;
        
        // Определяем оптимальную детализацию для текущего масштаба
        const optimalGranularity = this.getOptimalGranularity(timeSpan);
        
        // Обновляем селект детализации
        const granularitySelect = document.getElementById('chart-granularity');
        if (granularitySelect && granularitySelect.value !== optimalGranularity) {
            granularitySelect.value = optimalGranularity;
            
            // Загружаем новые данные с оптимальной детализацией
            await this.loadZoomedData(startTime, endTime, optimalGranularity);
        }
    }

    async loadZoomedData(startTime, endTime, granularity) {
        try {
            if (!this.fullChartData?.points || !Array.isArray(this.fullChartData.points)) {
                return;
            }

            const filteredPoints = this.fullChartData.points.filter(point => {
                if (!point || typeof point !== 'object') return false;
                return point.x >= startTime && point.x <= endTime;
            });

            if (!this.currentChart || filteredPoints.length === 0) {
                return;
            }

            this.currentChart.data.datasets[0].data = filteredPoints;
            this.currentChart.update('none');

            this.updateChartStats({
                type: this.currentSensorType,
                values: filteredPoints.map(point => point.y)
            });

        } catch (error) {
            console.error('Ошибка обработки данных зума:', error);
        }
    }

    // Energy charts methods
    initEnergyCharts() {
        // Initialize energy page chart
        this.initEnergyPageChart();
        
        // Add event listeners for energy chart items
        document.addEventListener('click', (e) => {
            if (e.target.closest('.clickable-energy')) {
                const energyItem = e.target.closest('.clickable-energy');
                const type = energyItem.getAttribute('data-type');
                console.log('Energy item clicked:', type);
                this.openEnergyChart(type);
            }
        });

        // Energy modal close handlers
        const energyModalClose = document.getElementById('energy-charts-modal-close');
        if (energyModalClose) {
            energyModalClose.addEventListener('click', () => {
                this.closeEnergyModal();
            });
        }

        const energyModal = document.getElementById('energy-charts-modal');
        if (energyModal) {
            energyModal.addEventListener('click', (e) => {
                if (e.target.id === 'energy-charts-modal') {
                    this.closeEnergyModal();
                }
            });
        }
    }

    initEnergyPageChart() {
        // Generate sample energy consumption data
        const data = this.generateEnergyData('1week');
        
        const chartData = {
            labels: data.labels,
            datasets: [{
                label: 'Потребление (kW)',
                data: data.values,
                borderColor: '#667eea',
                backgroundColor: 'rgba(102, 126, 234, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4
            }]
        };

        const options = {
            showLegend: false,
            yAxisTitle: 'Потребление (kW)',
            xAxisTitle: 'Время'
        };
        
        this.energyPageChart = this.createUniversalChart('energy-page-chart', chartData, options);

        // Add refresh functionality
        const refreshBtn = document.getElementById('refresh-energy-page-chart');
        const timeframeSelect = document.getElementById('energy-page-timeframe');
        
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                this.refreshEnergyPageChart();
            });
        }

        if (timeframeSelect) {
            timeframeSelect.addEventListener('change', () => {
                this.refreshEnergyPageChart();
            });
        }
    }

    generateEnergyData(timeframe) {
        const now = new Date();
        let labels = [];
        let values = [];
        let interval, count;

        switch (timeframe) {
            case '1day':
                interval = 60 * 60 * 1000; // 1 hour
                count = 24;
                break;
            case '3days':
                interval = 4 * 60 * 60 * 1000; // 4 hours
                count = 18;
                break;
            case '1week':
                interval = 24 * 60 * 60 * 1000; // 1 day
                count = 7;
                break;
            default:
                interval = 24 * 60 * 60 * 1000;
                count = 7;
        }

        for (let i = count - 1; i >= 0; i--) {
            const time = new Date(now.getTime() - (i * interval));
            
            if (timeframe === '1day') {
                labels.push(time.getHours() + ':00');
            } else if (timeframe === '3days') {
                labels.push(time.toLocaleDateString('ru-RU', { month: 'short', day: 'numeric', hour: '2-digit' }));
            } else {
                labels.push(time.toLocaleDateString('ru-RU', { month: 'short', day: 'numeric' }));
            }
            
            // Generate realistic energy consumption data
            const baseConsumption = 1.2;
            const variation = (Math.random() - 0.5) * 0.8;
            const timeVariation = Math.sin((i / count) * Math.PI * 2) * 0.3;
            values.push(Math.max(0, baseConsumption + variation + timeVariation));
        }

        return { labels, values };
    }

    refreshEnergyPageChart() {
        const timeframe = document.getElementById('energy-page-timeframe')?.value || '1week';
        const data = this.generateEnergyData(timeframe);
        
        const chartData = {
            labels: data.labels,
            datasets: [{
                label: 'Потребление (kW)',
                data: data.values,
                borderColor: '#667eea',
                backgroundColor: 'rgba(102, 126, 234, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4
            }]
        };
        
        this.updateChart('energy-page-chart', chartData);
    }

    openEnergyChart(type) {
        console.log('openEnergyChart called with type:', type);
        const modal = document.getElementById('energy-charts-modal');
        const title = document.getElementById('energy-charts-modal-title');
        
        if (modal && title) {
            const typeNames = {
                'current': 'Текущее потребление',
                'daily': 'Потребление за день',
                'monthly': 'Потребление за месяц'
            };
            
            title.textContent = `График ${typeNames[type] || 'потребления энергии'}`;
            modal.style.display = 'block';
            
            // Initialize chart if not already done
            setTimeout(() => {
                this.initEnergyModalChart(type);
            }, 100);
        }
    }

    initEnergyModalChart(type) {
        const data = this.generateEnergyData('1week');
        
        const chartData = {
            labels: data.labels,
            datasets: [{
                label: 'Потребление (kW)',
                data: data.values,
                borderColor: '#667eea',
                backgroundColor: 'rgba(102, 126, 234, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4
            }]
        };

        const options = {
            showLegend: false,
            yAxisTitle: 'Потребление (kW)',
            xAxisTitle: 'Время'
        };
        
        this.energyModalChart = this.createUniversalChart('energy-chart', chartData, options);
    }
}


// Add some utility functions for future enhancements
window.SmartHomeUtils = {
    // Format temperature
    formatTemperature: (temp) => `${temp}°C`,
    
    // Format energy consumption
    formatEnergy: (energy) => `${energy} kW`,
    
    // Format time
    formatTime: (date) => date.toLocaleTimeString('ru-RU'),
    
    // Generate random device data
    generateRandomData: () => ({
        temperature: Math.round((Math.random() * 10 + 18) * 10) / 10,
        humidity: Math.round(Math.random() * 30 + 30),
        energy: Math.round((Math.random() * 2 + 0.5) * 10) / 10
    })
};



// Notifications System Class
class NotificationsSystem {
    constructor() {
        this.notifications = [];
        this.currentFilter = 'all';
        this.loadNotifications();
        
        // Если страница уведомлений уже активна, сразу настраиваем обработчики
        setTimeout(() => {
            const notificationsPage = document.getElementById('notifications-page');
            const currentView = localStorage.getItem('currentView') || 'dashboard';
            
            console.log('Checking if notifications page should be initialized...');
            console.log('Current view from localStorage:', currentView);
            console.log('Notifications page element:', !!notificationsPage);
            
            if (currentView === 'notifications') {
                console.log('Notifications page should be active, setting up listeners...');
                this.setupNotificationsPageListeners();
            } else if (notificationsPage && notificationsPage.style.display !== 'none') {
                console.log('Notifications page is visible, setting up listeners...');
                this.setupNotificationsPageListeners();
            }
        }, 100);
    }

    loadNotifications() {
        // Don't load static notifications - use WebSocket data only
        this.notifications = [];
        console.log('loadNotifications: cleared static notifications, waiting for WebSocket data');
    }

    getFilteredNotifications() {
        switch (this.currentFilter) {
            case 'unread':
                return this.notifications.filter(n => !n.isViewed);
            case 'critical':
                return this.notifications.filter(n => n.severity <= 1);
            case 'warning':
                return this.notifications.filter(n => n.severity >= 2 && n.severity <= 3);
            case 'info':
                return this.notifications.filter(n => n.severity >= 4);
            default:
                return this.notifications;
        }
    }

    renderNotifications() {
        const container = document.getElementById('notifications-list');
        const filteredNotifications = this.getFilteredNotifications();

        if (filteredNotifications.length === 0) {
            container.innerHTML = `
                <div class="notification-empty">
                    <i class="fas fa-bell-slash"></i>
                    <h3>Нет уведомлений</h3>
                    <p>По выбранному фильтру уведомлений не найдено.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = filteredNotifications.map(notification => `
            <div class="notification-item ${!notification.isViewed ? 'unread' : ''} severity-${notification.severity}">
                <div class="notification-header">
                    <div class="notification-type">${notification.type}</div>
                    <div class="notification-time">${this.formatTime(notification.occurredAt)}</div>
                </div>
                <div class="notification-message">${notification.message}</div>
                ${notification.deviceId ? `<div class="notification-device">Устройство: ${notification.deviceId}</div>` : ''}
                <div class="notification-actions">
                    ${!notification.isViewed ? `<button class="btn-mark-read" data-timestamp="${notification.occurredAt}">Отметить как прочитанное</button>` : ''}
                    <button class="btn-dismiss" data-timestamp="${notification.occurredAt}">Скрыть</button>
                </div>
            </div>
        `).join('');
    }

    formatTime(timestamp) {
        const now = Date.now();
        const diff = now - timestamp;
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        const days = Math.floor(diff / 86400000);

        if (minutes < 1) return 'Только что';
        if (minutes < 60) return `${minutes} мин назад`;
        if (hours < 24) return `${hours} ч назад`;
        return `${days} дн назад`;
    }





    // Climate device toggle functionality
    toggleClimateDevice(toggleId, isEnabled) {
        const deviceMap = {
            'thermostat-toggle': 'thermostat',
            'humidity-toggle': 'humidifier',
            'co2-sensor-toggle': 'co2-sensor'
        };

        const deviceId = deviceMap[toggleId];
        if (!deviceId) return;

        // Find device card
        let deviceCard = document.querySelector(`[data-device="${deviceId}"]`);
        if (!deviceCard) {
            const climateView = document.getElementById('climate-view');
            if (climateView) {
                deviceCard = climateView.querySelector(`[data-device="${deviceId}"]`);
            }
        }
        
        if (deviceCard) {
            if (isEnabled) {
                deviceCard.classList.remove('hidden', 'device-disabled');
                deviceCard.style.display = 'block';
                if (window.dashboard && window.dashboard.enableDeviceControls) {
                    window.dashboard.enableDeviceControls(deviceCard);
                }
            } else {
                deviceCard.classList.add('hidden');
                deviceCard.style.display = 'none';
            }
        }

        // Update device state
        if (this.devices.climate[deviceId]) {
            this.devices.climate[deviceId].on = isEnabled;
        }

        // Show notification
        const deviceNames = {
            'thermostat': 'Термостат',
            'humidifier': 'Увлажнитель',
            'co2-sensor': 'Датчик CO₂'
        };
        
        const action = isEnabled ? 'включен' : 'выключен';
        this.showNotification(`${deviceNames[deviceId]} ${action}`);
    }


    
    setupNotificationsPageListeners() {
        console.log('Setting up notifications page listeners with event delegation');
        
        // Используем делегирование событий для всех кнопок на странице уведомлений
        const notificationsPage = document.getElementById('notifications-page');
        if (!notificationsPage) {
            console.error('Notifications page not found!');
            return;
        }
        
        // Удаляем старые обработчики, если они есть
        if (this.handleNotificationsPageClick) {
            notificationsPage.removeEventListener('click', this.handleNotificationsPageClick);
            console.log('Removed old event listener');
        }
        
        // Привязываем новый обработчик
        this.handleNotificationsPageClick = (e) => {
            const target = e.target;
            
            // Mark all as read button
            if (target.id === 'mark-all-read') {
                e.preventDefault();
                e.stopPropagation();
                console.log('>>> MARK ALL READ BUTTON CLICKED <<<');
                this.markAllAsRead();
                return;
            }
            
            // Refresh button
            if (target.id === 'refresh-notifications') {
                e.preventDefault();
                e.stopPropagation();
                console.log('Refresh notifications clicked');
                this.loadNotifications();
                return;
            }
            
            // Filter buttons
            if (target.classList.contains('filter-btn')) {
                e.preventDefault();
                e.stopPropagation();
                const filter = target.dataset.filter;
                console.log('Filter button clicked:', filter);
                this.setFilter(filter);
                return;
            }
            
            // Mark as read button inside notification
            if (target.classList.contains('btn-mark-read')) {
                e.preventDefault();
                e.stopPropagation();
                const timestamp = target.dataset.timestamp;
                console.log('Mark as read clicked for:', timestamp);
                if (timestamp) {
                    this.markAsRead(timestamp);
                }
                return;
            }
            
            // Dismiss button inside notification
            if (target.classList.contains('btn-dismiss')) {
                e.preventDefault();
                e.stopPropagation();
                const timestamp = target.dataset.timestamp;
                console.log('Dismiss clicked for:', timestamp);
                if (timestamp) {
                    this.dismissNotification(timestamp);
                }
                return;
            }
        };
        
        // Привязываем обработчик к странице уведомлений
        notificationsPage.addEventListener('click', this.handleNotificationsPageClick);
        
        console.log('Notifications page event listeners setup completed');
    }
    
    markAllAsRead() {
        console.log('=== MARK ALL AS READ CALLED ===');
        console.log('Before: notifications count:', this.notifications.length);
        
        // Отмечаем все уведомления как прочитанные
        for (let i = 0; i < this.notifications.length; i++) {
            this.notifications[i].isViewed = true;
        }
        
        console.log('All notifications marked as viewed');
        
        // Обновляем отображение
        this.renderNotifications();
        
        // Принудительно обновляем счетчик
        setTimeout(() => {
            this.updateNotificationCounter();
        }, 100);
        
        console.log('=== MARK ALL AS READ COMPLETED ===');
        
        // Дополнительная проверка - принудительное обновление счетчика
        this.forceUpdateCounter();
    }
    
    forceUpdateCounter() {
        // Принудительное обновление счетчика через прямое обращение к DOM
        console.log('Force updating counter...');
        
        const badge = document.getElementById('notification-badge');
        if (!badge) {
            console.error('Badge not found for force update!');
            return;
        }
        
        // Пересчитываем непрочитанные и находим самое важное
        let count = 0;
        let highestSeverity = 0;
        
        this.notifications.forEach(notification => {
            if (!notification.isViewed) {
                count++;
                if (highestSeverity === 0 || notification.severity < highestSeverity) {
                    highestSeverity = notification.severity;
                }
            }
        });
        
        console.log(`Force update: ${count} unread notifications, highest severity: ${highestSeverity}`);
        
        // Принудительно обновляем
        if (count > 0) {
            badge.textContent = count;
            badge.style.display = 'inline-block';
            badge.style.visibility = 'visible';
            badge.style.opacity = '1';
            
            // Подкрашиваем по severity
            badge.className = 'notification-badge';
            if (highestSeverity <= 1) {
                badge.style.backgroundColor = '#dc3545'; // Красный
            } else if (highestSeverity <= 2) {
                badge.style.backgroundColor = '#ffc107'; // Желтый
            } else if (highestSeverity <= 3) {
                badge.style.backgroundColor = '#17a2b8'; // Синий
            } else {
                badge.style.backgroundColor = '#6c757d'; // Серый
            }
        } else {
            badge.style.display = 'none';
            badge.style.visibility = 'hidden';
            badge.style.opacity = '0';
            badge.textContent = '0';
            badge.style.backgroundColor = '';
        }
        
        console.log('Force update completed');
    }
    
    setFilter(filter) {
        this.currentFilter = filter;
        this.renderNotifications();
        
        // Update filter button states
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-filter="${filter}"]`)?.classList.add('active');
    }
    
    markAsRead(timestamp) {
        const notification = this.notifications.find(n => n.occurredAt === parseInt(timestamp));
        if (notification) {
            notification.isViewed = true;
            this.renderNotifications();
            this.updateNotificationCounter();
            console.log('Notification marked as read:', notification.message);
        }
    }
    
    dismissNotification(timestamp) {
        this.notifications = this.notifications.filter(n => n.occurredAt !== parseInt(timestamp));
        this.renderNotifications();
        this.updateNotificationCounter();
        console.log('Notification dismissed:', timestamp);
    }
    
    updateNotificationCounter() {
        // Простая и надежная логика обновления счетчика
        const badge = document.getElementById('notification-badge');
        
        if (!badge) {
            console.error('Notification badge element not found!');
            return;
        }
        
        // Подсчитываем непрочитанные уведомления и находим самое важное
        let unreadCount = 0;
        let highestSeverity = 0;
        
        for (let i = 0; i < this.notifications.length; i++) {
            if (!this.notifications[i].isViewed) {
                unreadCount++;
                // Находим самое высокое severity (меньше число = важнее)
                if (highestSeverity === 0 || this.notifications[i].severity < highestSeverity) {
                    highestSeverity = this.notifications[i].severity;
                }
            }
        }
        
        console.log(`Updating counter: ${unreadCount} unread out of ${this.notifications.length} total, highest severity: ${highestSeverity}`);
        
        // Обновляем счетчик
        if (unreadCount > 0) {
            badge.textContent = unreadCount.toString();
            badge.style.display = 'inline-block';
            badge.style.visibility = 'visible';
            
            // Подкрашиваем по severity
            badge.className = 'notification-badge';
            if (highestSeverity <= 1) {
                badge.classList.add('severity-critical'); // Критическое
                badge.style.backgroundColor = '#dc3545'; // Красный
            } else if (highestSeverity <= 2) {
                badge.classList.add('severity-warning'); // Предупреждение
                badge.style.backgroundColor = '#ffc107'; // Желтый
            } else if (highestSeverity <= 3) {
                badge.classList.add('severity-info'); // Информационное
                badge.style.backgroundColor = '#17a2b8'; // Синий
            } else {
                badge.classList.add('severity-low'); // Низкий приоритет
                badge.style.backgroundColor = '#6c757d'; // Серый
            }
            
            console.log(`Badge updated: ${unreadCount} with severity ${highestSeverity}`);
        } else {
            badge.style.display = 'none';
            badge.style.visibility = 'hidden';
            badge.textContent = '0';
            badge.className = 'notification-badge';
            badge.style.backgroundColor = '';
            console.log('Badge hidden - all notifications read');
        }
    }
}

// Page Cache Manager
class PageCacheManager {
    constructor() {
        this.cache = new Map();
        this.cacheTimestamps = new Map();
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
        this.maxCacheSize = 10; // Maximum number of cached pages
    }

    // Check if page is cached and not expired
    isPageCached(pageId) {
        if (!this.cache.has(pageId)) {
            return false;
        }
        
        const timestamp = this.cacheTimestamps.get(pageId);
        const now = Date.now();
        
        // Check if cache is expired
        if (now - timestamp > this.cacheTimeout) {
            this.removePageFromCache(pageId);
            return false;
        }
        
        return true;
    }

    // Get cached page data
    getCachedPage(pageId) {
        if (this.isPageCached(pageId)) {
            return this.cache.get(pageId);
        }
        return null;
    }

    // Cache page data
    setCachedPage(pageId, data) {
        // Remove oldest cache if we exceed max size
        if (this.cache.size >= this.maxCacheSize) {
            const oldestKey = this.cache.keys().next().value;
            this.removePageFromCache(oldestKey);
        }
        
        this.cache.set(pageId, data);
        this.cacheTimestamps.set(pageId, Date.now());
        console.log(`Page ${pageId} cached at ${new Date().toLocaleTimeString()}`);
    }

    // Remove page from cache
    removePageFromCache(pageId) {
        this.cache.delete(pageId);
        this.cacheTimestamps.delete(pageId);
        console.log(`Page ${pageId} removed from cache`);
    }

    // Clear all cache
    clearCache() {
        this.cache.clear();
        this.cacheTimestamps.clear();
        console.log('All page cache cleared');
    }

    // Get cache statistics
    getCacheStats() {
        return {
            size: this.cache.size,
            maxSize: this.maxCacheSize,
            pages: Array.from(this.cache.keys()),
            timestamps: Object.fromEntries(this.cacheTimestamps)
        };
    }

    // Update cached page data
    updateCachedPage(pageId, newData) {
        if (this.cache.has(pageId)) {
            this.cache.set(pageId, newData);
            this.cacheTimestamps.set(pageId, Date.now());
            console.log(`Page ${pageId} cache updated`);
        }
    }

    // Alias for setCachedPage for compatibility
    cachePage(pageId, data) {
        this.setCachedPage(pageId, data);
    }
}

// Global page loading functions
window.showPageLoading = (message) => {
    if (window.connectionManager) {
        window.connectionManager.showPageLoading(message);
    }
};

window.hidePageLoading = () => {
    if (window.connectionManager) {
        window.connectionManager.hidePageLoading();
    }
};

// Global cache management functions
window.clearPageCache = () => {
    if (window.pageCacheManager) {
        window.pageCacheManager.clearCache();
    }
};

window.getCacheStats = () => {
    if (window.pageCacheManager) {
        return window.pageCacheManager.getCacheStats();
    }
    return null;
};

window.invalidatePageCache = (pageId) => {
    if (window.pageCacheManager) {
        window.pageCacheManager.removePageFromCache(pageId);
    }
};

// Add updatePageData method to SmartHomeDashboard prototype
if (typeof SmartHomeDashboard !== 'undefined') {
    SmartHomeDashboard.prototype.updatePageData = function(pageId, data) {
        console.log(`SmartHomeDashboard: Updating ${pageId} with data:`, data);
        
        // Use the WebSocket data handlers to process the data
        if (window.wsDataHandlers) {
            window.wsDataHandlers.processPageData(pageId, data);
        }
        
        // Additional UI updates if needed
        this.currentView = pageId;
    };

    SmartHomeDashboard.prototype.showPageError = function(view, errorMessage) {
        // Create or update error notification
        const errorContainer = document.querySelector('.page-error-container') || this.createErrorContainer();
        
        const pageNames = {
            dashboard: 'Дашборд',
            lights: 'Освещение',
            climate: 'Климат',
            security: 'Безопасность',
            energy: 'Энергия',
            notifications: 'Уведомления',
            automation: 'Автоматизация',
            weather: 'Погода'
        };
        
        const pageName = pageNames[view] || view;
        
        errorContainer.innerHTML = `
            <div class="page-error">
                <div class="error-icon">
                    <i class="fas fa-exclamation-triangle"></i>
                </div>
                <div class="error-content">
                    <h3>Ошибка загрузки страницы</h3>
                    <p>Не удалось загрузить данные для страницы "${pageName}"</p>
                    <p class="error-details">${errorMessage}</p>
                    <div class="error-actions">
                        <button class="retry-btn" onclick="window.dashboard.retryPageLoad('${view}')">
                            <i class="fas fa-redo"></i>
                            Повторить
                        </button>
                        <button class="dismiss-btn" onclick="this.closest('.page-error').style.display='none'">
                            <i class="fas fa-times"></i>
                            Закрыть
                        </button>
                    </div>
                </div>
            </div>
        `;
        
        errorContainer.style.display = 'block';
        
        // Auto-hide after 10 seconds
        setTimeout(() => {
            if (errorContainer.style.display !== 'none') {
                errorContainer.style.display = 'none';
            }
        }, 10000);
    };

    SmartHomeDashboard.prototype.createErrorContainer = function() {
        const container = document.createElement('div');
        container.className = 'page-error-container';
        container.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            z-index: 10000;
            max-width: 400px;
            display: none;
        `;
        
        document.body.appendChild(container);
        return container;
    };

    SmartHomeDashboard.prototype.retryPageLoad = async function(view) {
        if (!view) {
            console.warn('retryPageLoad called without view');
            return;
        }
 
        try {
            // Show page loading indicator
            window.showPageLoading('Загрузка данных...');
            
            // Load data from WebSocket
            if (window.connectionManager && window.connectionManager.wsClient && window.connectionManager.wsClient.isConnected) {
                const pageData = await window.connectionManager.wsClient.requestPage(view);
                console.log(`Received ${view} page data:`, pageData);
                
                // Update page with received data
                this.updatePageData(view, pageData.message);
                
                // Hide page loading indicator
                window.hidePageLoading();
            } else {
                // Fallback to local data
                this.loadPageFromCache(view);
            }
        } catch (error) {
            console.error(`Failed to load ${view} page:`, error);
            // Show error notification
            this.showPageError(view, error.message);
            // Hide page loading indicator
            window.hidePageLoading();
        }
    };
}

const initializeSmartHomeApp = () => {
    if (!window.pageCacheManager) {
        window.pageCacheManager = new PageCacheManager();
    }

    if (!window.wsDataHandlers) {
    window.wsDataHandlers = new WebSocketDataHandlers();
    }

    if (!window.connectionManager) {
        window.connectionManager = new ConnectionManager();
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeSmartHomeApp, { once: true });
} else {
    initializeSmartHomeApp();
}
