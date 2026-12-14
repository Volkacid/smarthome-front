// Задержка перед отправкой значения слайдера на сервер, мс
const SLIDER_DEBOUNCE_MS = 400;
const TEMPERATURE_DEBOUNCE_MS = 500;

// Страницы с текущими показаниями, которые обновляются, пока открыты
const POLLED_VIEWS = new Set(['dashboard', 'climate']);
const PAGE_POLL_INTERVAL_MS = 30000;

// Порог CO2 до первого ответа страницы климата — сервер по умолчанию отдаёт тот же
const CO2_DEFAULT_THRESHOLD_PPM = 800;
const CO2_ALERT_SHOWN_KEY = 'co2AlertShown';

// Паузы между попытками подключения; после последней повторяется она же
const RECONNECT_DELAYS_MS = [1000, 2000, 5000, 10000, 15000];
// Сколько ждать ответа на проверочный запрос, когда страница снова на экране
const CONNECTION_CHECK_TIMEOUT_MS = 4000;

// Заголовки страниц — единый источник для showPage() и switchView()
const PAGE_TITLES = {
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

class ConnectionManager {
    constructor() {
        this.wsClient = null;
        this.reconnectAttempts = 0;
        this.reconnectTimer = null;
        this.isConnected = false;
        this.isConnecting = false;
        this.connectStartedAt = 0;
        this.hiddenAt = 0;
        this.isCheckingConnection = false;
        // До первой загрузки данных состояние показывает экран загрузки, после — только значок в шапке
        this.isDataLoaded = false;
        this.loadingScreen = document.getElementById('loading-screen');
        this.appContainer = document.getElementById('app-container');
        this.connectionStatus = document.getElementById('connection-status');
        this.connectionText = document.getElementById('connection-text');
        this.pageLoading = document.getElementById('page-loading');
        
        this.loadingStates = {
            CONNECTING: 'connecting',
            WAITING: 'waiting', 
            LOADING: 'loading',
            ERROR: 'error'
        };
        
        this.init();
        this.applyTheme();
    }

    applyTheme() {
        const savedTheme = localStorage.getItem('theme') || 'light';
        document.documentElement.setAttribute('data-theme', savedTheme);
        console.log('Applied theme to loading screen:', savedTheme);
    }

    init() {
        this.setupEventListeners();
        this.startConnection();
    }

    setupEventListeners() {
        document.getElementById('retry-connection')?.addEventListener('click', () => this.reconnectNow());

        // iOS замораживает свёрнутую страницу: сокет умирает, но узнаём об этом не сразу,
        // а таймер повтора досиживает своё уже после разворачивания. Поэтому связь
        // проверяется, как только страница снова на экране или вернулась сеть
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.hiddenAt = Date.now();
            } else {
                this.checkConnection();
            }
        });
        window.addEventListener('pageshow', (e) => {
            if (e.persisted) this.checkConnection();
        });
        window.addEventListener('online', () => this.checkConnection());
    }

    // Новая попытка всегда заменяет предыдущую: старый клиент отвязывается молча
    async startConnection() {
        clearTimeout(this.reconnectTimer);
        this.wsClient?.disconnect();

        const client = new WebSocketClient();
        this.wsClient = client;
        this.isConnected = false;
        this.isConnecting = true;
        this.connectStartedAt = Date.now();

        if (this.isDataLoaded) {
            this.showConnectionStatus('connecting', 'Подключение...');
        } else {
            this.hideRetryButton();
            this.updateLoadingState(this.loadingStates.CONNECTING, 'Подключение к серверу', 'Установка соединения...', 0);
        }

        try {
            await client.connect();
            if (client === this.wsClient) this.onConnectionSuccess();
        } catch (error) {
            console.error('WebSocket connection failed:', error);
            if (client === this.wsClient) this.onConnectionError(`Ошибка подключения: ${error.message || error}`);
        } finally {
            if (client === this.wsClient) this.isConnecting = false;
        }
    }

    reconnectNow() {
        this.reconnectAttempts = 0;
        this.startConnection();
    }

    async checkConnection() {
        if (!this.isConnected) {
            // Попытка, начатая до сворачивания, на iOS может висеть до таймаута подключения
            const isStaleAttempt = this.connectStartedAt < this.hiddenAt;
            if (!this.isConnecting || isStaleAttempt) this.reconnectNow();
            return;
        }

        // Первая загрузка ещё идёт — её запрос сам покажет, жива ли связь
        if (!this.isDataLoaded || this.isCheckingConnection) return;

        // Сокет может числиться открытым, хотя связи давно нет. Проверяем делом:
        // запрос текущей страницы заодно обновит данные: пока вкладка была скрыта, опрос стоял
        this.isCheckingConnection = true;
        const client = this.wsClient;
        const isAlive = await window.dashboard.refreshPage(window.dashboard.currentView, CONNECTION_CHECK_TIMEOUT_MS);
        this.isCheckingConnection = false;

        if (!isAlive && client === this.wsClient) this.reconnectNow();
    }

    onConnectionSuccess() {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.showConnectionStatus('connected', 'Подключено');

        // Данные запрашиваются после join_msg — в handleJoinMessage
        if (!this.isDataLoaded) {
            this.updateLoadingState(this.loadingStates.WAITING, 'Ожидание данных', 'Получение данных с сервера...', 30);
        }
    }

    async requestInitialData() {
        const client = this.wsClient;
        const savedView = localStorage.getItem('currentView') || 'dashboard';
        this.updateLoadingState(this.loadingStates.LOADING, 'Загрузка данных', `Получение данных ${savedView}...`, 60);

        try {
            const pageData = await client.requestPage(savedView);
            if (client === this.wsClient) this.onDataLoaded(savedView, pageData);
        } catch (error) {
            console.error('Failed to load initial data:', error);
            // Разрыв соединения уже обработан в handleWebSocketDisconnection
            if (client === this.wsClient && client.isConnected) {
                this.onConnectionError('Ошибка загрузки данных');
            }
        }
    }

    // Дашборд создаётся один раз: переподключения его не пересоздают
    onDataLoaded(savedView, pageData) {
        this.isDataLoaded = true;

        window.dashboard = new SmartHomeDashboard();
        window.notificationsSystem = new NotificationsSystem();

        window.dashboard.showPage(savedView);
        window.dashboard.updatePageData(savedView, pageData?.message);
        window.dashboard.isInitializing = false;

        this.hideLoadingScreen();
    }

    onConnectionError(errorMessage) {
        this.isConnected = false;
        const delay = RECONNECT_DELAYS_MS[Math.min(this.reconnectAttempts, RECONNECT_DELAYS_MS.length - 1)];
        this.reconnectAttempts++;

        if (this.isDataLoaded) {
            // Приложение уже на экране — не перекрываем его, состояние видно в шапке
            this.showConnectionStatus('error', 'Нет связи');
        } else {
            this.updateLoadingState(this.loadingStates.ERROR, 'Ошибка подключения',
                `${errorMessage}. Повтор через ${delay / 1000} с`, 0);
            this.showRetryButton();
        }

        this.reconnectTimer = setTimeout(() => this.startConnection(), delay);
    }

    handleJoinMessage(data) {
        console.log('Handling join message:', data);
        
        if (data.current_user) {
            this.updateUserInfo(data.current_user);
        }
        
        if (data.weather) {
            this.updateWeatherInfo(data.weather);
        }
        
        if (data.unread_notifications !== undefined) {
            this.updateNotificationBadge(data.unread_notifications);
        }

        if (data.accent_color) {
            window.accentTheme.apply(data.accent_color);
        }

        if (this.isDataLoaded) {
            // Тихое переподключение: интерфейс остаётся как есть, обновляется только текущая страница
            window.dashboard.refreshPage(window.dashboard.currentView);
        } else {
            this.requestInitialData();
        }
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

    // Виджет погоды в шапке. Страницу погоды наполняет WebSocketDataHandlers —
    // трогать её элементы отсюда нельзя, иначе ломается вложенная разметка .weather-temp
    updateWeatherInfo(weather) {
        const widget = document.querySelector('.weather-widget');
        if (!widget) return;

        const tempEl = widget.querySelector('span');
        if (tempEl) {
            tempEl.textContent = `${weather.temp_current}°${weather.temp_unit}`;
        }

        const iconEl = widget.querySelector('.weather-svg');
        if (iconEl && window.wsDataHandlers) {
            const { src, label } = window.wsDataHandlers.getWeatherCondition(weather.weather_code, weather.is_day);
            iconEl.src = src;
            iconEl.alt = iconEl.title = label;
        }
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

        // Сюда приходят только разрывы текущего соединения: свои закрытия
        // WebSocketClient.disconnect() не сообщает, поэтому переподключаемся при любом коде
        this.onConnectionError('Соединение потеряно');
    }

    updateLoadingState(state, title, message, progress) {
        const loadingScreen = this.loadingScreen;
        const titleEl = document.getElementById('loading-title');
        const messageEl = document.getElementById('loading-message');
        const progressFill = document.getElementById('progress-fill');
        const progressText = document.getElementById('progress-text');
        
        loadingScreen.className = `loading-screen ${state}`;
        
        if (titleEl) titleEl.textContent = title;
        if (messageEl) messageEl.textContent = message;
        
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

        if (this.appContainer) {
            this.appContainer.style.opacity = '1';
            this.appContainer.style.visibility = 'visible';
        }

        this.hideRetryButton();
    }
}

class SmartHomeDashboard {
    constructor() {
        this.currentView = 'dashboard';
        this.currentTheme = this.getSystemTheme();
        this.sidebarCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
        this.isInitializing = true; // Flag to prevent duplicate loading during initialization
        this.currentSensorId = null;
        this.currentSensorType = null;
        this.currentSensorName = '';
        this.currentSensorLocation = '';
        // Идентификаторы созданных графиков — для корректной массовой очистки
        this.chartIds = new Set();
        // Последние реальные данные графика энергии (наполняются из energy_page_msg)
        this.lastEnergyChartData = null;
        // Подписки на DOM-события: снимаются при пересоздании дашборда
        this.boundListeners = [];
        // Отложенные отправки со слайдеров, ключ вида 'brightness:<roomId>'
        this.sliderTimers = new Map();
        this.pagePollTimer = null;
        // Растёт с каждой командой: ответ опроса, запрошенный до команды, уже устарел
        this.commandSeq = 0;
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
                'co2-sensor': { co2: 420, on: true, threshold: 900 }
            }
        };

        this.sensors = {
            temperature: [],
            humidity: [],
            co2: []
        };

        this.init();
    }

    init() {
        this.setupEventListeners();
        this.applyTheme();
        this.applySidebarState();
        this.updateTime();
        this.initializeDeviceGrid();
        this.initEnergyPageChart();
    }

    // Chart.js рисует на canvas и не понимает var(--...), поэтому
    // значения CSS-переменных резолвим здесь, в момент создания графика
    cssVar(name, fallback) {
        const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        return value || fallback;
    }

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

        const textPrimary = this.cssVar('--text-primary', '#1f2933');
        const textSecondary = this.cssVar('--text-secondary', '#66727f');
        const borderColor = this.cssVar('--border-color', 'rgba(127, 127, 127, 0.25)');
        const bgCard = this.cssVar('--bg-card', '#ffffff');

        const defaultOptions = {
            responsive: true,
            maintainAspectRatio: false,
            color: textSecondary,
            plugins: {
                legend: {
                    display: options.showLegend !== false,
                    position: 'top',
                    labels: {
                        color: textPrimary,
                        font: {
                            size: 12
                        }
                    }
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    backgroundColor: bgCard,
                    titleColor: textPrimary,
                    bodyColor: textPrimary,
                    borderColor: borderColor,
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
                    ticks: { color: textSecondary },
                    grid: {
                        color: borderColor
                    },
                    title: {
                        display: !!options.yAxisTitle,
                        text: options.yAxisTitle,
                        color: textPrimary
                    }
                },
                x: {
                    ticks: { color: textSecondary },
                    grid: {
                        color: borderColor
                    },
                    title: {
                        display: !!options.xAxisTitle,
                        text: options.xAxisTitle,
                        color: textPrimary
                    }
                }
            }
        };

        // Глубокое слияние: поверхностный spread затирал бы целиком scales и plugins
        const finalOptions = this.mergeChartOptions(defaultOptions, options.chartOptions);

        const chartConfig = {
            type: chartData.type || 'line',
            data: chartData,
            options: finalOptions
        };

        const missingDataPlugin = this.createMissingDataPlugin(canvasId, options.missingSegments);
        if (missingDataPlugin) {
            chartConfig.plugins = [missingDataPlugin];
        }

        const chart = new Chart(ctx, chartConfig);
        this.setChartInstance(canvasId, chart);

        return chart;
    }

    /**
     * Плагин Chart.js, затеняющий участки без данных.
     * @returns {object|null} null, если затенять нечего
     */
    createMissingDataPlugin(canvasId, missingInfo) {
        if (!missingInfo?.segments?.length) return null;

        const { segments, labels, datasetData } = missingInfo;

        // Значение по оси X для точки с данным индексом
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

        return {
            id: `missingDataShade_${canvasId}`,
            afterDatasetsDraw: (chartInstance) => {
                const { ctx, chartArea } = chartInstance;
                const xScale = chartInstance.scales.x;
                if (!chartArea || !xScale) return;

                const { top, bottom } = chartArea;
                const pixelAt = (index) => xScale.getPixelForValue(getLabelValue(index));
                const lastIndex = (labels?.length ?? datasetData.length) - 1;

                ctx.save();
                // Нейтральный серый читается и в светлой, и в тёмной теме
                ctx.fillStyle = 'rgba(127, 127, 127, 0.18)';

                segments.forEach(({ startIndex, endIndex }) => {
                    if (startIndex < 0 || endIndex < 0) return;

                    let startX = pixelAt(startIndex);
                    let endX;

                    if (endIndex < lastIndex) {
                        endX = pixelAt(endIndex + 1);
                    } else {
                        // Последний сегмент дотягиваем на ширину предыдущего шага
                        endX = pixelAt(endIndex);
                        const prevX = endIndex > 0 ? pixelAt(endIndex - 1) : endX - 10;
                        endX += Math.max(6, endX - prevX);
                    }

                    if (!Number.isFinite(startX) || !Number.isFinite(endX)) return;

                    if (endX < startX) {
                        [startX, endX] = [endX, startX];
                    }

                    ctx.fillRect(startX, top, Math.max(6, endX - startX), bottom - top);
                });

                ctx.restore();
            }
        };
    }

    getChartInstance(canvasId) {
        const chartKey = `${canvasId}_chart`;
        return this[chartKey] || null;
    }

    // Рекурсивное слияние настроек Chart.js (массивы заменяются целиком)
    mergeChartOptions(base, override) {
        if (!override) return base;

        const result = Array.isArray(base) ? base.slice() : Object.assign({}, base);

        Object.keys(override).forEach(key => {
            const value = override[key];
            const current = result[key];

            if (value && typeof value === 'object' && !Array.isArray(value) &&
                current && typeof current === 'object' && !Array.isArray(current)) {
                result[key] = this.mergeChartOptions(current, value);
            } else {
                result[key] = value;
            }
        });

        return result;
    }

    setChartInstance(canvasId, chart) {
        const chartKey = `${canvasId}_chart`;
        this[chartKey] = chart;
        if (chart) {
            this.chartIds.add(canvasId);
        }
    }

    destroyChart(canvasId) {
        const chart = this.getChartInstance(canvasId);
        if (chart) {
            chart.destroy();
            this.setChartInstance(canvasId, null);
        }
        this.chartIds.delete(canvasId);
    }

    // Уничтожаем именно те графики, которые реально создавались
    destroyAllCharts() {
        Array.from(this.chartIds).forEach(canvasId => {
            this.destroyChart(canvasId);
        });
        this.currentChart = null;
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

    // ---- Подписка на события -------------------------------------------------
    // Три делегирующих обработчика на document + точечные подписки на уникальные
    // узлы. Ссылки на обработчики сохраняются: SmartHomeDashboard пересоздаётся
    // при каждом переподключении, и без снятия старых подписки копились бы.

    setupEventListeners() {
        this.teardownEventListeners();

        this.on(document, 'click', this.handleDocumentClick.bind(this));
        this.on(document, 'change', this.handleDocumentChange.bind(this));
        this.on(document, 'input', this.handleDocumentInput.bind(this));

        this.bindStaticControls();

        this.on(window, 'resize', () => {
            setTimeout(() => {
                document.querySelectorAll('.smart-device .device-header h4').forEach(header => {
                    this.checkTextTruncation(header);
                });
            }, 100);
        });
    }

    on(target, type, handler, options) {
        if (!target) return;

        target.addEventListener(type, handler, options);
        this.boundListeners.push({ target, type, handler, options });
    }

    teardownEventListeners() {
        this.boundListeners.forEach(({ target, type, handler, options }) => {
            target.removeEventListener(type, handler, options);
        });
        this.boundListeners = [];
    }

    // Только уникальные узлы, которые не пересоздаются при обновлении данных.
    // Всё, что рисуется из данных сервера, обрабатывается делегированием.
    bindStaticControls() {
        this.on(document.querySelector('.sidebar-toggle'), 'click', () => {
            document.querySelector('.sidebar')?.classList.toggle('open');
        });
        this.on(document.getElementById('sidebar-toggle-btn'), 'click', () => this.toggleSidebar());
        this.on(document.getElementById('theme-toggle'), 'click', () => this.toggleTheme());
        this.on(document.querySelector('.weather-widget'), 'click', () => this.switchView('weather'));

        this.on(document.getElementById('modal-close'), 'click', () => this.closeModal());
        this.on(document.getElementById('sensors-modal'), 'click', (e) => {
            if (e.target.id === 'sensors-modal') this.closeModal();
        });
        this.on(document.getElementById('charts-modal-close'), 'click', () => this.closeChartsModal());
        this.on(document.getElementById('charts-modal'), 'click', (e) => {
            if (e.target.id === 'charts-modal') this.closeChartsModal();
        });
        this.on(document.getElementById('energy-charts-modal-close'), 'click', () => this.closeEnergyModal());
        this.on(document.getElementById('energy-charts-modal'), 'click', (e) => {
            if (e.target.id === 'energy-charts-modal') this.closeEnergyModal();
        });

        this.on(document.getElementById('refresh-chart'), 'click', () => this.reloadSensorChart());
        this.on(document.getElementById('reset-zoom'), 'click', () => this.resetChartZoom());
        this.on(document.getElementById('chart-timeframe'), 'change', () => this.reloadSensorChart());
        this.on(document.getElementById('chart-granularity'), 'change', () => this.reloadSensorChart());
        this.on(document.getElementById('refresh-energy-page-chart'), 'click', () => this.refreshEnergyPageChart());
        this.on(document.getElementById('energy-page-timeframe'), 'change', () => this.refreshEnergyPageChart());

        this.on(document.querySelector('.network-stat-item.online'), 'click',
            () => this.showDevicesModal('online'));
        this.on(document.querySelector('.network-stat-item.offline'), 'click',
            () => this.showDevicesModal('offline'));
    }

    // ---- Делегирование -------------------------------------------------------

    handleDocumentClick(e) {
        this.closeSidebarOnOutsideClick(e);

        const menuItem = e.target.closest('.menu-item');
        if (menuItem) {
            e.preventDefault();
            // На мобильном меню выезжает поверх страницы; на десктопе класс open ни на что не влияет
            document.querySelector('.sidebar')?.classList.remove('open');
            this.switchView(menuItem.dataset.view);
            return;
        }

        if (e.target.closest('#notifications-view')) {
            return void window.notificationsSystem?.handlePageClick(e);
        }

        const quickBtn = e.target.closest('.quick-btn');
        if (quickBtn) return this.handleQuickAction(quickBtn);

        const climateItem = e.target.closest('.clickable-climate');
        if (climateItem) return void this.showSensorsModal(climateItem.dataset.type);

        const energyItem = e.target.closest('.clickable-energy');
        if (energyItem) return void this.openEnergyChart(energyItem.dataset.type);

        const colorOption = e.target.closest('.color-option');
        if (colorOption) return void this.onColorOptionClick(colorOption);

        const effectBtn = e.target.closest('.effect-btn');
        if (effectBtn) return void this.onEffectButtonClick(effectBtn);

        // .automation-btn проверяется до .toggle-btn: у сгенерированных карточек
        // автоматизации на кнопке есть оба класса
        const automationBtn = e.target.closest('.automation-btn');
        if (automationBtn) return this.warnUnsupported('Управление автоматизацией');

        const toggleBtn = e.target.closest('.toggle-btn');
        if (toggleBtn) return void this.onToggleButtonClick(toggleBtn);

        const modeBtn = e.target.closest('.mode-btn');
        if (modeBtn) return void this.onModeButtonClick(modeBtn);
    }

    handleDocumentChange(e) {
        const el = e.target;
        if (!el.classList) return;

        if (el.classList.contains('color-input')) return void this.onColorInputChange(el);
        if (el.classList.contains('effect-select')) return void this.onEffectSelectChange(el);
        if (el.classList.contains('effect-speed-slider')) return this.onEffectSpeedCommit(el);
        if (el.classList.contains('brightness-slider')) return this.onBrightnessCommit(el);
        if (el.classList.contains('temperature-slider')) return this.onTemperatureCommit(el);
        if (el.classList.contains('humidity-slider') || el.classList.contains('threshold-slider')) {
            return this.onUnsupportedSliderCommit(el);
        }
    }

    handleDocumentInput(e) {
        const el = e.target;
        if (!el.classList) return;

        if (el.classList.contains('effect-speed-slider')) return this.onEffectSpeedInput(el);
        if (el.classList.contains('brightness-slider')) return this.onBrightnessInput(el);
        if (el.classList.contains('temperature-slider')) return this.onTemperatureInput(el);
        if (el.classList.contains('humidity-slider')) return this.updateHumidity(el.value);
        if (el.classList.contains('threshold-slider')) return this.updateCO2Threshold(el.value);
    }

    closeSidebarOnOutsideClick(e) {
        if (window.innerWidth > 768) return;

        const sidebar = document.querySelector('.sidebar');
        const toggle = document.querySelector('.sidebar-toggle');
        if (!sidebar || !toggle || !sidebar.classList.contains('open')) return;

        if (!sidebar.contains(e.target) && !toggle.contains(e.target)) {
            sidebar.classList.remove('open');
        }
    }

    // ---- Освещение -----------------------------------------------------------

    async onColorOptionClick(option) {
        const color = option.dataset.color;
        const roomId = this.getRoomIdFromElement(option);

        if (!roomId) {
            // Устаревшая ветка для карточек без room_id
            this.updateLightColor(this.getDeviceFromColorOption(option), color);
            this.updateColorSelection(option);
            return;
        }

        if (!await this.sendColorRoomMessage(roomId, color)) return;

        const lightCard = option.closest('.light-card');
        this.updateColorSelection(option);

        const colorInput = lightCard?.querySelector('.color-input');
        if (colorInput) colorInput.value = color;

        if (option.classList.contains('current')) {
            this.updateCurrentColorIndicator(lightCard, color);
        }
    }

    async onColorInputChange(input) {
        const color = input.value;
        const roomId = this.getRoomIdFromElement(input);

        if (!roomId) {
            this.updateLightColor(this.getDeviceFromColorInput(input), color);
            this.updateColorInputSelection(input);
            return;
        }

        if (!await this.sendColorRoomMessage(roomId, color)) return;

        const lightCard = input.closest('.light-card');
        this.updateColorInputSelection(input);

        lightCard?.querySelectorAll('.color-option').forEach(option => {
            option.classList.toggle('active', option.dataset.color === color);
        });

        this.setStoredPaletteColor(roomId, color);
        this.updateCurrentColorIndicator(lightCard, color);
    }

    async onEffectButtonClick(btn) {
        const effect = btn.dataset.effect;
        const roomId = this.getRoomIdFromElement(btn);

        if (!roomId) {
            this.updateLightEffect(this.getDeviceFromEffectButton(btn), effect);
            this.updateEffectSelection(btn);
            return;
        }

        const lightCard = btn.closest('.light-card');
        if (!await this.sendEffectRoomMessage(roomId, effect, this.getEffectSpeed(lightCard))) return;

        this.updateEffectSelection(btn);
        this.setEffectSpeedVisibility(lightCard, effect);

        const effectSelect = lightCard?.querySelector('.effect-select');
        if (effectSelect && BUTTON_EFFECTS.includes(effect)) {
            effectSelect.value = effectSelect.options[0]?.value || '';
        }
    }

    async onEffectSelectChange(select) {
        const effect = select.value;
        const roomId = select.dataset.roomId || this.getRoomIdFromElement(select);
        if (!roomId || !effect) return;

        const lightCard = select.closest('.light-card');
        if (!await this.sendEffectRoomMessage(roomId, effect, this.getEffectSpeed(lightCard))) return;

        this.setEffectSpeedVisibility(lightCard, effect);
        lightCard?.querySelectorAll('.effect-btn').forEach(btn => btn.classList.remove('active'));
    }

    getEffectSpeed(lightCard) {
        const speedSlider = lightCard?.querySelector('.effect-speed-slider');
        return speedSlider ? parseInt(speedSlider.value, 10) : 50;
    }

    setEffectSpeedVisibility(lightCard, effect) {
        const speedControl = lightCard?.querySelector('.effect-speed-control');
        if (speedControl) {
            speedControl.style.display = effect !== 'none' ? 'block' : 'none';
        }
    }

    // Текущий эффект комнаты: активная кнопка либо выбор в выпадающем списке
    getCurrentEffect(element) {
        const lightCard = element.closest('.light-card');

        const activeButton = lightCard?.querySelector('.effect-btn.active');
        if (activeButton) return activeButton.dataset.effect;

        return lightCard?.querySelector('.effect-select')?.value || 'none';
    }

    // ---- Устройства и режимы -------------------------------------------------

    async onToggleButtonClick(btn) {
        const lightCard = btn.closest('.light-card');
        if (lightCard?.dataset.roomId) {
            await this.toggleRoomLight(lightCard.dataset.roomId);
            return;
        }

        const device = btn.dataset.device;
        if (!device) return;

        const deviceCard = btn.closest('.device-card');
        if (deviceCard?.classList.contains('climate-card')) {
            this.toggleClimateCard(device);
        } else {
            this.warnUnsupported('Управление устройством');
        }
    }

    async onModeButtonClick(btn) {
        const mode = btn.dataset.mode;
        const container = btn.closest('.mode-buttons-grid') || btn.closest('.mode-buttons');
        if (!mode || !container) return;

        const thermostatCard = container.closest('[data-device="thermostat"]');
        if (!thermostatCard?.classList.contains('climate-card')) {
            this.warnUnsupported('Смена режима охраны');
            return;
        }

        // Подсветка меняется только после подтверждения сервером
        if (!await this.sendThermostatModeMessage(mode)) return;

        const thermostat = this.devices.climate.thermostat;
        if (thermostat.mode && thermostat.mode !== mode) {
            thermostat.previousMode = thermostat.mode;
        }
        thermostat.mode = mode;

        this.updateModeSelection(btn, container);
    }

    // Для контролов без команды на сервере: не изображаем успех, а говорим как есть
    warnUnsupported(what) {
        window.toastSystem?.warning(`${what}: пока не поддерживается сервером`);
    }

    // ---- Слайдеры ------------------------------------------------------------
    // Общий сценарий: input рисует значение и откладывает отправку,
    // change (отпускание слайдера) отменяет отложенную и отправляет сразу.

    scheduleSliderSend(key, delayMs, send) {
        const pending = this.sliderTimers.get(key);
        if (pending) clearTimeout(pending);

        this.sliderTimers.set(key, setTimeout(() => {
            this.sliderTimers.delete(key);
            send();
        }, delayMs));
    }

    cancelSliderSend(key) {
        const pending = this.sliderTimers.get(key);
        if (pending) {
            clearTimeout(pending);
            this.sliderTimers.delete(key);
        }
    }

    onEffectSpeedInput(slider) {
        const speedValue = slider.nextElementSibling;
        if (speedValue?.classList.contains('effect-speed-value')) {
            speedValue.textContent = slider.value;
        }

        const roomId = slider.dataset.roomId || this.getRoomIdFromElement(slider);
        const effect = this.getCurrentEffect(slider);
        if (!roomId || effect === 'none') return;

        const speed = parseInt(slider.value, 10);
        this.scheduleSliderSend(`effect:${roomId}`, SLIDER_DEBOUNCE_MS,
            () => this.sendEffectRoomMessage(roomId, effect, speed));
    }

    onEffectSpeedCommit(slider) {
        const roomId = slider.dataset.roomId || this.getRoomIdFromElement(slider);
        if (!roomId) return;

        this.cancelSliderSend(`effect:${roomId}`);

        const effect = this.getCurrentEffect(slider);
        if (effect === 'none') return;

        this.sendEffectRoomMessage(roomId, effect, parseInt(slider.value, 10));
    }

    onBrightnessInput(slider) {
        const brightnessValue = slider.nextElementSibling;
        if (brightnessValue) brightnessValue.textContent = `${slider.value}%`;

        const roomId = this.getRoomIdFromElement(slider);
        if (roomId) {
            const percent = parseInt(slider.value, 10);
            this.scheduleSliderSend(`brightness:${roomId}`, SLIDER_DEBOUNCE_MS,
                () => this.sendBrightnessRoomMessage(roomId, percent));
            return;
        }

        const device = this.getDeviceFromSlider(slider);
        if (!device) return;

        const value = slider.value;
        this.scheduleSliderSend(`brightness:${device}`, SLIDER_DEBOUNCE_MS,
            () => this.updateBrightness(device, value));
    }

    onBrightnessCommit(slider) {
        const roomId = this.getRoomIdFromElement(slider);
        if (roomId) {
            this.cancelSliderSend(`brightness:${roomId}`);
            this.sendBrightnessRoomMessage(roomId, parseInt(slider.value, 10));
            return;
        }

        const device = this.getDeviceFromSlider(slider);
        if (!device) return;

        this.cancelSliderSend(`brightness:${device}`);
        this.updateBrightness(device, slider.value);
    }

    isThermostatSlider(slider) {
        const card = slider.closest('[data-device="thermostat"]');
        return !!card && card.classList.contains('climate-card');
    }

    onTemperatureInput(slider) {
        this.updateTemperature(slider.value);
        if (!this.isThermostatSlider(slider)) return;

        const value = slider.value;
        this.scheduleSliderSend('temperature', TEMPERATURE_DEBOUNCE_MS,
            () => this.sendThermostatTemperatureMessage(value));
    }

    onTemperatureCommit(slider) {
        this.cancelSliderSend('temperature');
        if (!this.isThermostatSlider(slider)) return;

        this.sendThermostatTemperatureMessage(slider.value);
    }

    hideAllViews() {
        document.querySelectorAll('.view-container, .page').forEach(el => {
            el.style.display = 'none';
        });
    }

    showPage(view) {
        const viewElement = document.getElementById(`${view}-view`) || document.getElementById(`${view}-page`);
        if (viewElement) {
            this.hideAllViews();
            viewElement.style.display = 'block';
            
            document.querySelectorAll('.menu-item').forEach(item => {
                item.classList.remove('active');
            });
            document.querySelector(`[data-view="${view}"]`)?.classList.add('active');
            
            const pageTitle = document.querySelector('.page-title');
            if (pageTitle) {
                pageTitle.textContent = PAGE_TITLES[view] || 'Панель управления';
            }

            if (view === 'climate') {
                this.updateCO2Display();
                this.updateCO2Labels();
                this.updateThresholdLabelPosition();
            }

            this.schedulePagePoll(view);
        }
    }

    schedulePagePoll(view) {
        this.stopPagePoll();
        if (!POLLED_VIEWS.has(view)) return;

        this.pagePollTimer = setTimeout(() => this.pollPage(view), PAGE_POLL_INTERVAL_MS);
    }

    stopPagePoll() {
        clearTimeout(this.pagePollTimer);
        this.pagePollTimer = null;
    }

    async pollPage(view) {
        if (!document.hidden && !this.isUserAdjusting()) {
            await this.refreshPage(view);
        }

        if (this.currentView === view) this.schedulePagePoll(view);
    }

    // Тихо перезапрашивает страницу: без лоадера и ошибок на экране.
    // Возвращает false, если ответа от сервера не дождались
    async refreshPage(view, timeoutMs) {
        const client = window.connectionManager?.wsClient;
        if (!client?.isConnected) return false;

        const commandSeq = this.commandSeq;
        try {
            const pageData = await client.requestPage(view, timeoutMs);
            // Пока шёл запрос, пользователь мог уйти со страницы или что-то поменять
            const isStale = this.currentView !== view || this.commandSeq !== commandSeq || this.isUserAdjusting();
            if (!isStale) this.updatePageData(view, pageData.message);
            return true;
        } catch (error) {
            console.warn(`Page refresh failed for ${view}:`, error.message);
            return false;
        }
    }

    // Свежие данные с сервера перебили бы значение, которое пользователь сейчас выставляет
    isUserAdjusting() {
        return this.sliderTimers.size > 0 || !!document.querySelector('input[type="range"]:active');
    }

    switchView(view) {
        if (this.isInitializing) {
            console.log('Skipping switchView during initialization');
            return;
        }

        console.log('switchView called with view:', view);
        this.stopPagePoll();
        
        if (window.showPageLoading) {
            window.showPageLoading('Загрузка страницы...');
        }

        this.hideAllViews();

        // Ответ на предыдущий клик может прийти позже — показываем только последнюю запрошенную страницу
        this.requestedView = view;

        if (window.connectionManager && window.connectionManager.wsClient && window.connectionManager.wsClient.isConnected) {
            window.connectionManager.wsClient.requestPage(view)
                .then(pageData => {
                    if (this.requestedView !== view) return;
                    console.log(`Received ${view} page data:`, pageData);
                    this.showPage(view);
                    
                    if (pageData.message) {
                        this.updatePageData(view, pageData.message);
                    }
                    
                    if (window.hidePageLoading) {
                        window.hidePageLoading();
                    }
                })
                .catch(error => {
                    if (this.requestedView !== view) return;
                    console.error(`Failed to load ${view} page:`, error);

                    this.showPageError(view, error.message);
                    
                    this.showPage(view);
                    if (window.hidePageLoading) {
                        window.hidePageLoading();
                    }
                });
        } else {
            // Без связи показываем страницу как есть; данные подтянутся после переподключения
            this.showPage(view);
            window.hidePageLoading?.();
        }

        // Активный пункт меню и заголовок выставляет showPage()

        this.currentView = view;

        localStorage.setItem('currentView', view);
    }

    // Команд для быстрых действий в контракте с сервером пока нет
    handleQuickAction(btn) {
        this.warnUnsupported(`«${btn.textContent.trim()}»`);
    }

    async toggleRoomLight(roomId) {
        if (!window.connectionManager?.wsClient?.isConnected) {
            console.warn('WebSocket not connected, cannot toggle room light');
            return false;
        }

        try {
            const lightCard = document.querySelector(`[data-room-id="${roomId}"]`);
            if (!lightCard) {
                console.error('Room card not found:', roomId);
                return false;
            }

            const colorInput = lightCard.querySelector('.color-input');
            const brightnessSlider = lightCard.querySelector('.brightness-slider');
            const brightnessValue = lightCard.querySelector('.brightness-value');
            
            let currentColorHex = '#ffffff';
            const activeColorOption = lightCard.querySelector('.color-option.active');
            if (activeColorOption) {
                currentColorHex = activeColorOption.dataset.color || '#ffffff';
            } else if (colorInput) {
                currentColorHex = colorInput.value;
            }
            
            const currentBrightnessPercent = brightnessSlider ? parseInt(brightnessSlider.value, 10) : 100;
            
            // Convert current color to RGB to check if it's black (0,0,0)
            const currentRgb = this.hexToRgb(currentColorHex);
            const isBrightnessZero = currentBrightnessPercent === 0;
            const isColorBlack = currentRgb ? (currentRgb.r === 0 && currentRgb.g === 0 && currentRgb.b === 0) : false;
            const isCurrentlyOff = isBrightnessZero && (isColorBlack || !currentRgb);
            
            // Determine new state: if currently off (black + 0%), turn on; otherwise turn off
            const newBrightnessPercent = isCurrentlyOff ? 100 : 0;
            
            const newColorHex = isCurrentlyOff ? '#ffffff' : '#000000';

            const colorSuccess = await this.sendColorRoomMessage(roomId, newColorHex);
            if (!colorSuccess) {
                if (window.toastSystem) {
                    window.toastSystem.error('Не удалось изменить цвет при переключении освещения');
                }
                return false;
            }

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

            if (brightnessSlider) {
                brightnessSlider.value = newBrightnessPercent;
            }
            if (brightnessValue) {
                brightnessValue.textContent = `${newBrightnessPercent}%`;
            }
            
            if (colorInput) {
                colorInput.value = newColorHex;
            }
            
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
        const humidityTarget = document.querySelector('.humidity-target-value');
        if (humidityTarget) {
            humidityTarget.textContent = `${value}%`;
        }
    }

    // Команд для увлажнителя и порога CO2 на сервере нет — возвращаем значение сервера
    onUnsupportedSliderCommit(slider) {
        const isHumidity = slider.classList.contains('humidity-slider');
        this.warnUnsupported(isHumidity ? 'Целевая влажность' : 'Порог CO2');

        const serverValue = slider.dataset.serverValue;
        if (serverValue === undefined) return;

        slider.value = serverValue;
        if (isHumidity) {
            this.updateHumidity(serverValue);
        } else {
            this.updateCO2Threshold(serverValue);
        }
    }

    updateCO2Threshold(value) {
        this.devices.climate['co2-sensor'].threshold = parseInt(value);
        const thresholdValue = document.querySelector('.threshold-value');
        if (thresholdValue) {
            thresholdValue.textContent = `${value} ppm`;
        }
        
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
                lightIcon.classList.remove('light-effect-fade', 'light-effect-rainbow', 'light-effect-pulse');
        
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

    /**
     * Общая обвязка для команд, на которые сервер отвечает response_status_msg.
     * @returns {Promise<boolean>} успех выполнения
     */
    async sendCommand(type, payload, errorPrefix) {
        if (!window.connectionManager?.wsClient?.isConnected) {
            console.warn(`WebSocket not connected, cannot send ${type}`);
            if (window.toastSystem) {
                window.toastSystem.error(`${errorPrefix}: нет связи с сервером`);
            }
            return false;
        }

        const message = { type, message: payload };
        console.log('Sending command:', message);
        this.commandSeq++;

        try {
            const response = await window.connectionManager.wsClient.sendAndWait(message, 'response_status_msg');

            if (response?.message?.is_success) {
                return true;
            }

            const error = response?.message?.error || 'Неизвестная ошибка';
            console.error(`${type} failed:`, error);
            if (window.toastSystem) {
                window.toastSystem.error(`${errorPrefix}: ${error}`);
            }
            return false;
        } catch (error) {
            console.error(`${type} failed:`, error);
            if (window.toastSystem) {
                window.toastSystem.error(`${errorPrefix}: ${error.message}`);
            }
            return false;
        }
    }

    async sendColorRoomMessage(roomId, colorHex) {
        const rgb = this.hexToRgb(colorHex);
        if (!rgb) {
            console.error('Invalid color hex:', colorHex);
            return false;
        }

        return this.sendCommand('set_color_room_msg', {
            room_id: roomId,
            color: { r: rgb.r, g: rgb.g, b: rgb.b }
        }, 'Ошибка изменения цвета');
    }

    async sendBrightnessRoomMessage(roomId, brightnessPercent) {
        const percentNumber = Number(brightnessPercent);
        if (Number.isNaN(percentNumber)) {
            console.error('Invalid brightness percent:', brightnessPercent);
            return false;
        }

        const clampedPercent = Math.max(0, Math.min(100, percentNumber));

        return this.sendCommand('set_brightness_room_msg', {
            room_id: roomId,
            brightness: Math.round((clampedPercent / 100) * 255)
        }, 'Ошибка изменения яркости');
    }

    async sendEffectRoomMessage(roomId, effectId, speed = 50) {
        return this.sendCommand('set_effect_room_msg', {
            room_id: roomId,
            effect_id: effectId,
            speed: Math.max(1, Math.min(100, parseInt(speed, 10) || 50))
        }, 'Ошибка изменения эффекта');
    }

    /**
     * Convert thermostat mode string to uint8
     * @param {string|number} mode - Mode string: 'auto', 'cool', 'dehumidify', 'heat', 'disabled' or number (0-3, 255)
     * @returns {number} Mode number: 0=auto, 1=cool, 2=dry, 3=heat, 255=disabled
     */
    getThermostatModeNumber(mode) {
        if (typeof mode === 'number') {
            return (mode === 255 || (mode >= 0 && mode <= 3)) ? mode : 0;
        }

        // Обратная сторона THERMOSTAT_MODES из websocket-handlers.js
        const byName = Object.entries(THERMOSTAT_MODES)
            .find(([, name]) => name === mode || (mode === 'dry' && name === 'dehumidify'));

        return byName ? Number(byName[0]) : 0;
    }

    /**
     * Send thermostat mode change message to server
     * @param {string|number} mode - Mode string ('auto', 'cool', 'dehumidify', 'heat', 'disabled') or number (0-3, 255)
     * @returns {Promise<boolean>} Success status
     */
    async sendThermostatModeMessage(mode) {
        const modeNumber = typeof mode === 'string' ? this.getThermostatModeNumber(mode) : parseInt(mode, 10);

        // Validate mode number (0-3 or 255)
        if (isNaN(modeNumber) || (modeNumber !== 255 && (modeNumber < 0 || modeNumber > 3))) {
            console.error('Invalid thermostat mode:', mode);
            return false;
        }

        return this.sendCommand('set_thermostat_mode_msg', {
            mode: modeNumber
        }, 'Ошибка изменения режима термостата');
    }

    /**
     * Send thermostat target temperature change message to server
     * @param {number|string} temperature - Target temperature (16-30)
     * @returns {Promise<boolean>} Success status
     */
    async sendThermostatTemperatureMessage(temperature) {
        const tempNumber = parseInt(temperature, 10);

        // Validate temperature (typically 16-30 for thermostats)
        if (isNaN(tempNumber) || tempNumber < 16 || tempNumber > 30) {
            console.error('Invalid thermostat temperature:', temperature);
            return false;
        }

        return this.sendCommand('set_thermostat_temperature_msg', {
            temperature: tempNumber
        }, 'Ошибка изменения температуры термостата');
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

    getDeviceFromSlider(slider) {
        const deviceCard = slider.closest('.device-card');
        const toggleBtn = deviceCard.querySelector('.toggle-btn');
        return toggleBtn ? toggleBtn.dataset.device : null;
    }

    showNotification(message) {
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

        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease-out';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 3000);
    }

    getSystemTheme() {
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme) {
            return savedTheme;
        }
        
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
        
        const dashboardCO2 = document.querySelector('.climate-overview .climate-value');
        if (dashboardCO2 && dashboardCO2.textContent.includes('ppm')) {
            dashboardCO2.textContent = `${co2Value} ppm`;
        }
        
        const climateCO2 = document.querySelector('.co2-value');
        if (climateCO2) {
            climateCO2.textContent = `${co2Value} ppm`;
        }
        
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
        
        const thresholdSlider = document.querySelector('.threshold-slider');
        if (thresholdSlider) {
            const threshold = this.devices.climate['co2-sensor'].threshold;
            thresholdSlider.value = threshold;
            
            // Force visual update of slider thumb position
            thresholdSlider.style.setProperty('--slider-value', threshold);
        }
        
        this.updateCO2Labels();
        
        this.updateThresholdLabelPosition();
    }

    updateCO2Labels() {
        const labelsContainer = document.querySelector('.co2-labels');
        if (!labelsContainer) return;
        
        const sliderMin = 400;
        const sliderMax = 1500;
        const sliderRange = sliderMax - sliderMin;
        
        labelsContainer.innerHTML = '';
        
        const labelValues = [400, 700, 1000, 1500];
        
        labelValues.forEach(value => {
            const label = document.createElement('span');
            label.textContent = value;
            label.style.position = 'absolute';
            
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
                // Без показаний сервер отдаёт last_update = 0 и last_value = 0
                const hasData = device?.last_update > 0 && typeof device?.last_value === 'number';
                const lastValue = hasData ? device.last_value : null;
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

        // Пустые интервалы сервер заполняет нулями: превращаем их в null, чтобы линия
        // рвалась на пропуске, а не падала в 0 и не растягивала ось
        const points = targetDevice.values.map((rawValue, index) => {
            const numericValue = Number(rawValue);
            return {
                x: startTimestamp + index * granularityMs,
                y: Number.isFinite(numericValue) && numericValue !== 0 ? Math.round(numericValue * 100) / 100 : null
            };
        });

        if (points.every(point => point.y === null)) {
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

    async showSensorsModal(type) {
        const modal = document.getElementById('sensors-modal');
        const modalTitle = document.getElementById('modal-title');
        const sensorList = document.getElementById('sensor-list');
        
        const titles = {
            temperature: 'Датчики температуры',
            humidity: 'Датчики влажности',
            co2: 'Датчики CO2'
        };
        
        modalTitle.textContent = titles[type] || 'Датчики';
        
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
        
        modal.style.display = 'block';
        document.body.style.overflow = 'hidden';
    }

    initializeDeviceGrid() {
        setTimeout(() => {
            document.querySelectorAll('.smart-device .device-header h4').forEach(header => {
                this.checkTextTruncation(header);
            });
        }, 100);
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

    async showDevicesModal(status) {
        const modal = document.getElementById('devices-modal');
        const modalTitle = document.getElementById('devices-modal-title');
        const devicesList = document.getElementById('devices-list');
        
        if (!modal) {
            this.createDevicesModal();
            await this.showDevicesModal(status);
            return;
        }
        
        modalTitle.textContent = status === 'online' ? 'Онлайн устройства' : 'Оффлайн устройства';
        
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
                if (window.toastSystem) {
                    window.toastSystem.error(`Не удалось загрузить список устройств: ${error.message}`);
                }
            }
        } else if (window.toastSystem) {
            window.toastSystem.error('Нет связи с сервером, список устройств недоступен');
        }

        devicesList.innerHTML = '';

        if (devices.length === 0) {
            devicesList.innerHTML = `
                <div class="devices-empty">
                    <i class="fas fa-plug"></i>
                    <p>Устройств нет</p>
                </div>
            `;
        }

        devices.forEach(device => {
            const deviceItem = document.createElement('div');
            deviceItem.className = `device-item ${status}-device`;
            deviceItem.dataset.deviceId = device.id;
            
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
        
        devicesList.querySelectorAll('.delete-device-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const deviceId = btn.dataset.deviceId;
                this.deleteDevice(deviceId);
            });
        });

        devicesList.querySelectorAll('.rename-device-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const deviceId = btn.dataset.deviceId;
                this.renameDevice(deviceId);
            });
        });
        
        modal.style.display = 'block';
        document.body.style.overflow = 'hidden';
    }

    createDevicesModal() {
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
        
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        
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

    // Имя устройства берём из открытой модалки: локального реестра устройств больше нет
    getDeviceNameFromModal(deviceId) {
        const el = document.querySelector(`.device-item[data-device-id="${deviceId}"] .device-name`);
        return el ? el.textContent.trim() : null;
    }

    async refreshDevicesModal() {
        const modalTitle = document.getElementById('devices-modal-title');
        if (!modalTitle) return;

        const status = modalTitle.textContent.includes('Онлайн') ? 'online' : 'offline';
        await this.showDevicesModal(status);
    }

    async deleteDevice(deviceId) {
        const deviceName = this.getDeviceNameFromModal(deviceId);
        if (deviceName === null) {
            console.error('Device not found:', deviceId);
            return;
        }

        if (!confirm(`Вы уверены, что хотите удалить устройство "${deviceName}"?`)) {
            return;
        }

        const success = await this.sendCommand('delete_device_msg',
            { device_id: deviceId }, 'Не удалось удалить устройство');

        if (!success) return;

        this.showNotification(`Устройство "${deviceName}" удалено`);
        await this.refreshDevicesModal();
    }

    async renameDevice(deviceId) {
        const currentName = this.getDeviceNameFromModal(deviceId);
        if (currentName === null) {
            console.error('Device not found:', deviceId);
            return;
        }

        const newName = prompt('Введите новое имя для устройства:', currentName);
        if (newName === null || newName.trim() === '') {
            return;
        }

        const trimmedName = newName.trim();
        const success = await this.sendCommand('rename_device_msg',
            { device_id: deviceId, new_name: trimmedName }, 'Не удалось переименовать устройство');

        if (!success) return;

        this.showNotification(`Устройство переименовано в "${trimmedName}"`);
        await this.refreshDevicesModal();
    }

    updateTime() {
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
        element.classList.remove('truncated');
        
        if (element.scrollWidth > element.clientWidth) {
            element.classList.add('truncated');
        }
    }

    enableDeviceControls(deviceCard) {
        const controls = deviceCard.querySelectorAll('input, button:not(.toggle-btn), .mode-btn, .color-option');
        controls.forEach(control => {
            control.disabled = false;
            control.style.pointerEvents = 'auto';
            control.style.opacity = '1';
        });
        
        const sliders = deviceCard.querySelectorAll('input[type="range"]');
        sliders.forEach(slider => {
            slider.disabled = false;
            slider.style.opacity = '1';
        });
        
        const modeButtons = deviceCard.querySelectorAll('.mode-btn');
        modeButtons.forEach(btn => {
            btn.disabled = false;
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
        });
    }

    disableDeviceControls(deviceCard) {
        const controls = deviceCard.querySelectorAll('input, button:not(.toggle-btn), .mode-btn, .color-option');
        controls.forEach(control => {
            control.disabled = true;
            control.style.pointerEvents = 'none';
            control.style.opacity = '0.5';
        });
        
        const sliders = deviceCard.querySelectorAll('input[type="range"]');
        sliders.forEach(slider => {
            slider.disabled = true;
            slider.style.opacity = '0.5';
        });
        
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

        // Включать и выключать с сервера можно только термостат
        if (device !== 'thermostat') {
            this.warnUnsupported(`Включение и выключение «${deviceCard.querySelector('h3')?.textContent}»`);
            return;
        }

        const thermostat = this.devices.climate.thermostat;

        if (!thermostat.on) {
            // Turning on: restore previous mode
            const previousMode = thermostat.previousMode || 'auto';
            if (!await this.sendThermostatModeMessage(previousMode)) return;

            thermostat.on = true;
            thermostat.mode = previousMode;
            this.updateThermostatUI(deviceCard, true, previousMode);
        } else {
            // Turning off: save current mode and send disabled mode (255)
            thermostat.previousMode = thermostat.mode || 'auto';
            if (!await this.sendThermostatModeMessage(255)) return;

            thermostat.on = false;
            this.updateThermostatUI(deviceCard, false, null);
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
            
            const response = await this.fetchSensorMetrics({
                sensorType: this.currentSensorType,
                deviceId: this.currentSensorId,
                timeframe,
                granularity
            });

            const chartData = this.transformMetricsToChartData(response, this.currentSensorType, this.currentSensorId);

            // Никаких сгенерированных данных: пустой ответ показываем как пустой,
            // иначе выдумка визуально неотличима от реальных метрик
            if (!chartData || !chartData.points || chartData.points.length === 0) {
                this.showChartEmpty();
                return;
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
        this.renderChartPlaceholder(
            '<i class="fas fa-exclamation-triangle" style="margin-right: 10px;"></i>Ошибка загрузки данных',
            '#f44336'
        );
    }

    showChartEmpty() {
        this.renderChartPlaceholder(
            '<i class="fas fa-chart-line" style="margin-right: 10px;"></i>Нет данных за выбранный период',
            'var(--text-secondary)'
        );
    }

    renderChartPlaceholder(innerHtml, color) {
        const chartContainer = document.querySelector('#charts-modal .chart-container');
        if (!chartContainer) return;

        this.destroyChart('sensor-chart');
        this.currentChart = null;

        chartContainer.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: center; height: 100%; color: ${color};">
                ${innerHtml}
            </div>
        `;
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
            // Цвета осей, подписей и сетки задаёт createUniversalChart через cssVar():
            // строки вида 'var(--...)' canvas не понимает
            chartOptions: {
                scales: {
                    x: {
                        type: 'time',
                        ticks: {
                            maxTicksLimit: 15,
                            source: 'auto'
                        },
                        grid: {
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
                        grid: {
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
                            modifierKey: 'ctrl',
                            onPanComplete: ({chart}) => this.updateVisibleRangeStats(chart)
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
                            onZoomComplete: ({chart}) => this.updateVisibleRangeStats(chart)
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

        // Пропуски приходят как null, а Number(null) === 0 — отсеиваем их до преобразования
        const numericData = data
            .filter(value => value !== null && value !== undefined)
            .map(value => Number(value))
            .filter(value => Number.isFinite(value));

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
        const current = numericData[numericData.length - 1];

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
            const isMissing = rawValue === null || rawValue === undefined || !Number.isFinite(Number(rawValue));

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

    // Перезагрузка графика датчика. Раньше метод назывался updateChart() и
    // затирал одноимённый updateChart(canvasId, newData) выше по файлу
    reloadSensorChart() {
        if (this.currentSensorType) {
            this.loadChartData();
        }
    }

    resetChartZoom() {
        if (this.currentChart) {
            this.currentChart.resetZoom();
            this.updateChartStats(this.fullChartData);
        }
    }

    // Зум и сдвиг только меняют видимый диапазон: данные графика не трогаем, иначе после
    // сброса зума пропадает всё за его пределами. Сервер не умеет отдавать произвольный
    // интервал, поэтому детализацию не меняем — пересчитываем статистику по видимому участку.
    updateVisibleRangeStats(chart) {
        const xScale = chart?.scales?.x;
        if (!xScale || !this.fullChartData?.points) return;

        const visible = this.fullChartData.points.filter(point => point.x >= xScale.min && point.x <= xScale.max);
        this.updateChartStats({
            type: this.currentSensorType,
            values: visible.map(point => point.y)
        });
    }

    // Общие настройки графика энергопотребления
    buildEnergyChartOptions() {
        return {
            showLegend: false,
            yAxisTitle: 'Потребление (кВт)',
            xAxisTitle: 'Время'
        };
    }

    buildEnergyChartData(labels, values) {
        return {
            labels: labels,
            datasets: [{
                label: 'Потребление (кВт)',
                data: values,
                borderColor: '#667eea',
                backgroundColor: 'rgba(102, 126, 234, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4
            }]
        };
    }

    initEnergyPageChart() {
        // График создаётся пустым: данные придут из energy_page_msg.
        // Раньше здесь рисовались случайные числа, неотличимые от реальных.
        this.createUniversalChart(
            'energy-page-chart',
            this.buildEnergyChartData([], []),
            this.buildEnergyChartOptions()
        );
    }

    // Обновление = повторный запрос страницы «Энергия» у сервера
    async refreshEnergyPageChart() {
        const wsClient = window.connectionManager?.wsClient;
        if (!wsClient?.isConnected) {
            if (window.toastSystem) {
                window.toastSystem.error('Нет связи с сервером');
            }
            return;
        }

        try {
            const pageData = await wsClient.requestPage('energy');
            this.updatePageData('energy', pageData.message);
        } catch (error) {
            console.error('Failed to refresh energy chart:', error);
            if (window.toastSystem) {
                window.toastSystem.error(`Не удалось обновить график: ${error.message}`);
            }
        }
    }

    openEnergyChart(type) {
        const modal = document.getElementById('energy-charts-modal');
        const title = document.getElementById('energy-charts-modal-title');

        if (!modal || !title) return;

        const typeNames = {
            'current': 'Текущее потребление',
            'daily': 'Потребление за день',
            'monthly': 'Потребление за месяц'
        };

        title.textContent = `График ${typeNames[type] || 'потребления энергии'}`;
        modal.style.display = 'block';

        // Модалка показывает те же реальные данные, что и график на странице
        setTimeout(() => {
            this.initEnergyModalChart();
        }, 100);
    }

    initEnergyModalChart() {
        const data = this.lastEnergyChartData;

        if (!data || !data.values || data.values.length === 0) {
            const container = document.querySelector('#energy-charts-modal .chart-container');
            if (container) {
                container.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: center; height: 100%; color: var(--text-secondary);">
                <i class="fas fa-chart-line" style="margin-right: 10px;"></i>
                Нет данных о потреблении
            </div>
        `;
            }
            return;
        }

        this.createUniversalChart(
            'energy-chart',
            this.buildEnergyChartData(data.labels, data.values),
            this.buildEnergyChartOptions()
        );
    }

    // ---- Загрузка данных страницы --------------------------------------------

    updatePageData(pageId, data) {
        console.log(`SmartHomeDashboard: Updating ${pageId} with data:`, data);

        if (window.wsDataHandlers) {
            window.wsDataHandlers.processPageData(pageId, data);
        }

        this.currentView = pageId;
    }

    async retryPageLoad(view) {
        if (!view) {
            console.warn('retryPageLoad called without view');
            return;
        }

        try {
            window.showPageLoading('Загрузка данных...');

            if (window.connectionManager?.wsClient?.isConnected) {
                const pageData = await window.connectionManager.wsClient.requestPage(view);
                this.updatePageData(view, pageData.message);
            } else {
                // Без связи показываем страницу как есть
                this.showPage(view);
            }
        } catch (error) {
            console.error(`Failed to load ${view} page:`, error);
            this.showPageError(view, error.message);
        } finally {
            window.hidePageLoading();
        }
    }

    showPageError(view, errorMessage) {
        const errorContainer = document.querySelector('.page-error-container') || this.createErrorContainer();
        const pageName = PAGE_TITLES[view] || view;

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

        setTimeout(() => {
            if (errorContainer.style.display !== 'none') {
                errorContainer.style.display = 'none';
            }
        }, 10000);
    }

    createErrorContainer() {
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
    }
}

// Предупреждение о превышении CO2 — одно на сессию вкладки. Флаг в sessionStorage
// переживает перезагрузку и переподключение, закрытие вкладки его сбрасывает
class CO2Alert {
    constructor() {
        this.threshold = CO2_DEFAULT_THRESHOLD_PPM;
    }

    setThreshold(ppm) {
        if (Number(ppm) > 0) this.threshold = Number(ppm);
    }

    check(level) {
        const ppm = Number(level);
        const exceeded = ppm > this.threshold;
        if (!exceeded || sessionStorage.getItem(CO2_ALERT_SHOWN_KEY)) return;

        const toast = window.toastSystem?.warning(
            `Уровень CO₂ ${ppm} ppm — выше порога ${this.threshold} ppm. Проветрите помещение`, 0);
        if (!toast) return;

        sessionStorage.setItem(CO2_ALERT_SHOWN_KEY, '1');

        // Заголовок напоминает о тревоге и из соседней вкладки, пока предупреждение не закрыто
        const originalTitle = document.title;
        document.title = `⚠ CO₂ ${ppm} ppm — ${originalTitle}`;
        toast.querySelector('.toast-close')?.addEventListener('click', () => {
            document.title = originalTitle;
        });
    }
}

class NotificationsSystem {
    constructor() {
        this.notifications = [];
        this.currentFilter = 'all';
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
        if (!container) return;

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
                    ${!notification.isViewed ? `<button class="btn-mark-read" data-id="${notification.id}">Отметить как прочитанное</button>` : ''}
                    <button class="btn-dismiss" data-id="${notification.id}">Скрыть</button>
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

    // Вызывается из SmartHomeDashboard.handleDocumentClick для кликов внутри #notifications-view
    handlePageClick(e) {
        if (e.target.closest('#mark-all-read')) return this.markAllAsRead();
        if (e.target.closest('#refresh-notifications')) return window.dashboard?.retryPageLoad('notifications');

        const filterBtn = e.target.closest('.filter-btn');
        if (filterBtn) return this.setFilter(filterBtn.dataset.filter);

        const markReadBtn = e.target.closest('.btn-mark-read');
        if (markReadBtn) return this.markAsRead(markReadBtn.dataset.id);

        const dismissBtn = e.target.closest('.btn-dismiss');
        if (dismissBtn) return this.dismissNotification(dismissBtn.dataset.id);
    }

    markAllAsRead() {
        this.notifications.forEach(notification => {
            notification.isViewed = true;
        });

        this.renderNotifications();
        this.updateNotificationCounter();
    }

    setFilter(filter) {
        this.currentFilter = filter;
        this.renderNotifications();
        
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-filter="${filter}"]`)?.classList.add('active');
    }
    
    markAsRead(id) {
        const notification = this.notifications.find(n => n.id === id);
        if (notification) {
            notification.isViewed = true;
            this.renderNotifications();
            this.updateNotificationCounter();
        }
    }

    dismissNotification(id) {
        this.notifications = this.notifications.filter(n => n.id !== id);
        this.renderNotifications();
        this.updateNotificationCounter();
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

const initializeSmartHomeApp = () => {
    if (!window.wsDataHandlers) {
        window.wsDataHandlers = new WebSocketDataHandlers();
    }

    if (!window.co2Alert) {
        window.co2Alert = new CO2Alert();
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
