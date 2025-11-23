// Smart Home Dashboard JavaScript
class SmartHomeDashboard {
    constructor() {
        this.currentView = 'dashboard';
        this.currentTheme = this.getSystemTheme();
        this.sidebarCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
        this.currentCityIndex = 0;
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
        this.devices = {
            lights: {
                'living-room-light': { on: true, brightness: 75, color: '#ffffff', effect: 'none' },
                'bedroom-light': { on: false, brightness: 50, color: '#ffffff', effect: 'none' },
                'kitchen-light': { on: true, brightness: 90, color: '#ffffff', effect: 'none' }
            },
            climate: {
                'thermostat': { temperature: 22, targetTemperature: 22, mode: 'auto', on: true },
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
            temperature: [
                { name: 'Гостиная', location: 'Центральная зона', value: '22°C', status: 'online' },
                { name: 'Спальня', location: 'Главная спальня', value: '21°C', status: 'online' },
                { name: 'Кухня', location: 'Рабочая зона', value: '23°C', status: 'online' },
                { name: 'Ванная', location: 'Основная ванная', value: '24°C', status: 'offline' },
                { name: 'Прихожая', location: 'Входная зона', value: '20°C', status: 'online' }
            ],
            humidity: [
                { name: 'Гостиная', location: 'Центральная зона', value: '45%', status: 'online' },
                { name: 'Спальня', location: 'Главная спальня', value: '42%', status: 'online' },
                { name: 'Кухня', location: 'Рабочая зона', value: '55%', status: 'online' },
                { name: 'Ванная', location: 'Основная ванная', value: '65%', status: 'online' },
                { name: 'Прихожая', location: 'Входная зона', value: '38%', status: 'online' }
            ],
            co2: [
                { name: 'Гостиная', location: 'Центральная зона', value: '420 ppm', status: 'online' },
                { name: 'Спальня', location: 'Главная спальня', value: '380 ppm', status: 'online' },
                { name: 'Кухня', location: 'Рабочая зона', value: '450 ppm', status: 'online' },
                { name: 'Ванная', location: 'Основная ванная', value: '520 ppm', status: 'online' },
                { name: 'Прихожая', location: 'Входная зона', value: '400 ppm', status: 'online' }
            ]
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
        this.restoreCurrentView();
        this.updateTime();
        this.updateDeviceStates();
        this.updateWeatherData();
        this.updateCO2Display();
        this.initializeDeviceGrid();
        this.updateNetworkStats();
        this.startRealTimeUpdates();
        
        // Debug: Log available methods
        console.log('SmartHomeDashboard methods:', Object.getOwnPropertyNames(Object.getPrototypeOf(this)));
        console.log('initWeatherCitySwitching exists:', typeof this.initWeatherCitySwitching);
        console.log('initEnergyCharts exists:', typeof this.initEnergyCharts);
        console.log('initWeatherCitySwitchingNew exists:', typeof this.initWeatherCitySwitchingNew);
        console.log('initEnergyChartsNew exists:', typeof this.initEnergyChartsNew);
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



        // Color picker
        document.querySelectorAll('.color-option').forEach(option => {
            option.addEventListener('click', (e) => {
                const color = e.target.dataset.color;
                const device = this.getDeviceFromColorOption(e.target);
                this.updateLightColor(device, color);
                this.updateColorSelection(e.target);
            });
        });

        // Color input
        document.querySelectorAll('.color-input').forEach(input => {
            input.addEventListener('change', (e) => {
                const color = e.target.value;
                const device = this.getDeviceFromColorInput(e.target);
                this.updateLightColor(device, color);
                this.updateColorInputSelection(e.target);
            });
        });

        // Effect buttons
        document.querySelectorAll('.effect-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const effect = e.target.closest('.effect-btn').dataset.effect;
                const device = this.getDeviceFromEffectButton(e.target);
                this.updateLightEffect(device, effect);
                this.updateEffectSelection(e.target.closest('.effect-btn'));
            });
        });

        // Device toggle buttons - use event delegation
        document.addEventListener('click', (e) => {
            if (e.target.closest('.toggle-btn')) {
                const btn = e.target.closest('.toggle-btn');
                if (!btn) return;
                
                const device = btn.dataset.device;
                const deviceCard = btn.closest('.device-card');
                
                console.log('Toggle button clicked:', device, deviceCard);
                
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
        document.addEventListener('click', (e) => {
            if (e.target.closest('.mode-btn')) {
                const btn = e.target.closest('.mode-btn');
                if (!btn) return;
                
                const mode = btn.dataset.mode;
                const container = btn.closest('.mode-buttons-grid') || btn.closest('.mode-buttons');
                
                console.log('Mode button clicked:', mode, container);
                
                if (mode && container) {
                    this.updateMode(mode, container);
                    this.updateModeSelection(btn, container);
                } else {
                    console.log('Missing mode or container:', { mode, container });
                }
            }
        });

        // Brightness sliders
        document.querySelectorAll('.brightness-slider').forEach(slider => {
            slider.addEventListener('input', (e) => {
                const value = e.target.value;
                const device = this.getDeviceFromSlider(e.target);
                this.updateBrightness(device, value);
                e.target.nextElementSibling.textContent = `${value}%`;
            });
        });

        // Temperature slider
        document.querySelectorAll('.temperature-slider').forEach(slider => {
            slider.addEventListener('input', (e) => {
                const value = e.target.value;
                this.updateTemperature(value);
            });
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
            item.addEventListener('click', (e) => {
                const type = item.dataset.type;
                this.showSensorsModal(type);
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

        // Test slider for adaptive grid
        const deviceCountSlider = document.getElementById('device-count-slider');
        const sliderValue = document.getElementById('slider-value');
        
        if (deviceCountSlider && sliderValue) {
            deviceCountSlider.addEventListener('input', (e) => {
                const value = e.target.value;
                sliderValue.textContent = value;
                this.updateDeviceGrid(value);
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
            this.updateDeviceStates();
            console.log('Device states initialized');
        }, 100);

    }


    switchView(view) {
        // Hide all views
        document.querySelectorAll('.view-container').forEach(container => {
            container.style.display = 'none';
        });
        
        // Hide all pages
        document.querySelectorAll('.page').forEach(page => {
            page.style.display = 'none';
        });

        // Show selected view
        const viewElement = document.getElementById(`${view}-view`) || document.getElementById(`${view}-page`);
        if (viewElement) {
            viewElement.style.display = 'block';
            
            // Setup notifications page event listeners when switching to notifications
            console.log('switchView called with view:', view);
            console.log('window.notificationsSystem exists:', !!window.notificationsSystem);
            
            if (view === 'notifications' && window.notificationsSystem) {
                console.log('Setting up notifications page listeners...');
                window.notificationsSystem.setupNotificationsPageListeners();
            }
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
        
        // Initialize weather city switching when switching to weather page
        if (view === 'weather') {
            setTimeout(() => {
                if (window.dashboard && typeof window.dashboard.initWeatherCitySwitching === 'function') {
                    window.dashboard.initWeatherCitySwitching();
                } else {
                    console.error('initWeatherCitySwitching method not found or dashboard not available');
                }
            }, 100);
        }
        
        // Save current view to localStorage
        localStorage.setItem('currentView', view);
    }

    restoreCurrentView() {
        // Get saved view from localStorage
        const savedView = localStorage.getItem('currentView');
        
        // If there's a saved view, restore it
        if (savedView) {
            this.switchView(savedView);
        } else {
            // Default to dashboard if no saved view
            this.switchView('dashboard');
        }
    }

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
        this.updateDeviceStates();
    }

    turnOnAllLights() {
        Object.keys(this.devices.lights).forEach(light => {
            this.devices.lights[light].on = true;
        });
        this.updateDeviceStates();
    }

    toggleSecurityMode() {
        const currentMode = this.devices.security.system.mode;
        const newMode = currentMode === 'armed' ? 'disarmed' : 'armed';
        this.devices.security.system.mode = newMode;
        this.updateDeviceStates();
    }

    toggleEnergySaveMode() {
        this.devices.automations['energy-save'].on = !this.devices.automations['energy-save'].on;
        this.updateDeviceStates();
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
        this.updateDeviceStates();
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
        const deviceCard = selectedOption.closest('.device-card');
        deviceCard.querySelectorAll('.color-option').forEach(option => {
            option.classList.remove('active');
        });
        selectedOption.classList.add('active');
    }

    updateColorInputSelection(colorInput) {
        const deviceCard = colorInput.closest('.device-card');
        const color = colorInput.value;
        deviceCard.querySelectorAll('.color-option').forEach(option => {
            option.classList.remove('active');
            if (option.dataset.color === color) {
                option.classList.add('active');
            }
        });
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
        const deviceCard = selectedBtn.closest('.device-card');
        deviceCard.querySelectorAll('.effect-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        selectedBtn.classList.add('active');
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
        this.updateDeviceStates();
    }

    getDeviceFromSlider(slider) {
        const deviceCard = slider.closest('.device-card');
        const toggleBtn = deviceCard.querySelector('.toggle-btn');
        return toggleBtn ? toggleBtn.dataset.device : null;
    }

    updateDeviceStates() {
        // Update light states
        Object.keys(this.devices.lights).forEach(lightId => {
            const light = this.devices.lights[lightId];
            const deviceCard = document.querySelector(`[data-device="${lightId}"]`)?.closest('.device-card');
            
            if (deviceCard) {
                const statusIndicator = deviceCard.querySelector('.status-indicator');
                const statusText = deviceCard.querySelector('.device-status span:last-child');
                const toggleBtn = deviceCard.querySelector('.toggle-btn');
                
                if (light.on) {
                    statusIndicator.classList.remove('inactive');
                    statusIndicator.classList.add('active');
                    statusText.textContent = 'Включено';
                    toggleBtn.classList.remove('off');
                } else {
                    statusIndicator.classList.remove('active');
                    statusIndicator.classList.add('inactive');
                    statusText.textContent = 'Выключено';
                    toggleBtn.classList.add('off');
                }
            }
        });

        // Update climate states
        Object.keys(this.devices.climate).forEach(deviceId => {
            const device = this.devices.climate[deviceId];
            const deviceCard = document.querySelector(`[data-device="${deviceId}"]`)?.closest('.device-card');
            
            if (deviceCard) {
                const statusIndicator = deviceCard.querySelector('.status-indicator');
                const statusText = deviceCard.querySelector('.device-status span:last-child');
                const toggleBtn = deviceCard.querySelector('.toggle-btn');
                
                if (device.on) {
                    statusIndicator.classList.remove('inactive');
                    statusIndicator.classList.add('active');
                    statusText.textContent = 'Активен';
                    if (toggleBtn) toggleBtn.classList.remove('off');
                    deviceCard.classList.remove('device-disabled');
                    if (window.dashboard && window.dashboard.enableDeviceControls) {
                    window.dashboard.enableDeviceControls(deviceCard);
                }
                } else {
                    statusIndicator.classList.remove('active');
                    statusIndicator.classList.add('inactive');
                    statusText.textContent = 'Неактивен';
                    if (toggleBtn) toggleBtn.classList.add('off');
                    deviceCard.classList.add('device-disabled');
                    if (window.dashboard && window.dashboard.disableDeviceControls) {
                    window.dashboard.disableDeviceControls(deviceCard);
                }
                }
            }
        });

        // Update security states
        const securityMode = this.devices.security.system.mode;
        const securityCards = document.querySelectorAll('.security-card');
        securityCards.forEach(card => {
            const statusIndicator = card.querySelector('.status-indicator');
            const statusText = card.querySelector('.device-status span:last-child');
            
            if (securityMode === 'armed') {
                statusIndicator.classList.remove('inactive');
                statusIndicator.classList.add('active');
                statusText.textContent = 'Активна';
            } else {
                statusIndicator.classList.remove('active');
                statusIndicator.classList.add('inactive');
                statusText.textContent = 'Неактивна';
            }
        });

        // Update automation states
        Object.keys(this.devices.automations).forEach(automationId => {
            const automation = this.devices.automations[automationId];
            const automationCard = document.querySelector(`[data-automation="${automationId}"]`)?.closest('.automation-card');
            
            if (automationCard) {
                const statusIndicator = automationCard.querySelector('.status-indicator');
                const statusText = automationCard.querySelector('.automation-status span:last-child');
                const toggleBtn = automationCard.querySelector('.automation-btn');
                
                if (automation.on) {
                    statusIndicator.classList.remove('inactive');
                    statusIndicator.classList.add('active');
                    statusText.textContent = 'Активен';
                    toggleBtn.classList.remove('off');
                } else {
                    statusIndicator.classList.remove('active');
                    statusIndicator.classList.add('inactive');
                    statusText.textContent = 'Неактивен';
                    toggleBtn.classList.add('off');
                }
            }
        });
    }


    startRealTimeUpdates() {

        // Simulate real-time data updates
        setInterval(() => {
            this.simulateDataUpdates();
        }, 5000);

        // Simulate weather data changes every 10 seconds
        setInterval(() => {
            this.simulateWeatherChanges();
        }, 10000);
    }

    simulateDataUpdates() {
        // Simulate temperature changes
        const currentTemp = this.devices.climate.thermostat.temperature;
        const targetTemp = this.devices.climate.thermostat.targetTemperature;
        
        // Gradually move current temperature towards target
        const diff = targetTemp - currentTemp;
        const step = Math.sign(diff) * Math.min(Math.abs(diff) * 0.1, 0.2); // 10% of difference, max 0.2°C
        const newTemp = Math.max(16, Math.min(30, currentTemp + step));
        this.devices.climate.thermostat.temperature = Math.round(newTemp * 10) / 10;

        // Update temperature display
        const temperatureValue = document.querySelector('.temperature-value');
        if (temperatureValue) {
            temperatureValue.textContent = `${this.devices.climate.thermostat.temperature}°C`;
        }

        // Simulate motion sensor activity
        if (Math.random() < 0.1) { // 10% chance
            const sensors = Object.keys(this.devices.security['motion-sensors']);
            const randomSensor = sensors[Math.floor(Math.random() * sensors.length)];
            this.devices.security['motion-sensors'][randomSensor] = true;
            
            // Reset after 3 seconds
            setTimeout(() => {
                this.devices.security['motion-sensors'][randomSensor] = false;
                this.updateMotionSensors();
            }, 3000);
            
            this.updateMotionSensors();
        }

        // Simulate CO2 changes
        this.simulateCO2Changes();

        // Simulate energy consumption changes
        this.updateEnergyConsumption();
    }

    updateMotionSensors() {
        const sensorItems = document.querySelectorAll('.sensor-item');
        sensorItems.forEach((item, index) => {
            const sensors = Object.keys(this.devices.security['motion-sensors']);
            const sensorName = sensors[index];
            const sensorStatus = item.querySelector('.sensor-status');
            
            if (this.devices.security['motion-sensors'][sensorName]) {
                sensorStatus.textContent = 'Движение обнаружено';
                sensorStatus.classList.remove('inactive');
                sensorStatus.classList.add('active');
            } else {
                sensorStatus.textContent = 'Нет движения';
                sensorStatus.classList.remove('active');
                sensorStatus.classList.add('inactive');
            }
        });
    }

    updateEnergyConsumption() {
        // Simulate energy consumption changes
        const baseConsumption = 1.2;
        const variation = (Math.random() - 0.5) * 0.4; // ±0.2 kW
        const newConsumption = Math.max(0.5, baseConsumption + variation);
        
        // Update energy displays
        const energyValues = document.querySelectorAll('.energy-value-large');
        energyValues.forEach(value => {
            if (value.textContent.includes('kW')) {
                value.textContent = `${newConsumption.toFixed(1)} kW`;
            }
        });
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
        
        // Update CO2 status
        const statusText = document.querySelector('.co2-status-text');
        if (statusText) {
            if (co2Value <= 500) {
                statusText.textContent = 'Норма';
                statusText.className = 'co2-status-text';
            } else if (co2Value <= 1000) {
                statusText.textContent = 'Повышен';
                statusText.className = 'co2-status-text warning';
            } else {
                statusText.textContent = 'Опасно';
                statusText.className = 'co2-status-text danger';
            }
        }
        
        // Update CO2 chart
        const co2Fill = document.querySelector('.co2-fill');
        if (co2Fill) {
            const percentage = Math.min((co2Value / 1500) * 100, 100);
            co2Fill.style.width = `${percentage}%`;
        }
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

    showSensorsModal(type) {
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
        
        // Clear and populate sensor list
        sensorList.innerHTML = '';
        
        const sensors = this.sensors[type] || [];
        sensors.forEach(sensor => {
            const sensorItem = document.createElement('div');
            sensorItem.className = 'sensor-item';
            sensorItem.style.cursor = 'pointer';
            
            const statusIcon = sensor.status === 'online' ? 'fa-circle' : 'fa-circle';
            const statusColor = sensor.status === 'online' ? '#4caf50' : '#f44336';
            
            sensorItem.innerHTML = `
                <div class="sensor-info">
                    <div class="sensor-name">${sensor.name}</div>
                    <div class="sensor-location">${sensor.location}</div>
                </div>
                <div class="sensor-value">${sensor.value}</div>
                <div class="sensor-chart-icon">
                    <i class="fas fa-chart-line"></i>
                </div>
            `;
            
            // Добавляем обработчик клика для открытия графика
            sensorItem.addEventListener('click', () => {
                this.showSensorChart(type, sensor.name, sensor.location);
            });
            
            sensorList.appendChild(sensorItem);
        });
        
        // Show modal
        modal.style.display = 'block';
        document.body.style.overflow = 'hidden';
    }

    initializeDeviceGrid() {
        // Initialize with default value from slider
        const slider = document.getElementById('device-count-slider');
        if (slider) {
            this.updateDeviceGrid(slider.value);
        }
        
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
        if (this.currentChart) {
            this.currentChart.destroy();
            this.currentChart = null;
        }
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
            const slider = document.getElementById('device-count-slider');
            if (slider) {
                this.updateDeviceNames(deviceElement, parseInt(slider.value));
            }
            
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

    showDevicesModal(status) {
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
        
        // Filter devices by status
        const devices = this.networkDevices.filter(device => device.status === status);
        
        // Clear and populate devices list
        devicesList.innerHTML = '';
        
        devices.forEach(device => {
            const deviceItem = document.createElement('div');
            deviceItem.className = `device-item ${status}-device`;
            deviceItem.dataset.deviceId = device.id;
            
            // Handle empty or null device names
            const displayName = device.name && device.name.trim() ? device.name : 'Новое устройство';
            
            deviceItem.innerHTML = `
                <div class="device-info">
                    <div class="device-name">${displayName}</div>
                    <div class="device-id">ID: ${device.id}</div>
                    <div class="device-details">
                        ${status === 'online' ? 
                            `<i class="fas fa-network-wired"></i> ${device.ip}` : 
                            `<i class="fas fa-clock"></i> ${device.lastSeen || 'Неизвестно'}`
                        }
                    </div>
                </div>
                <div class="device-actions">
                    <button class="rename-device-btn" data-device-id="${device.id}" title="Переименовать устройство">
                        <i class="fas fa-edit"></i>
                    </button>
                    ${status === 'offline' ? `
                        <button class="delete-device-btn" data-device-id="${device.id}" title="Удалить устройство">
                            <i class="fas fa-trash"></i>
                        </button>
                    ` : ''}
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

    deleteDevice(deviceId) {
        const device = this.networkDevices.find(d => d.id === deviceId);
        if (!device) return;
        
        // Show confirmation dialog
        const confirmed = confirm(`Вы уверены, что хотите удалить устройство "${device.name}"?`);
        
        if (confirmed) {
            // Remove device from array
            this.networkDevices = this.networkDevices.filter(d => d.id !== deviceId);
            
            // Update network stats
            this.updateNetworkStats();
            
            // Close modal and show notification
            this.closeDevicesModal();
            this.showNotification(`Устройство "${device.name}" удалено`);
            
            // Refresh the modal if it was showing devices of the same status
            const currentModal = document.getElementById('devices-modal');
            if (currentModal && currentModal.style.display === 'block') {
                const modalTitle = document.getElementById('devices-modal-title');
                if (modalTitle) {
                    const status = modalTitle.textContent.includes('Онлайн') ? 'online' : 'offline';
                    this.showDevicesModal(status);
                }
            }
        }
    }

    renameDevice(deviceId) {
        const device = this.networkDevices.find(d => d.id === deviceId);
        if (!device) return;

        const currentName = device.name && device.name.trim() ? device.name : 'Новое устройство';
        const newName = prompt(`Введите новое имя для устройства:`, currentName);
        
        if (newName !== null && newName.trim() !== '') {
            device.name = newName.trim();
            
            // Refresh the modal if it's open
            const modal = document.getElementById('devices-modal');
            if (modal && modal.style.display === 'block') {
                const modalTitle = modal.querySelector('.modal-title');
                const status = modalTitle.textContent.includes('Онлайн') ? 'online' : 'offline';
                this.showDevicesModal(status);
            }
            
            // Show notification
            this.showNotification(`Устройство переименовано в "${device.name}"`);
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
    toggleClimateCard(device) {
        const deviceCard = document.querySelector(`[data-device="${device}"]`);
        if (!deviceCard) return;

        // Toggle device state
        if (this.devices.climate[device]) {
            this.devices.climate[device].on = !this.devices.climate[device].on;
            const isOn = this.devices.climate[device].on;

            // Update UI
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
    }

    // Методы для работы с графиками
    showSensorChart(type, sensorName, sensorLocation) {
        this.currentSensorType = type;
        this.currentSensorName = sensorName;
        this.currentSensorLocation = sensorLocation;
        
        // Устанавливаем заголовок модального окна
        const modalTitle = document.getElementById('charts-modal-title');
        modalTitle.textContent = `График ${this.getSensorTypeTitle(type)} - ${sensorName}`;
        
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
        const timeframe = document.getElementById('chart-timeframe').value;
        const granularity = document.getElementById('chart-granularity').value;
        
        try {
            // Показываем индикатор загрузки
            this.showChartLoading();
            
            // Генерируем тестовые данные
            const data = await this.generateHistoricalData(
                this.currentSensorType, 
                timeframe, 
                granularity
            );
            
            // Создаем график
            this.createChart(data);
            
            // Обновляем статистику
            this.updateChartStats(data);
            
        } catch (error) {
            console.error('Ошибка загрузки данных графика:', error);
            this.showChartError();
        }
    }

    showChartLoading() {
        const chartContainer = document.querySelector('.chart-container');
        chartContainer.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: center; height: 100%; color: var(--text-secondary);">
                <i class="fas fa-spinner fa-spin" style="margin-right: 10px;"></i>
                Загрузка данных...
            </div>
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
            '1day': 24 * 60 * 60 * 1000,
            '3days': 3 * 24 * 60 * 60 * 1000,
            '1week': 7 * 24 * 60 * 60 * 1000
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
        } else if (timeSpan < 12 * 60 * 60 * 1000) { // Менее 12 часов
            return '5min';
        } else if (timeSpan < 3 * 24 * 60 * 60 * 1000) { // Менее 3 дней
            return '15min';
        } else if (timeSpan < 7 * 24 * 60 * 60 * 1000) { // Менее недели
            return '1hour';
        } else {
            return '6hours';
        }
    }

    createChart(chartData) {
        const ctx = document.getElementById('sensor-chart');
        if (!ctx) return;
        
        // Уничтожаем предыдущий график, если он существует
        if (this.currentChart) {
            this.currentChart.destroy();
        }
        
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
        
        // Сохраняем исходные данные для динамического обновления
        this.fullChartData = chartData;
        
        this.currentChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: chartData.labels,
                datasets: [{
                    label: this.getSensorTypeTitle(chartData.type),
                    data: chartData.data,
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
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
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
                },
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
                }
            }
        });
        
        // Добавляем обработчик изменения масштаба
        this.currentChart.options.plugins.zoom.zoom.onZoom = ({chart}) => {
            this.handleZoomChange(chart);
        };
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
        const stats = this.calculateStats(chartData.data);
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
        const min = Math.min(...data);
        const max = Math.max(...data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        const current = data[data.length - 1];
        
        return {
            min: Math.round(min * 10) / 10,
            max: Math.round(max * 10) / 10,
            avg: Math.round(avg * 10) / 10,
            current: Math.round(current * 10) / 10
        };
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
            // Показываем индикатор загрузки
            this.showChartLoading();
            
            // Генерируем данные для зумленного диапазона
            const data = await this.generateHistoricalData(
                this.currentSensorType,
                'custom', // кастомный период
                granularity,
                new Date(startTime),
                new Date(endTime)
            );
            
            // Обновляем график с новыми данными
            if (this.currentChart) {
                this.currentChart.data.datasets[0].data = data.data;
                this.currentChart.update('none'); // обновляем без анимации
                
                // Обновляем статистику
                this.updateChartStats(data);
            }
            
        } catch (error) {
            console.error('Ошибка загрузки зумленных данных:', error);
            this.showChartError();
        }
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
        // Load sample notifications for demonstration
        this.notifications = [
            {
                id: '1',
                type: 'Security',
                message: 'Движение обнаружено в прихожей',
                severity: 2,
                occurredAt: Date.now() - 300000, // 5 minutes ago
                isViewed: false,
                deviceId: 'motion-sensor-hallway'
            },
            {
                id: '2',
                type: 'Climate',
                message: 'Температура в спальне выше нормы',
                severity: 3,
                occurredAt: Date.now() - 600000, // 10 minutes ago
                isViewed: false,
                deviceId: 'thermostat-bedroom'
            },
            {
                id: '3',
                type: 'System',
                message: 'Обновление системы завершено',
                severity: 4,
                occurredAt: Date.now() - 900000, // 15 minutes ago
                isViewed: false
            }
        ];
        console.log('loadNotifications: loaded', this.notifications.length, 'notifications');
        this.renderNotifications();
        this.updateNotificationCounter();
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

    // Weather city switching methods
    initWeatherCitySwitching() {
        const prevBtn = document.getElementById('prev-city');
        const nextBtn = document.getElementById('next-city');
        const cityDots = document.querySelectorAll('.city-dot');

        // Check if weather elements exist
        if (!prevBtn || !nextBtn || cityDots.length === 0) {
            console.log('Weather elements not found, skipping initialization');
            return;
        }

        console.log('Initializing weather city switching...'); // Debug log

        // Remove existing event listeners to avoid duplicates
        const newPrevBtn = prevBtn.cloneNode(true);
        const newNextBtn = nextBtn.cloneNode(true);
        prevBtn.parentNode.replaceChild(newPrevBtn, prevBtn);
        nextBtn.parentNode.replaceChild(newNextBtn, nextBtn);

        // Add event listeners
        newPrevBtn.addEventListener('click', () => {
            console.log('Previous city clicked'); // Debug log
            this.switchCity(-1);
        });

        newNextBtn.addEventListener('click', () => {
            console.log('Next city clicked'); // Debug log
            this.switchCity(1);
        });

        // Re-query city dots after potential DOM changes
        const newCityDots = document.querySelectorAll('.city-dot');
        newCityDots.forEach((dot, index) => {
            const newDot = dot.cloneNode(true);
            dot.parentNode.replaceChild(newDot, dot);
            newDot.addEventListener('click', () => {
                console.log('City dot clicked:', index); // Debug log
                this.switchToCity(index);
            });
        });

        // Initialize with first city
        this.updateWeatherDisplay();
        this.updateCityNavigation();
    }

    // Energy charts methods
    initEnergyCharts() {
        // Initialize energy charts modal
        const energyModal = document.getElementById('energy-charts-modal');
        const energyModalClose = document.getElementById('energy-charts-modal-close');
        
        if (energyModalClose) {
            energyModalClose.addEventListener('click', () => {
                energyModal.style.display = 'none';
            });
        }

        // Close modal when clicking outside
        if (energyModal) {
            energyModal.addEventListener('click', (e) => {
                if (e.target === energyModal) {
                    energyModal.style.display = 'none';
                }
            });
        }

        // Initialize energy page chart
        this.initEnergyPageChart();
    }

    initEnergyPageChart() {
        const canvas = document.getElementById('energy-page-chart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        
        // Generate sample energy consumption data
        const data = this.generateEnergyData('1week');
        
        this.energyPageChart = new Chart(ctx, {
            type: 'line',
            data: {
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
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)'
                        }
                    },
                    x: {
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)'
                        }
                    }
                }
            }
        });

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
        if (!this.energyPageChart) return;
        
        const timeframe = document.getElementById('energy-page-timeframe')?.value || '1week';
        const data = this.generateEnergyData(timeframe);
        
        this.energyPageChart.data.labels = data.labels;
        this.energyPageChart.data.datasets[0].data = data.values;
        this.energyPageChart.update();
    }

    openEnergyChart(type) {
        console.log('openEnergyChart called with type:', type); // Debug log
        const modal = document.getElementById('energy-charts-modal');
        const title = document.getElementById('energy-charts-modal-title');
        
        console.log('Modal element:', modal); // Debug log
        console.log('Title element:', title); // Debug log
        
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
            
            console.log('Energy chart modal opened'); // Debug log
        } else {
            console.error('Energy chart modal or title element not found');
        }
    }

    initEnergyModalChart(type) {
        const canvas = document.getElementById('energy-chart');
        if (!canvas) return;

        // Destroy existing chart if it exists
        if (this.energyModalChart) {
            this.energyModalChart.destroy();
        }

        const ctx = canvas.getContext('2d');
        const data = this.generateEnergyData('1week');
        
        this.energyModalChart = new Chart(ctx, {
            type: 'line',
            data: {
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
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)'
                        }
                    },
                    x: {
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)'
                        }
                    }
                },
                plugins: {
                    zoom: {
                        zoom: {
                            wheel: {
                                enabled: true,
                            },
                            pinch: {
                                enabled: true
                            },
                            mode: 'x',
                        },
                        pan: {
                            enabled: true,
                            mode: 'x',
                        }
                    }
                }
            }
        });
    }

    switchCity(direction) {
        console.log('switchCity called with direction:', direction); // Debug log
        const newIndex = this.currentCityIndex + direction;
        console.log('Current index:', this.currentCityIndex, 'New index:', newIndex); // Debug log
        if (newIndex >= 0 && newIndex < this.cities.length) {
            this.switchToCity(newIndex);
        }
    }

    switchToCity(index) {
        if (index < 0 || index >= this.cities.length) return;

        const oldIndex = this.currentCityIndex;
        this.currentCityIndex = index;

        // Determine animation direction
        const direction = index > oldIndex ? 'right' : 'left';
        
        // Apply slide out animation
        const weatherContent = document.querySelector('.weather-content');
        if (weatherContent) {
            weatherContent.classList.add(`slide-out-${direction}`);
            
            // After slide out, update content and slide in
            setTimeout(() => {
                this.updateWeatherDisplay();
                weatherContent.classList.remove(`slide-out-${direction}`);
                weatherContent.classList.add(`slide-in-${direction}`);
                
                // Remove slide in class after animation
                setTimeout(() => {
                    weatherContent.classList.remove(`slide-in-${direction}`);
                }, 500);
            }, 300);
        } else {
            this.updateWeatherDisplay();
        }

        this.updateCityNavigation();
    }

    updateWeatherDisplay() {
        const city = this.cities[this.currentCityIndex];
        console.log('Updating weather display for city:', city.name); // Debug log
        
        // Update city name
        const cityNameElement = document.querySelector('#current-city span');
        if (cityNameElement) {
            cityNameElement.textContent = city.name;
            console.log('Updated city name to:', city.name); // Debug log
        } else {
            console.log('City name element not found'); // Debug log
        }

        // Update temperature
        const tempElement = document.getElementById('current-temp');
        if (tempElement) {
            tempElement.textContent = `${city.temperature}°C`;
            console.log('Updated temperature to:', city.temperature); // Debug log
        } else {
            console.log('Temperature element not found'); // Debug log
        }

        // Update feels like temperature
        const feelsLikeElement = document.querySelector('.temp-feels');
        if (feelsLikeElement) {
            feelsLikeElement.textContent = `Ощущается как ${city.feelsLike}°C`;
            console.log('Updated feels like to:', city.feelsLike); // Debug log
        } else {
            console.log('Feels like element not found'); // Debug log
        }

        // Update weather icon
        const weatherIcon = document.querySelector('.weather-icon');
        if (weatherIcon) {
            weatherIcon.className = `weather-icon ${city.weatherClass}`;
            const iconElement = weatherIcon.querySelector('i');
            if (iconElement) {
                iconElement.className = `fas fa-${city.icon}`;
                console.log('Updated weather icon to:', city.icon); // Debug log
            }
        } else {
            console.log('Weather icon element not found'); // Debug log
        }

        // Update weather details
        const details = document.querySelectorAll('.weather-detail');
        if (details.length >= 4) {
            details[0].querySelector('span').textContent = `Видимость: ${city.visibility} км`;
            details[1].querySelector('span').textContent = `Влажность: ${city.humidity}%`;
            details[2].querySelector('span').textContent = `Ветер: ${city.windSpeed} км/ч`;
            details[3].querySelector('span').textContent = `Давление: ${city.pressure} гПа`;
            console.log('Updated weather details'); // Debug log
        } else {
            console.log('Weather details elements not found, found:', details.length); // Debug log
        }
    }

    updateCityNavigation() {
        const prevBtn = document.getElementById('prev-city');
        const nextBtn = document.getElementById('next-city');
        const cityDots = document.querySelectorAll('.city-dot');

        // Update navigation buttons
        if (prevBtn) {
            prevBtn.disabled = this.currentCityIndex === 0;
        }
        if (nextBtn) {
            nextBtn.disabled = this.currentCityIndex === this.cities.length - 1;
        }

        // Update dots
        cityDots.forEach((dot, index) => {
            dot.classList.toggle('active', index === this.currentCityIndex);
        });
    }

    // Weather city switching methods - NEW VERSION
    initWeatherCitySwitchingNew() {
        console.log('initWeatherCitySwitchingNew called');
        const prevBtn = document.getElementById('prev-city');
        const nextBtn = document.getElementById('next-city');
        const cityDots = document.querySelectorAll('.city-dot');

        if (!prevBtn || !nextBtn || cityDots.length === 0) {
            console.log('Weather elements not found, skipping initialization');
            return;
        }

        // Previous city button
        prevBtn.addEventListener('click', () => {
            console.log('Previous city clicked');
            this.switchCity('prev');
        });

        // Next city button
        nextBtn.addEventListener('click', () => {
            console.log('Next city clicked');
            this.switchCity('next');
        });

        // City dots
        cityDots.forEach((dot, index) => {
            dot.addEventListener('click', () => {
                console.log('City dot clicked:', index);
                this.switchToCity(index);
            });
        });

        this.updateWeatherDisplay();
        this.updateCityNavigation();
    }

    // Energy charts methods - NEW VERSION
    initEnergyChartsNew() {
        console.log('initEnergyChartsNew called');
        const energyModal = document.getElementById('energy-charts-modal');
        const energyModalClose = document.getElementById('energy-charts-modal-close');
        
        if (energyModalClose) {
            energyModalClose.addEventListener('click', () => {
                energyModal.style.display = 'none';
            });
        }

        if (energyModal) {
            energyModal.addEventListener('click', (e) => {
                if (e.target === energyModal) {
                    energyModal.style.display = 'none';
                }
            });
        }

        this.initEnergyPageChart();
    }

    openEnergyChartNew(type) {
        console.log('openEnergyChartNew called with type:', type);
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
            
            setTimeout(() => {
                this.initEnergyModalChart(type);
            }, 100);
        }
    }

    initEnergyPageChart() {
        const canvas = document.getElementById('energy-page-chart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const data = this.generateEnergyData('1week');
        
        this.energyPageChart = new Chart(ctx, {
            type: 'line',
            data: {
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
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)'
                        }
                    },
                    x: {
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)'
                        }
                    }
                }
            }
        });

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
                interval = 60 * 60 * 1000;
                count = 24;
                break;
            case '3days':
                interval = 4 * 60 * 60 * 1000;
                count = 18;
                break;
            case '1week':
                interval = 24 * 60 * 60 * 1000;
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
            
            const baseConsumption = 1.2;
            const variation = (Math.random() - 0.5) * 0.8;
            const timeVariation = Math.sin((i / count) * Math.PI * 2) * 0.3;
            values.push(Math.max(0, baseConsumption + variation + timeVariation));
        }

        return { labels, values };
    }

    refreshEnergyPageChart() {
        if (!this.energyPageChart) return;
        
        const timeframe = document.getElementById('energy-page-timeframe')?.value || '1week';
        const data = this.generateEnergyData(timeframe);
        
        this.energyPageChart.data.labels = data.labels;
        this.energyPageChart.data.datasets[0].data = data.values;
        this.energyPageChart.update();
    }

    initEnergyModalChart(type) {
        const canvas = document.getElementById('energy-chart');
        if (!canvas) return;

        if (this.energyModalChart) {
            this.energyModalChart.destroy();
        }

        const ctx = canvas.getContext('2d');
        const data = this.generateEnergyData('1week');
        
        this.energyModalChart = new Chart(ctx, {
            type: 'line',
            data: {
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
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)'
                        }
                    },
                    x: {
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)'
                        }
                    }
                }
            }
        });
    }
}

// Initialize dashboard and notifications system
let dashboard;
let notificationsSystem;

    // Initialize the dashboard
document.addEventListener('DOMContentLoaded', () => {
    dashboard = new SmartHomeDashboard();
    window.dashboard = dashboard; // Also set on window for global access
    notificationsSystem = new NotificationsSystem();
    window.notificationsSystem = notificationsSystem; // Also set on window for global access
    
    // Debug: Check if methods exist
    console.log('Dashboard object:', dashboard);
    console.log('initWeatherCitySwitching method:', typeof dashboard.initWeatherCitySwitching);
    console.log('initEnergyCharts method:', typeof dashboard.initEnergyCharts);
    
    // Initialize weather city switching
    setTimeout(() => {
        if (window.dashboard && typeof window.dashboard.initWeatherCitySwitchingNew === 'function') {
            window.dashboard.initWeatherCitySwitchingNew();
        } else {
            console.error('Dashboard or initWeatherCitySwitchingNew method not found');
            console.log('Available methods:', Object.getOwnPropertyNames(window.dashboard.__proto__));
        }
    }, 100);

    // Initialize energy charts
    setTimeout(() => {
        if (window.dashboard && typeof window.dashboard.initEnergyChartsNew === 'function') {
            window.dashboard.initEnergyChartsNew();
        } else {
            console.error('Dashboard or initEnergyChartsNew method not found');
            console.log('Available methods:', Object.getOwnPropertyNames(window.dashboard.__proto__));
        }
        
        // Add click handlers for energy items - use event delegation
        document.addEventListener('click', (e) => {
            if (e.target.closest('.clickable-energy')) {
                const energyItem = e.target.closest('.clickable-energy');
                const type = energyItem.getAttribute('data-type');
                console.log('Energy item clicked:', type); // Debug log
                if (window.dashboard && window.dashboard.openEnergyChartNew) {
                    window.dashboard.openEnergyChartNew(type);
                } else {
                    console.error('Dashboard or openEnergyChartNew method not found');
                }
            }
        });
    }, 200);
});