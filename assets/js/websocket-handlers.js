// Каталог световых эффектов. Идентификаторы совпадают с protocol.GetEffectID
// на сервере — при добавлении эффекта правится и binary.go, и прошивка ленты.
// Три первых вынесены на карточку кнопками, остальные живут в выпадающем списке.
const BUTTON_EFFECTS = ['none', 'fade', 'rainbow'];

const EFFECT_BUTTONS = [
    { id: 'none', label: 'Выкл', icon: 'fa-ban' },
    { id: 'fade', label: 'Перетекание', icon: 'fa-adjust' },
    { id: 'rainbow', label: 'Радуга', icon: 'fa-palette' }
];

const EFFECT_OPTIONS = [
    { id: 'fire', label: 'Пламя' },
    { id: 'wave', label: 'Волна' },
    { id: 'breathing', label: 'Дыхание' },
    { id: 'running', label: 'Бегущий' },
    { id: 'static', label: 'Статический' },
    { id: 'pulse', label: 'Пульсация' },
    { id: 'chase', label: 'Преследование' },
    { id: 'twinkle', label: 'Мерцание' },
    { id: 'confetti', label: 'Конфетти' },
    { id: 'comet', label: 'Комета' },
    { id: 'aurora', label: 'Сияние' },
    { id: 'sparkle', label: 'Искры' },
    { id: 'lightning', label: 'Молния' },
    { id: 'bubbles', label: 'Пузыри' },
    { id: 'glitch', label: 'Глитч' },
    { id: 'prism', label: 'Призма' },
    { id: 'stars', label: 'Звёзды' }
];

// Режимы термостата: код сервера (uint8) -> идентификатор в разметке.
// Обратное преобразование — SmartHomeDashboard.getThermostatModeNumber().
const THERMOSTAT_MODES = {
    0: 'auto',
    1: 'cool',
    2: 'dehumidify',
    3: 'heat',
    255: 'disabled'
};

class WebSocketDataHandlers {
    constructor() {
        this.pageHandlers = {
            'dashboard': this.handleDashboardData.bind(this),
            'lighting': this.handleLightingData.bind(this),
            'lights': this.handleLightingData.bind(this), // alias for lights-view
            'climate': this.handleClimateData.bind(this),
            'devices': this.handleDevicesData.bind(this),
            'safety': this.handleSafetyData.bind(this),
            'security': this.handleSafetyData.bind(this), // alias for security-view
            'energy': this.handleEnergyData.bind(this),
            'notifications': this.handleNotificationsData.bind(this),
            'automation': this.handleAutomationData.bind(this),
            'weather': this.handleWeatherData.bind(this)
        };
    }

    processPageData(pageId, data) {
        console.log(`Processing ${pageId} page data:`, data);
        console.log(`Available handlers:`, Object.keys(this.pageHandlers));
        
        const handler = this.pageHandlers[pageId];
        if (handler) {
            console.log(`Calling handler for ${pageId}`);
            handler(data);
        } else {
            console.warn(`No handler found for page: ${pageId}`);
        }
    }

    handleDashboardData(data) {
        console.log('Handling dashboard data:', data);
        
        if (data.climate) {
            this.updateElement('.climate-overview .climate-item[data-type="temperature"] .climate-value', `${data.climate.temp}°${data.climate.temp_unit}`);
            this.updateElement('.climate-overview .climate-item[data-type="humidity"] .climate-value', `${data.climate.humidity}%`);
            this.updateElement('.climate-overview .climate-item[data-type="co2"] .climate-value', `${data.climate.co2} ppm`);
        }
        
        if (data.energy) {
            this.updateElement('.energy-usage .energy-item[data-type="current"] .energy-value',
                this.formatPower(data.energy.consumption_current));
            this.updateElement('.energy-usage .energy-item[data-type="daily"] .energy-value',
                this.formatEnergy(data.energy.consumption_today));
            this.updateElement('.energy-usage .energy-item[data-type="monthly"] .energy-value',
                this.formatEnergy(data.energy.consumption_month));
        }
        
        if (data.safety) {
            const safetyModeText = this.getSafetyModeText(data.safety.mode_current);
            const doorsStatus = data.safety.is_doors_locked ? 'Двери закрыты' : 'Двери открыты';
            this.updateElement('.security-status .security-item:first-child span', safetyModeText);
            this.updateElement('.security-status .security-item:last-child span', doorsStatus);
        }
        
        if (data.network) {
            this.updateElement('#online-devices', data.network.devices_online);
            this.updateElement('#offline-devices', data.network.devices_offline);
            this.updateElement('#network-ping', `${data.network.ping} мс`);
            // Stability comes as float32 already in percentage (0.0-100.0)
            this.updateElement('#network-stability', `${data.network.stability.toFixed(1)}%`);
        }
        
        if (data.activity) {
            this.updateActivityFeed(data.activity);
        }
        
        if (data.actions) {
            this.updateQuickActions(data.actions);
        }
    }

    handleLightingData(data) {
        console.log('Handling lighting data:', data);
        
        if (data.rooms) {
            const lightsGrid = document.querySelector('#lights-grid');
            if (!lightsGrid) return;
            
            const existingCards = lightsGrid.querySelectorAll('.light-card');
            const hasExistingCards = existingCards.length > 0;
            
            if (hasExistingCards) {
                // Update existing cards
                data.rooms.forEach(room => {
                    this.updateRoomLighting(room);
                });
                
                // Remove cards that are no longer in the data
                const existingRoomIds = new Set(data.rooms.map(r => r.id));
                existingCards.forEach(card => {
                    const roomId = card.dataset.roomId;
                    if (roomId && !existingRoomIds.has(roomId)) {
                        card.remove();
                    }
                });
                
                // Add new rooms that don't have cards yet
                const existingCardIds = new Set(Array.from(existingCards).map(card => card.dataset.roomId));
                data.rooms.forEach(room => {
                    if (!existingCardIds.has(room.id)) {
                        this.generateLightCard(room);
                    }
                });
            } else {
                // First load: clear and generate all cards
                lightsGrid.innerHTML = '';
                data.rooms.forEach(room => {
                    this.generateLightCard(room);
                });
            }
        }
    }

    generateLightCard(room) {
        const lightsGrid = document.querySelector('#lights-grid');
        if (!lightsGrid) return;

        const colorHex = this.rgbToHex(room.color_current);
        const storedPaletteColor = window.dashboard?.getStoredPaletteColor?.(room.id);
        const currentCircleHex = storedPaletteColor || colorHex;
        const currentCircleActiveClass = currentCircleHex === colorHex ? 'active' : '';

        // Яркость: сервер отдаёт байт 0-255; если поля нет — считаем свет выключенным
        const brightnessRaw = (room.brightness !== undefined && room.brightness !== null)
            ? room.brightness
            : (room.is_enabled ? 191 : 0);
        const brightnessPercent = this.brightnessToPercent(brightnessRaw);

        const currentEffect = room.effect_current || 'none';
        
        const cardHTML = `
            <div class="device-card light-card" data-room-id="${room.id}">
                <div class="device-header">
                    <h3>${room.name}</h3>
                    <div class="device-status">
                        <span class="status-indicator ${room.is_enabled ? 'active' : 'inactive'}"></span>
                        <span>${room.is_enabled ? 'Включено' : 'Выключено'}</span>
                    </div>
                </div>
                <div class="device-controls">
                    <div class="brightness-control">
                        <label>Яркость</label>
                        <input type="range" class="brightness-slider" min="0" max="100" value="${brightnessPercent}" data-room-id="${room.id}">
                        <span class="brightness-value">${brightnessPercent}%</span>
                    </div>
                    <div class="color-control">
                        <label>Цвет</label>
                        <div class="color-picker-container">
                            <div class="color-picker">
                                <div class="color-option current ${currentCircleActiveClass}" data-color="${currentCircleHex}" style="background-color: ${currentCircleHex};" title="Текущий цвет"></div>
                                <div class="color-option ${colorHex === '#ffffff' ? 'active' : ''}" data-color="#ffffff" style="background: #ffffff;" title="Белый"></div>
                                <div class="color-option ${colorHex === '#000000' ? 'active' : ''}" data-color="#000000" style="background: #000000;" title="Черный"></div>
                                <div class="color-option ${colorHex === '#a55eea' ? 'active' : ''}" data-color="#a55eea" style="background: #a55eea;" title="Фиолетовый"></div>
                                <div class="color-option ${colorHex === '#f9ca24' ? 'active' : ''}" data-color="#f9ca24" style="background: #f9ca24;" title="Желтый"></div>
                                <input type="color" class="color-input" value="${colorHex}" title="Выбор цвета">
                            </div>
                        </div>
                    </div>
                    <div class="effects-control">
                        <label>Эффекты</label>
                        <div class="effects-buttons">
                            ${this.renderEffectButtons(currentEffect)}
                            <select class="effect-select" data-room-id="${room.id}">
                                ${this.renderEffectOptions(currentEffect)}
                            </select>
                        </div>
                    </div>
                    <div class="effect-speed-control" style="display: ${currentEffect !== 'none' ? 'block' : 'none'};">
                        <label>Скорость эффекта</label>
                        <input type="range" class="effect-speed-slider" min="1" max="100" value="50" data-room-id="${room.id}">
                        <span class="effect-speed-value">50</span>
                    </div>
                </div>
                <div class="device-actions">
                    <button class="device-btn toggle-btn" data-device="${room.id}">
                        <i class="fas fa-power-off"></i>
                    </button>
                </div>
            </div>
        `;
        
        lightsGrid.insertAdjacentHTML('beforeend', cardHTML);
    }

    renderEffectButtons(currentEffect) {
        return EFFECT_BUTTONS.map(effect => `
                            <button class="effect-btn ${currentEffect === effect.id ? 'active' : ''}" data-effect="${effect.id}">
                                <i class="fas ${effect.icon}"></i>
                                <span>${effect.label}</span>
                            </button>`).join('');
    }

    renderEffectOptions(currentEffect) {
        const isInList = EFFECT_OPTIONS.some(effect => effect.id === currentEffect);

        const options = EFFECT_OPTIONS.map(effect =>
            `<option value="${effect.id}" ${currentEffect === effect.id ? 'selected' : ''}>${effect.label}</option>`);

        return [`<option value="" ${isInList ? '' : 'selected'} disabled hidden>Остальные эффекты</option>`]
            .concat(options)
            .join('\n                                ');
    }

    updateRoomLighting(room) {
        // Find room card by id (preferred) or fallback to name
        let roomCard = document.querySelector(`#lights-view .light-card[data-room-id="${room.id}"]`);
        if (!roomCard) {
            const roomCards = document.querySelectorAll('#lights-view .light-card');
            for (let card of roomCards) {
                const nameEl = card.querySelector('.device-header h3');
                if (nameEl && nameEl.textContent.trim() === room.name) {
                    roomCard = card;
                    break;
                }
            }
        }

        if (!roomCard) return;
        
        const nameEl = roomCard.querySelector('.device-header h3');
        if (nameEl) nameEl.textContent = room.name;
        
        const statusEl = roomCard.querySelector('.device-status span:last-child');
        if (statusEl) {
            statusEl.textContent = room.is_enabled ? 'Включено' : 'Выключено';
        }
        
        const statusIndicator = roomCard.querySelector('.status-indicator');
        if (statusIndicator) {
            statusIndicator.classList.toggle('active', room.is_enabled);
        }
        
        if (room.color_current) {
            const colorInput = roomCard.querySelector('.color-input');
            const colorHex = this.rgbToHex(room.color_current);

            if (colorInput) {
                colorInput.value = colorHex;
            }
            
            const storedPaletteColor = window.dashboard?.getStoredPaletteColor?.(room.id);
            const currentCircleHex = storedPaletteColor || colorHex;
            const currentColorOption = roomCard.querySelector('.color-option.current');
            if (currentColorOption) {
                currentColorOption.style.backgroundColor = currentCircleHex;
                currentColorOption.dataset.color = currentCircleHex;
            }
            
            const colorOptions = roomCard.querySelectorAll('.color-option');
            colorOptions.forEach(option => {
                const optionColor = option.dataset.color;
                option.classList.toggle('active', optionColor === colorHex);
            });
        }

        // Always update brightness if it's provided, even if it's 0
        if (room.brightness !== undefined && room.brightness !== null) {
            const brightnessSlider = roomCard.querySelector('.brightness-slider');
            if (brightnessSlider) {
                const brightnessPercent = this.brightnessToPercent(room.brightness);
                brightnessSlider.value = brightnessPercent;
                const valueDisplay = roomCard.querySelector('.brightness-value');
                if (valueDisplay) valueDisplay.textContent = `${brightnessPercent}%`;
            }
        }
        
        const currentEffect = room.effect_current || 'none';
        
        // Update effect buttons (none, fade, rainbow)
        const effectButtons = roomCard.querySelectorAll('.effect-btn');
        effectButtons.forEach(btn => {
            if (btn.dataset.effect === currentEffect) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
        
        const effectSelect = roomCard.querySelector('.effect-select');
        if (effectSelect) {
            const selectOptions = Array.from(effectSelect.options);
            const isInSelect = selectOptions.some(opt => opt.value === currentEffect);
            
            if (isInSelect) {
                effectSelect.value = currentEffect;
            } else {
                // If effect is one of the button effects (none, fade, rainbow), reset select to first option
                if (['none', 'fade', 'rainbow'].includes(currentEffect)) {
                    effectSelect.value = effectSelect.options[0]?.value || '';
                }
            }
        }
        
        const speedControl = roomCard.querySelector('.effect-speed-control');
        if (speedControl) {
            speedControl.style.display = currentEffect !== 'none' ? 'block' : 'none';
        }
        
        if (room.effect_speed !== undefined) {
            const speedSlider = roomCard.querySelector('.effect-speed-slider');
            const speedValue = roomCard.querySelector('.effect-speed-value');
            if (speedSlider) {
                speedSlider.value = room.effect_speed;
            }
            if (speedValue) {
                speedValue.textContent = room.effect_speed;
            }
        }
    }

    handleClimateData(data) {
        console.log('Handling climate data:', data);
        
        if (!data || !data.thermostat && !data.humidifier && !data.co2) {
            console.warn('No climate data received, hiding page or showing empty state');
            return;
        }
        
        if (data.thermostat) {
            const t = data.thermostat;
            this.updateElement('#climate-view .temperature-value', `${t.temp_current}°${t.temp_unit}`);
            this.updateElement('#climate-view .temperature-target-value', `${t.temp_target}°${t.temp_unit}`);
            
            // Update thermostat mode buttons
            // Mode is uint8: 0=auto, 1=cool, 2=dry, 3=heat, 255=disabled
            const modeString = THERMOSTAT_MODES[t.mode] !== undefined ? THERMOSTAT_MODES[t.mode] : 'auto';
            const isDisabled = t.mode === 255;
            
            const thermostatCard = document.querySelector('#climate-view [data-device="thermostat"]');
            if (thermostatCard) {
                const thermostatToggle = thermostatCard.querySelector('.toggle-btn');
                const statusIndicator = thermostatCard.querySelector('.status-indicator');
                const statusText = thermostatCard.querySelector('.device-status span:last-child');
                
                if (thermostatToggle) {
                    thermostatToggle.classList.toggle('off', isDisabled || !t.is_enabled);
                }
                
                if (statusIndicator) {
                    if (isDisabled || !t.is_enabled) {
                        statusIndicator.classList.remove('active');
                        statusIndicator.classList.add('inactive');
                    } else {
                        statusIndicator.classList.remove('inactive');
                        statusIndicator.classList.add('active');
                    }
                }
                
                if (statusText) {
                    statusText.textContent = (isDisabled || !t.is_enabled) ? 'Неактивен' : 'Активен';
                }
                
                if (isDisabled || !t.is_enabled) {
                    thermostatCard.classList.add('device-disabled');
                } else {
                    thermostatCard.classList.remove('device-disabled');
                }
                
                if (!isDisabled && t.is_enabled) {
                    const modeButtons = thermostatCard.querySelectorAll('.mode-btn');
                    modeButtons.forEach(btn => {
                        btn.classList.remove('active');
                        if (btn.dataset.mode === modeString) {
                            btn.classList.add('active');
                        }
                    });
                }
                
                const tempSlider = thermostatCard.querySelector('.temperature-slider');
                if (tempSlider) tempSlider.value = t.temp_target;
                
                if (window.dashboard && window.dashboard.devices && window.dashboard.devices.climate) {
                    const thermostat = window.dashboard.devices.climate.thermostat;
                    
                    // Save previous mode if transitioning from disabled to enabled
                    if (isDisabled) {
                        thermostat.on = false;
                        // Don't update mode when disabled, keep previous mode
                        // But if previousMode is not set, save current mode before disabling
                        if (!thermostat.previousMode && thermostat.mode) {
                            thermostat.previousMode = thermostat.mode;
                        }
                    } else {
                        // If was disabled and now enabled, previousMode should already be set
                        // Otherwise, save current mode as previousMode if it's different
                        if (thermostat.on === false && thermostat.previousMode) {
                            // Was disabled, now enabled - mode is already restored
                            thermostat.mode = modeString;
                            thermostat.on = true;
                        } else {
                            // Normal mode change - save current mode as previousMode
                            if (thermostat.mode && thermostat.mode !== modeString) {
                                thermostat.previousMode = thermostat.mode;
                            }
                            thermostat.mode = modeString;
                            thermostat.on = true;
                        }
                    }
                    thermostat.targetTemperature = t.temp_target;
                }
            }
        }
        
        if (data.humidifier) {
            const h = data.humidifier;
            this.updateElement('#climate-view .humidity-value', `${h.humidity_current}%`);
            this.updateElement('#climate-view .humidity-target-value', `${h.humidity_target}%`);
            
            const humidifierToggle = document.querySelector('#climate-view [data-device="humidifier"] .toggle-btn');
            if (humidifierToggle) {
                humidifierToggle.classList.toggle('off', !h.is_enabled);
            }
            
            const humiditySlider = document.querySelector('#climate-view .humidity-slider');
            if (humiditySlider) humiditySlider.value = h.humidity_target;
        }
        
        if (data.co2) {
            const c = data.co2;
            this.updateElement('#climate-view .co2-value', `${c.level_current} ppm`);
            this.updateElement('#climate-view .co2-target-value', `${c.level_target} ppm`);
            
            const thresholdDisplay = document.querySelector('#climate-view .threshold-display .threshold-value');
            if (thresholdDisplay) {
                thresholdDisplay.textContent = `${c.level_target} ppm`;
            }
            
            const thresholdSlider = document.querySelector('#climate-view .threshold-slider');
            if (thresholdSlider) {
                thresholdSlider.value = c.level_target;
            }
            
            const co2Toggle = document.querySelector('#climate-view [data-device="co2-sensor"] .toggle-btn');
            if (co2Toggle) {
                co2Toggle.classList.toggle('off', !c.is_enabled);
            }
            
            const co2State = window.dashboard?.devices?.climate?.['co2-sensor'];
            if (co2State) {
                co2State.co2 = c.level_current;
                co2State.threshold = c.level_target;
                co2State.on = c.is_enabled;
                window.dashboard.updateCO2Display();
            }
        }
    }

    handleDevicesData(data) {
        console.log('Handling devices data:', data);
        
        if (data.rooms) {
            const devicesGrid = document.querySelector('#devices-grid');
            if (devicesGrid) {
                devicesGrid.innerHTML = '';
            }
            
            data.rooms.forEach(room => {
                this.generateRoomSection(room);
            });
        }
    }

    generateRoomSection(room) {
        const devicesGrid = document.querySelector('#devices-grid');
        if (!devicesGrid) return;

        const devicesHTML = room.devices.map(device => `
            <div class="smart-device">
                <div class="device-header">
                    <h4>${device.name}</h4>
                    <div class="device-status ${device.is_online ? 'online' : 'offline'}">
                        <span>${device.is_enabled ? 'Включен' : 'Выключен'}</span>
                    </div>
                </div>
                <div class="device-actions">
                    <button class="device-btn toggle-btn ${device.is_enabled ? 'active' : ''}" data-device="${device.id}">
                        <i class="fas fa-power-off"></i>
                    </button>
                </div>
            </div>
        `).join('');

        const roomHTML = `
            <div class="room-section">
                <h3 class="room-title">
                    <i class="fas ${room.icon || 'fa-home'}"></i>
                    ${room.name}
                </h3>
                <div class="devices-row">
                    ${devicesHTML}
                </div>
            </div>
        `;
        
        devicesGrid.insertAdjacentHTML('beforeend', roomHTML);
    }

    handleSafetyData(data) {
        console.log('Handling safety data:', data);
        
        const securityGrid = document.querySelector('#security-grid');
        if (securityGrid) {
            securityGrid.innerHTML = '';
        }
        
        if (data.system) {
            this.generateSystemSecurityCard(data.system);
        }
        
        if (data.cameras) {
            data.cameras.forEach(camera => {
                this.generateCameraCard(camera);
            });
        }
        
        if (data.movement) {
            this.generateMovementSensorsCard(data.movement);
        }
    }

    generateSystemSecurityCard(system) {
        const securityGrid = document.querySelector('#security-grid');
        if (!securityGrid) return;

        const systemHTML = `
            <div class="device-card security-card">
                <div class="device-header">
                    <h3>Система безопасности</h3>
                    <div class="device-status">
                        <span class="status-indicator ${system.mode === 'disabled' ? 'inactive' : 'active'}"></span>
                        <span>${this.getSafetyModeText(system.mode)}</span>
                    </div>
                </div>
                <div class="device-controls">
                    <div class="security-mode">
                        <label>Режим</label>
                        <div class="mode-buttons">
                            <button class="mode-btn ${system.mode === 'disabled' ? 'active' : ''}" data-mode="disabled">Отключено</button>
                            <button class="mode-btn ${system.mode === 'active' ? 'active' : ''}" data-mode="active">Включено</button>
                            <button class="mode-btn ${system.mode === 'night' ? 'active' : ''}" data-mode="night">Ночной</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        securityGrid.insertAdjacentHTML('beforeend', systemHTML);
    }

    generateCameraCard(camera) {
        const securityGrid = document.querySelector('#security-grid');
        if (!securityGrid) return;

        const cameraHTML = `
            <div class="device-card security-card">
                <div class="device-header">
                    <h3>${camera.name}</h3>
                    <div class="device-status">
                        <span class="status-indicator ${camera.is_active ? 'active' : 'inactive'}"></span>
                        <span>${camera.is_active ? 'Онлайн' : 'Оффлайн'}</span>
                    </div>
                </div>
                <div class="camera-feed">
                    <div class="camera-placeholder">
                        <i class="fas fa-video"></i>
                        <span>${camera.name}</span>
                    </div>
                </div>
            </div>
        `;
        
        securityGrid.insertAdjacentHTML('beforeend', cameraHTML);
    }

    generateMovementSensorsCard(sensors) {
        const securityGrid = document.querySelector('#security-grid');
        if (!securityGrid) return;

        const sensorsHTML = sensors.map(sensor => {
            const hasMovement = sensor.last_movement && sensor.last_movement > 0;
            const movementText = hasMovement ? 
                `Движение: ${this.formatRelativeTime(new Date(sensor.last_movement * 1000))}` : 
                'Нет движения';
            
            return `
                <div class="sensor-item">
                    <i class="fas fa-walking"></i>
                    <span>${sensor.name}</span>
                    <span class="sensor-status ${hasMovement ? 'active' : 'inactive'}">${movementText}</span>
                </div>
            `;
        }).join('');

        const sensorsCardHTML = `
            <div class="device-card security-card">
                <div class="device-header">
                    <h3>Датчики движения</h3>
                    <div class="device-status">
                        <span class="status-indicator ${sensors.some(s => s.last_movement > 0) ? 'active' : 'inactive'}"></span>
                        <span>${sensors.some(s => s.last_movement > 0) ? 'Есть движение' : 'Нет движения'}</span>
                    </div>
                </div>
                <div class="sensor-list">
                    ${sensorsHTML}
                </div>
            </div>
        `;
        
        securityGrid.insertAdjacentHTML('beforeend', sensorsCardHTML);
    }

    handleEnergyData(data) {
        console.log('Handling energy data:', data);
        
        if (!data || !data.consumption && !data.chart && !data.category) {
            console.warn('No energy data received, hiding page or showing empty state');
            return;
        }
        
        if (data.consumption) {
            this.updateElement('#energy-view .energy-card:nth-child(1) .energy-value-large',
                this.formatPower(data.consumption.current));
            this.updateElement('#energy-view .energy-card:nth-child(2) .energy-value-large',
                this.formatEnergy(data.consumption.today));
            this.updateElement('#energy-view .energy-card:nth-child(3) .energy-value-large',
                this.formatEnergy(data.consumption.monthly));
        }
        
        if (data.chart && window.dashboard) {
            this.updateEnergyChart(data.chart);
        }
        
        if (data.category) {
            this.updateEnergyCategories(data.category);
        }
    }

    updateEnergyChart(chartData) {
        console.log('Updating energy chart with real data:', chartData);
        
        if (!window.dashboard || !chartData) return;
        
        // Все точки переводим в кВт одинаково — иначе на одной оси окажутся Вт и кВт
        const consumption = chartData.consumption || [];
        const values = consumption.map(w => (Number(w) || 0) / 1000);

        // Generate time labels from start_time and granularity
        const startTime = chartData.start_time * 1000; // Convert to milliseconds
        const granularity = chartData.granularity * 1000; // Convert to milliseconds
        const labels = [];
        
        for (let i = 0; i < consumption.length; i++) {
            const time = new Date(startTime + i * granularity);
            labels.push(time.toLocaleString('ru-RU', { 
                month: 'short', 
                day: 'numeric', 
                hour: '2-digit', 
                minute: '2-digit' 
            }));
        }
        
        // Запоминаем последние реальные данные: их переиспользуют
        // обновление графика по кнопке и модальное окно потребления
        window.dashboard.lastEnergyChartData = { labels, values };

        const chartInstance = window.dashboard.getChartInstance('energy-page-chart');

        if (chartInstance) {
            chartInstance.data.labels = labels;
            chartInstance.data.datasets[0].data = values;
            chartInstance.update();
        } else {
            window.dashboard.createUniversalChart(
                'energy-page-chart',
                window.dashboard.buildEnergyChartData(labels, values),
                window.dashboard.buildEnergyChartOptions()
            );
        }
    }

    updateEnergyCategories(categories) {
        const container = document.querySelector('#energy-categories');
        
        if (!container) {
            console.warn('Energy categories container not found');
            return;
        }
        
        container.innerHTML = '';
        
        categories.forEach(cat => {
            const catEl = document.createElement('div');
            catEl.className = 'device-energy-item';
            
            const consumption = this.formatPower(cat.consumption);

            catEl.innerHTML = `
                <i class="fas ${cat.icon}"></i>
                <span>${cat.description}</span>
                <span class="energy-usage">${consumption}</span>
            `;
            
            container.appendChild(catEl);
        });
    }

    handleNotificationsData(data) {
        console.log('Handling notifications data:', data);
        
        if (!window.notificationsSystem) {
            console.warn('Notifications system is not initialised yet');
            return;
        }

        const incoming = Array.isArray(data?.notifications) ? data.notifications : [];

        // Единственная точка отрисовки — NotificationsSystem.renderNotifications().
        // Своего id у уведомления нет, а время совпадает с точностью до секунды —
        // поэтому в id входит порядковый номер.
        window.notificationsSystem.notifications = incoming.map((notif, index) => ({
            id: `${notif.occurred_at}-${index}`,
            type: notif.type || 'Уведомление',
            message: notif.message,
            severity: typeof notif.severity === 'number' ? notif.severity : 4,
            occurredAt: notif.occurred_at * 1000, // сервер отдаёт unix-секунды
            isViewed: notif.is_viewed || false,
            deviceId: notif.device_id || null
        }));

        window.notificationsSystem.renderNotifications();
        // Счётчик непрочитанных приходит из join_msg — здесь его не пересчитываем
    }

    handleAutomationData(data) {
        console.log('Handling automation data:', data);
        
        if (data.tasks) {
            const automationList = document.querySelector('#automation-list');
            if (automationList) {
                automationList.innerHTML = '';
            }
            
            data.tasks.forEach(task => {
                this.generateAutomationCard(task);
            });
        }
    }

    generateAutomationCard(task) {
        const automationList = document.querySelector('#automation-list');
        if (!automationList) return;

        const cardHTML = `
            <div class="automation-card">
                <div class="automation-header">
                    <h3>${task.name}</h3>
                    <div class="automation-status">
                        <span class="status-indicator ${task.is_enabled ? 'active' : 'inactive'}"></span>
                        <span>${task.is_enabled ? 'Активен' : 'Неактивен'}</span>
                    </div>
                </div>
                <div class="automation-description">
                    ${task.description}
                </div>
                <div class="automation-actions">
                    <button class="automation-btn toggle-btn ${task.is_enabled ? 'active' : ''}" data-automation="${task.id}">
                        <i class="fas fa-power-off"></i>
                    </button>
                </div>
            </div>
        `;
        
        automationList.insertAdjacentHTML('beforeend', cardHTML);
    }

    handleWeatherData(data) {
        console.log('Handling weather data:', data);
        
        if (!data || !data.current && !data.forecast_day && !data.forecast_week) {
            console.warn('No weather data received, hiding page or showing empty state');
            return;
        }
        
        if (data.current) {
            this.updateCurrentWeather(data.current, data.temp_unit);
        }
        
        if (data.forecast_day) {
            this.updateDayForecast(data.forecast_day);
        }
        
        if (data.forecast_week) {
            this.updateWeekForecast(data.forecast_week);
        }
    }

    updateCurrentWeather(current, tempUnit = 'C') {
        this.updateElement('#weather-view .weather-location span', current.location_name);
        
        const tempElement = document.querySelector('#weather-view .temp-value');
        console.log('Temperature element found:', tempElement);
        
        if (tempElement) {
            tempElement.textContent = `${current.temp_current}°${tempUnit}`;
            console.log('Updated temperature to:', tempElement.textContent);
        } else {
            // Fallback: try to find by ID
            const tempById = document.querySelector('#weather-view #current-temp');
            console.log('Temperature by ID found:', tempById);
            if (tempById) {
                tempById.textContent = `${current.temp_current}°${tempUnit}`;
                console.log('Updated temperature using #current-temp');
            } else {
                // Try to find the container and update it
                const weatherTempContainer = document.querySelector('#weather-view .weather-temp');
                console.log('Weather temp container found:', weatherTempContainer);
                if (weatherTempContainer) {
                    weatherTempContainer.innerHTML = `<span class="temp-value">${current.temp_current}°${tempUnit}</span><span class="temp-feels">Ощущается как ${current.temp_current}°${tempUnit}</span>`;
                    console.log('Updated temperature by creating structure in .weather-temp');
                } else {
                    console.error('Could not find any temperature element');
                }
            }
        }
        
        if (current.icon) {
            const weatherIconContainer = document.querySelector('#weather-view .weather-icon');
            if (weatherIconContainer) {
                const iconClass = this.getWeatherIcon(current.icon);
                const animationClass = this.getWeatherAnimationClass(current.icon);
                
                weatherIconContainer.className = `weather-icon ${animationClass}`;
                weatherIconContainer.innerHTML = `<i class="fas ${iconClass}"></i>`;
                console.log('Updated weather icon:', current.icon, 'with class:', iconClass, 'and animation:', animationClass);
            }
        }
        
        // Convert visibility from meters to kilometers if >= 100
        const visibility = current.visibility >= 100 ? 
            `${(current.visibility / 1000).toFixed(1)} км` : 
            `${current.visibility} м`;
        this.updateElement('#weather-view .weather-detail:nth-child(1) span', `Видимость: ${visibility}`);
        
        this.updateElement('#weather-view .weather-detail:nth-child(2) span', `Влажность: ${current.humidity}%`);
        
        // Wind speed is already in m/s, no conversion needed
        this.updateElement('#weather-view .weather-detail:nth-child(3) span', `Ветер: ${current.wind} м/с`);
        
        this.updateElement('#weather-view .weather-detail:nth-child(4) span', `Давление: ${current.pressure} мбар`);
    }

    updateDayForecast(forecast) {
        const hourlyForecast = document.querySelector('#hourly-forecast');
        if (!hourlyForecast) return;
        
        hourlyForecast.innerHTML = '';
        
        const isMobile = window.innerWidth <= 768;
        const maxItems = isMobile ? 4 : 8;
        
        // Calculate step to evenly distribute items across 24 hours
        const step = Math.max(1, Math.floor(forecast.length / maxItems));
        
        for (let i = 0; i < maxItems && i * step < forecast.length; i++) {
            const itemIndex = i * step;
            const item = forecast[itemIndex];
            const date = new Date(item.timestamp * 1000);
            const time = i === 0 ? 'Сейчас' : date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            
            const hourItemHTML = `
                <div class="hour-item">
                    <div class="hour-time">${time}</div>
                    <div class="hour-icon animated-cloud">
                        <i class="fas ${this.getWeatherIcon(item.icon)}"></i>
                    </div>
                    <div class="hour-temp">${Math.round(item.temperature)}°</div>
                    <div class="day-precip"><i class="fas fa-tint"></i> ${item.rain_chance}%</div>
                </div>
            `;
            
            hourlyForecast.insertAdjacentHTML('beforeend', hourItemHTML);
        }
    }

    updateWeekForecast(forecast) {
        const dailyForecast = document.querySelector('#daily-forecast');
        if (!dailyForecast) return;
        
        dailyForecast.innerHTML = '';
        
        forecast.forEach((item, index) => {
            const date = new Date(item.timestamp * 1000);
            const dayName = index === 0 ? 'Сегодня' : 
                           index === 1 ? 'Завтра' : 
                           date.toLocaleDateString('ru-RU', { weekday: 'short' });
            
            const dayItemHTML = `
                <div class="day-item">
                    <div class="day-name">${dayName}</div>
                    <div class="day-icon animated-cloud">
                        <i class="fas ${this.getWeatherIcon(item.icon)}"></i>
                    </div>
                    <div class="day-temps">
                        <span class="day-high">${Math.round(item.temperature)}°</span>
                        <span class="day-low">${Math.round(item.temperature_min)}°</span>
                    </div>
                    <div class="day-precip"><i class="fas fa-tint"></i> ${item.rain_chance}%</div>
                </div>
            `;
            
            dailyForecast.insertAdjacentHTML('beforeend', dayItemHTML);
        });
    }

    getWeatherIcon(iconCode) {
        const iconMap = {
            // Словарь сервера: поле icon отдаётся строкой ("sun" и т.п.),
            // конкретные значения задаются в page_handler.go
            'sun': 'fa-sun',
            'moon': 'fa-moon',
            'cloud': 'fa-cloud',
            'cloud-sun': 'fa-cloud-sun',
            'cloud-moon': 'fa-cloud-moon',
            'rain': 'fa-cloud-rain',
            'storm': 'fa-bolt',
            'snow': 'fa-snowflake',
            'fog': 'fa-smog',
            // Коды OpenWeather — на случай перехода сервера на них
            '01d': 'fa-sun',
            '01n': 'fa-moon',
            '02d': 'fa-cloud-sun',
            '02n': 'fa-cloud-moon',
            '03d': 'fa-cloud',
            '03n': 'fa-cloud',
            '04d': 'fa-cloud',
            '04n': 'fa-cloud',
            '09d': 'fa-cloud-rain',
            '09n': 'fa-cloud-rain',
            '10d': 'fa-cloud-rain',
            '10n': 'fa-cloud-rain',
            '11d': 'fa-bolt',
            '11n': 'fa-bolt',
            '13d': 'fa-snowflake',
            '13n': 'fa-snowflake',
            '50d': 'fa-smog',
            '50n': 'fa-smog'
        };
        
        return iconMap[iconCode] || 'fa-cloud';
    }

    getWeatherAnimationClass(iconCode) {
        const animationMap = {
            // Словарь сервера
            'sun': 'animated-sun',
            'moon': 'animated-moon',
            'cloud': 'animated-cloud',
            'cloud-sun': 'animated-cloud',
            'cloud-moon': 'animated-cloud',
            'rain': 'animated-rain',
            'storm': 'animated-lightning',
            'snow': 'animated-snow',
            'fog': 'animated-fog',
            // Коды OpenWeather
            '01d': 'animated-sun',
            '01n': 'animated-moon',
            '02d': 'animated-cloud',
            '02n': 'animated-cloud',
            '03d': 'animated-cloud',
            '03n': 'animated-cloud',
            '04d': 'animated-cloud',
            '04n': 'animated-cloud',
            '09d': 'animated-rain',
            '09n': 'animated-rain',
            '10d': 'animated-rain',
            '10n': 'animated-rain',
            '11d': 'animated-lightning',
            '11n': 'animated-lightning',
            '13d': 'animated-snow',
            '13n': 'animated-snow',
            '50d': 'animated-fog',
            '50n': 'animated-fog'
        };
        
        return animationMap[iconCode] || 'animated-cloud';
    }

    updateElement(selector, value) {
        const element = document.querySelector(selector);
        if (element) {
            element.textContent = value;
        }
    }

    // Сервер отдаёт яркость байтом 0-255, интерфейс работает в процентах
    brightnessToPercent(raw) {
        const num = Number(raw);
        const byte = Number.isFinite(num) ? Math.max(0, Math.min(255, num)) : 0;
        return Math.max(0, Math.min(100, Math.round((byte / 255) * 100)));
    }

    // {r,g,b} -> #rrggbb, отсутствующие компоненты считаем белым
    rgbToHex(color) {
        const toHex = (v) => {
            const num = typeof v === 'number' ? Math.max(0, Math.min(255, v)) : 255;
            return num.toString(16).padStart(2, '0');
        };
        const c = color || {};
        return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
    }

    // Мгновенная мощность: Вт, при больших значениях — кВт с явной подписью
    formatPower(watts) {
        const value = Number(watts) || 0;
        return value >= 1000 ? `${(value / 1000).toFixed(2)} кВт` : `${Math.round(value)} Вт`;
    }

    // Накопленное потребление всегда в кВт·ч: единица не переключается внутри одного показателя
    formatEnergy(wattHours) {
        return `${((Number(wattHours) || 0) / 1000).toFixed(1)} кВт·ч`;
    }

    updateQuickActions(actions) {
        const container = document.querySelector('.quick-actions');
        if (!container) return;
        
        container.innerHTML = '';
        actions.forEach(action => {
            const btn = document.createElement('button');
            btn.className = 'quick-btn';
            btn.dataset.action = action.id;
            btn.innerHTML = `
                <i class="fas ${action.icon}"></i>
                <span>${action.label}</span>
            `;
            container.appendChild(btn);
        });
    }

    getSafetyModeText(mode) {
        const modeTexts = {
            'active': 'Система активна',
            'disabled': 'Система отключена',
            'night': 'Ночной режим'
        };
        return modeTexts[mode] || 'Неизвестный режим';
    }

    updateActivityFeed(activities) {
        const container = document.querySelector('.recent-activity .activity-list');
        if (!container) return;

        container.innerHTML = '';
        
        activities.forEach(activity => {
            const activityItem = document.createElement('div');
            activityItem.className = 'activity-item';
            
            const time = new Date(activity.timestamp * 1000);
            const timeText = this.formatRelativeTime(time);
            
            activityItem.innerHTML = `
                <i class="fas ${activity.icon}"></i>
                <div class="activity-info">
                    <span class="activity-text">${activity.description}</span>
                    <span class="activity-time">${timeText}</span>
                </div>
            `;
            
            container.appendChild(activityItem);
        });
    }

    formatRelativeTime(date) {
        const now = new Date();
        const diff = Math.floor((now - date) / 1000); // seconds
        
        if (diff < 60) return 'только что';
        if (diff < 3600) return `${Math.floor(diff / 60)} мин назад`;
        if (diff < 86400) return `${Math.floor(diff / 3600)} ч назад`;
        return `${Math.floor(diff / 86400)} дн назад`;
    }
}

window.WebSocketDataHandlers = WebSocketDataHandlers;
