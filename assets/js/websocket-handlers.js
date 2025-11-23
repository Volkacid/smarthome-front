// WebSocket Data Handlers for Smart Home UI Integration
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

    // Process page data received from WebSocket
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

    // Dashboard page data handler
    handleDashboardData(data) {
        console.log('Handling dashboard data:', data);
        
        // Update climate card
        if (data.climate) {
            this.updateElement('.climate-overview .climate-item[data-type="temperature"] .climate-value', `${data.climate.temp}°${data.climate.temp_unit}`);
            this.updateElement('.climate-overview .climate-item[data-type="humidity"] .climate-value', `${data.climate.humidity}%`);
            this.updateElement('.climate-overview .climate-item[data-type="co2"] .climate-value', `${data.climate.co2} ppm`);
        }
        
        // Update energy card
        if (data.energy) {
            this.updateElement('.energy-usage .energy-item[data-type="current"] .energy-value', `${data.energy.consumption_current} Вт`);
            
            // Convert watts to kWh for daily consumption
            const dailyKWh = data.energy.consumption_today >= 1000 ? 
                (data.energy.consumption_today / 1000).toFixed(1) : 
                data.energy.consumption_today;
            this.updateElement('.energy-usage .energy-item[data-type="daily"] .energy-value', `${dailyKWh} кВт·ч`);
            
            // Convert watts to kWh for monthly consumption
            const monthlyKWh = data.energy.consumption_month >= 1000 ? 
                (data.energy.consumption_month / 1000).toFixed(1) : 
                data.energy.consumption_month;
            this.updateElement('.energy-usage .energy-item[data-type="monthly"] .energy-value', `${monthlyKWh} кВт·ч`);
        }
        
        // Update safety card
        if (data.safety) {
            const safetyModeText = this.getSafetyModeText(data.safety.mode_current);
            const doorsStatus = data.safety.is_doors_locked ? 'Двери закрыты' : 'Двери открыты';
            this.updateElement('.security-status .security-item:first-child span', safetyModeText);
            this.updateElement('.security-status .security-item:last-child span', doorsStatus);
        }
        
        // Update network card
        if (data.network) {
            this.updateElement('#online-devices', data.network.devices_online);
            this.updateElement('#offline-devices', data.network.devices_offline);
            this.updateElement('#network-ping', `${data.network.ping} мс`);
            // Stability comes as float32 already in percentage (0.0-100.0)
            this.updateElement('#network-stability', `${data.network.stability.toFixed(1)}%`);
        }
        
        // Update activity feed
        if (data.activity) {
            this.updateActivityFeed(data.activity);
        }
        
        // Update quick actions
        if (data.actions) {
            this.updateQuickActions(data.actions);
        }
    }

    // Lighting page data handler
    handleLightingData(data) {
        console.log('Handling lighting data:', data);
        
        if (data.rooms) {
            const lightsGrid = document.querySelector('#lights-grid');
            if (!lightsGrid) return;
            
            // Check if cards already exist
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

        const colorCurrent = room.color_current || {};
        const r = typeof colorCurrent.r === 'number' ? colorCurrent.r : 255;
        const g = typeof colorCurrent.g === 'number' ? colorCurrent.g : 255;
        const b = typeof colorCurrent.b === 'number' ? colorCurrent.b : 255;
        const colorHex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
        const storedPaletteColor = window.dashboard?.getStoredPaletteColor?.(room.id);
        const currentCircleHex = storedPaletteColor || colorHex;
        const currentCircleActiveClass = currentCircleHex === colorHex ? 'active' : '';
        
        // Brightness from server is 0-255, can come as number or string; use 0 if missing (light is off)
        let brightnessByteRaw;
        if (room.brightness !== undefined && room.brightness !== null) {
            if (typeof room.brightness === 'number') {
                brightnessByteRaw = room.brightness;
            } else if (typeof room.brightness === 'string') {
                const parsed = Number(room.brightness);
                brightnessByteRaw = Number.isFinite(parsed) ? parsed : 0;
            } else {
                brightnessByteRaw = 0;
            }
        } else {
            // If brightness is not provided, use 0 (light is off) or check is_enabled
            brightnessByteRaw = room.is_enabled ? Math.round(0.75 * 255) : 0;
        }
        const brightnessByte = Math.max(0, Math.min(255, brightnessByteRaw));
        const brightnessPercent = Math.max(0, Math.min(100, Math.round((brightnessByte / 255) * 100)));
        
        console.log(`[generateLightCard] Room ${room.name}: brightness from server=${room.brightness}, byte=${brightnessByte}, percent=${brightnessPercent}`);
        
        // Handle empty effect_current as "none"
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
                            <button class="effect-btn ${currentEffect === 'none' ? 'active' : ''}" data-effect="none">
                                <i class="fas fa-ban"></i>
                                <span>Выкл</span>
                            </button>
                            <button class="effect-btn ${currentEffect === 'fade' ? 'active' : ''}" data-effect="fade">
                                <i class="fas fa-adjust"></i>
                                <span>Перетекание</span>
                            </button>
                            <button class="effect-btn ${currentEffect === 'rainbow' ? 'active' : ''}" data-effect="rainbow">
                                <i class="fas fa-palette"></i>
                                <span>Радуга</span>
                            </button>
                            <select class="effect-select" data-room-id="${room.id}">
                                <option value="" ${!['fire', 'wave', 'breathing', 'running', 'static', 'pulse', 'chase', 'twinkle', 'confetti', 'comet', 'aurora', 'sparkle', 'lightning', 'bubbles', 'glitch', 'prism', 'stars'].includes(currentEffect) ? 'selected' : ''} disabled hidden>Остальные эффекты</option>
                                <option value="fire" ${currentEffect === 'fire' ? 'selected' : ''}>Пламя</option>
                                <option value="wave" ${currentEffect === 'wave' ? 'selected' : ''}>Волна</option>
                                <option value="breathing" ${currentEffect === 'breathing' ? 'selected' : ''}>Дыхание</option>
                                <option value="running" ${currentEffect === 'running' ? 'selected' : ''}>Бегущий</option>
                                <option value="static" ${currentEffect === 'static' ? 'selected' : ''}>Статический</option>
                                <option value="pulse" ${currentEffect === 'pulse' ? 'selected' : ''}>Пульсация</option>
                                <option value="chase" ${currentEffect === 'chase' ? 'selected' : ''}>Преследование</option>
                                <option value="twinkle" ${currentEffect === 'twinkle' ? 'selected' : ''}>Мерцание</option>
                                <option value="confetti" ${currentEffect === 'confetti' ? 'selected' : ''}>Конфетти</option>
                                <option value="comet" ${currentEffect === 'comet' ? 'selected' : ''}>Комета</option>
                                <option value="aurora" ${currentEffect === 'aurora' ? 'selected' : ''}>Сияние</option>
                                <option value="sparkle" ${currentEffect === 'sparkle' ? 'selected' : ''}>Искры</option>
                                <option value="lightning" ${currentEffect === 'lightning' ? 'selected' : ''}>Молния</option>
                                <option value="bubbles" ${currentEffect === 'bubbles' ? 'selected' : ''}>Пузыри</option>
                                <option value="glitch" ${currentEffect === 'glitch' ? 'selected' : ''}>Глитч</option>
                                <option value="prism" ${currentEffect === 'prism' ? 'selected' : ''}>Призма</option>
                                <option value="stars" ${currentEffect === 'stars' ? 'selected' : ''}>Звёзды</option>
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
        
        // Update room name
        const nameEl = roomCard.querySelector('.device-header h3');
        if (nameEl) nameEl.textContent = room.name;
        
        // Update toggle state
        const statusEl = roomCard.querySelector('.device-status span:last-child');
        if (statusEl) {
            statusEl.textContent = room.is_enabled ? 'Включено' : 'Выключено';
        }
        
        const statusIndicator = roomCard.querySelector('.status-indicator');
        if (statusIndicator) {
            statusIndicator.classList.toggle('active', room.is_enabled);
        }
        
        // Update color
        if (room.color_current) {
            const r = typeof room.color_current.r === 'number' ? room.color_current.r : 255;
            const g = typeof room.color_current.g === 'number' ? room.color_current.g : 255;
            const b = typeof room.color_current.b === 'number' ? room.color_current.b : 255;
            // Update color input and current color circle
            const colorInput = roomCard.querySelector('.color-input');
            const colorHex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
            
            if (colorInput) {
                colorInput.value = colorHex;
            }
            
            // Update current color option (first in color-picker)
            const storedPaletteColor = window.dashboard?.getStoredPaletteColor?.(room.id);
            const currentCircleHex = storedPaletteColor || colorHex;
            const currentColorOption = roomCard.querySelector('.color-option.current');
            if (currentColorOption) {
                currentColorOption.style.backgroundColor = currentCircleHex;
                currentColorOption.dataset.color = currentCircleHex;
            }
            
            // Update color options
            const colorOptions = roomCard.querySelectorAll('.color-option');
            colorOptions.forEach(option => {
                const optionColor = option.dataset.color;
                option.classList.toggle('active', optionColor === colorHex);
            });
        }

        // Update brightness slider - convert from 0-255 to 0-100%
        // Always update brightness if it's provided, even if it's 0
        if (room.brightness !== undefined && room.brightness !== null) {
            const brightnessSlider = roomCard.querySelector('.brightness-slider');
            if (brightnessSlider) {
                let brightnessByteRaw;
                if (typeof room.brightness === 'number') {
                    brightnessByteRaw = room.brightness;
                } else if (typeof room.brightness === 'string') {
                    const parsed = Number(room.brightness);
                    brightnessByteRaw = Number.isFinite(parsed) ? parsed : 0;
                } else {
                    brightnessByteRaw = 0;
                }

                const brightnessByte = Math.max(0, Math.min(255, brightnessByteRaw));
                const brightnessPercent = Math.max(0, Math.min(100, Math.round((brightnessByte / 255) * 100)));
                brightnessSlider.value = brightnessPercent;
                const valueDisplay = roomCard.querySelector('.brightness-value');
                if (valueDisplay) valueDisplay.textContent = `${brightnessPercent}%`;
                
                console.log(`[updateRoomLighting] Room ${room.name}: brightness from server=${room.brightness}, byte=${brightnessByte}, percent=${brightnessPercent}`);
            }
        } else {
            console.warn(`[updateRoomLighting] Room ${room.name}: brightness is missing from server data`);
        }
        
        // Update effect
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
        
        // Update effect select (additional effects)
        const effectSelect = roomCard.querySelector('.effect-select');
        if (effectSelect) {
            // Check if current effect is in the select list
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
        
        // Update effect speed control visibility - show immediately when effect is selected
        const speedControl = roomCard.querySelector('.effect-speed-control');
        if (speedControl) {
            speedControl.style.display = currentEffect !== 'none' ? 'block' : 'none';
        }
        
        // Update effect speed value if available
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

    // Climate page data handler
    handleClimateData(data) {
        console.log('Handling climate data:', data);
        
        // Check if we have actual data from WebSocket
        if (!data || !data.thermostat && !data.humidifier && !data.co2) {
            console.warn('No climate data received, hiding page or showing empty state');
            return;
        }
        
        // Update thermostat
        if (data.thermostat) {
            const t = data.thermostat;
            this.updateElement('#climate-view .temperature-value', `${t.temp_current}°${t.temp_unit}`);
            this.updateElement('#climate-view .temperature-target-value', `${t.temp_target}°${t.temp_unit}`);
            
            // Update thermostat mode buttons
            // Mode is uint8: 0=auto, 1=cool, 2=dry, 3=heat, 255=disabled
            const modeMap = { 0: 'auto', 1: 'cool', 2: 'dehumidify', 3: 'heat', 255: 'disabled' };
            const modeString = modeMap[t.mode] !== undefined ? modeMap[t.mode] : 'auto';
            const isDisabled = t.mode === 255;
            
            const thermostatCard = document.querySelector('#climate-view [data-device="thermostat"]');
            if (thermostatCard) {
                const thermostatToggle = thermostatCard.querySelector('.toggle-btn');
                const statusIndicator = thermostatCard.querySelector('.status-indicator');
                const statusText = thermostatCard.querySelector('.device-status span:last-child');
                
                // Update toggle button state based on mode (255 = disabled)
                if (thermostatToggle) {
                    thermostatToggle.classList.toggle('off', isDisabled || !t.is_enabled);
                }
                
                // Update status indicator
                if (statusIndicator) {
                    if (isDisabled || !t.is_enabled) {
                        statusIndicator.classList.remove('active');
                        statusIndicator.classList.add('inactive');
                    } else {
                        statusIndicator.classList.remove('inactive');
                        statusIndicator.classList.add('active');
                    }
                }
                
                // Update status text
                if (statusText) {
                    statusText.textContent = (isDisabled || !t.is_enabled) ? 'Неактивен' : 'Активен';
                }
                
                // Update device card disabled state
                if (isDisabled || !t.is_enabled) {
                    thermostatCard.classList.add('device-disabled');
                } else {
                    thermostatCard.classList.remove('device-disabled');
                }
                
                // Update mode buttons only if not disabled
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
                
                // Update local state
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
        
        // Update humidifier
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
        
        // Update CO2
        if (data.co2) {
            const c = data.co2;
            this.updateElement('#climate-view .co2-value', `${c.level_current} ppm`);
            this.updateElement('#climate-view .co2-target-value', `${c.level_target} ppm`);
            
            // Update threshold display
            const thresholdDisplay = document.querySelector('#climate-view .threshold-display .threshold-value');
            if (thresholdDisplay) {
                thresholdDisplay.textContent = `${c.level_target} ppm`;
            }
            
            // Update threshold slider
            const thresholdSlider = document.querySelector('#climate-view .threshold-slider');
            if (thresholdSlider) {
                thresholdSlider.value = c.level_target;
            }
            
            const co2Toggle = document.querySelector('#climate-view [data-device="co2-sensor"] .toggle-btn');
            if (co2Toggle) {
                co2Toggle.classList.toggle('off', !c.is_enabled);
            }
            
            // Update local data and trigger CO2 display update
            if (window.dashboard && window.dashboard.devices && window.dashboard.devices.climate) {
                window.dashboard.devices.climate['co2-sensor'].co2 = c.level_current;
                window.dashboard.devices.climate['co2-sensor'].threshold = c.level_target;
                window.dashboard.devices.climate['co2-sensor'].on = c.is_enabled;
                window.dashboard.updateCO2Display();
            }
        }
    }

    // Devices page data handler
    handleDevicesData(data) {
        console.log('Handling devices data:', data);
        
        if (data.rooms) {
            // Clear existing content
            const devicesGrid = document.querySelector('#devices-grid');
            if (devicesGrid) {
                devicesGrid.innerHTML = '';
            }
            
            // Generate new room sections for each room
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

    updateDevicesView(rooms) {
        const devicesContainer = document.querySelector('#devices-view .devices-grid');
        if (!devicesContainer) return;
        
        // Update each room
        rooms.forEach(room => {
            // Find room section by name (since :has() is not supported in all browsers)
            const roomSections = devicesContainer.querySelectorAll('.room-section');
            let roomSection = null;
            
            for (let section of roomSections) {
                const titleEl = section.querySelector('.room-title');
                if (titleEl && titleEl.textContent.trim() === room.name) {
                    roomSection = section;
                    break;
                }
            }
            
            if (!roomSection) return;
            
            // Update room icon if needed
            const roomIcon = roomSection.querySelector('.room-title i');
            if (roomIcon && room.icon) {
                roomIcon.className = `fas ${room.icon}`;
            }
            
            // Update devices in this room
            room.devices.forEach(device => {
                const deviceElement = roomSection.querySelector(`[data-device="${device.id}"]`);
                if (!deviceElement) return;
                
                // Update device name
                const deviceName = deviceElement.querySelector('.device-header h4');
                if (deviceName) deviceName.textContent = device.name;
                
                // Update device status
                const deviceStatus = deviceElement.querySelector('.device-status');
                if (deviceStatus) {
                    deviceStatus.className = `device-status ${device.is_online ? 'online' : 'offline'}`;
                    const statusText = deviceStatus.querySelector('span');
                    if (statusText) {
                        statusText.textContent = device.is_enabled ? 'Включен' : 'Выключен';
                    }
                }
                
                // Update toggle button
                const toggleBtn = deviceElement.querySelector('.toggle-btn');
                if (toggleBtn) {
                    toggleBtn.classList.toggle('active', device.is_enabled);
                }
            });
        });
    }

    // Safety/Security page data handler
    handleSafetyData(data) {
        console.log('Handling safety data:', data);
        
        // Clear existing content
        const securityGrid = document.querySelector('#security-grid');
        if (securityGrid) {
            securityGrid.innerHTML = '';
        }
        
        // Generate system security card
        if (data.system) {
            this.generateSystemSecurityCard(data.system);
        }
        
        // Generate camera cards
        if (data.cameras) {
            data.cameras.forEach(camera => {
                this.generateCameraCard(camera);
            });
        }
        
        // Generate movement sensors card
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

    updateMovementSensors(sensors) {
        const sensorItems = document.querySelectorAll('#security-view .sensor-item');
        
        sensors.forEach(sensor => {
            // Find sensor by name
            let sensorEl = null;
            for (let item of sensorItems) {
                const nameEl = item.querySelector('span:first-of-type');
                if (nameEl && nameEl.textContent.trim() === sensor.name) {
                    sensorEl = item;
                    break;
                }
            }
            
            if (sensorEl) {
                const statusEl = sensorEl.querySelector('.sensor-status');
                if (statusEl) {
                    if (sensor.last_movement) {
                        const date = new Date(sensor.last_movement * 1000);
                        statusEl.textContent = `Движение: ${this.formatRelativeTime(date)}`;
                        statusEl.classList.remove('inactive');
                        statusEl.classList.add('active');
                    } else {
                        statusEl.textContent = 'Нет движения';
                        statusEl.classList.remove('active');
                        statusEl.classList.add('inactive');
                    }
                }
            }
        });
    }

    // Energy page data handler
    handleEnergyData(data) {
        console.log('Handling energy data:', data);
        
        // Check if we have actual data from WebSocket
        if (!data || !data.consumption && !data.chart && !data.category) {
            console.warn('No energy data received, hiding page or showing empty state');
            return;
        }
        
        // Update consumption stats
        if (data.consumption) {
            this.updateElement('#energy-view .energy-card:nth-child(1) .energy-value-large', `${data.consumption.current} Вт`);
            
            // Convert watts to kWh for daily consumption
            const dailyKWh = data.consumption.today >= 1000 ? 
                (data.consumption.today / 1000).toFixed(1) : 
                data.consumption.today;
            this.updateElement('#energy-view .energy-card:nth-child(2) .energy-value-large', `${dailyKWh} кВт·ч`);
            
            // Convert watts to kWh for monthly consumption
            const monthlyKWh = data.consumption.monthly >= 1000 ? 
                (data.consumption.monthly / 1000).toFixed(1) : 
                data.consumption.monthly;
            this.updateElement('#energy-view .energy-card:nth-child(3) .energy-value-large', `${monthlyKWh} кВт·ч`);
        }
        
        // Update chart
        if (data.chart && window.dashboard) {
            this.updateEnergyChart(data.chart);
        }
        
        // Update categories
        if (data.category) {
            this.updateEnergyCategories(data.category);
        }
    }

    updateEnergyChart(chartData) {
        console.log('Updating energy chart with real data:', chartData);
        
        if (!window.dashboard || !chartData) return;
        
        // Convert consumption values from watts to kW if needed
        const consumption = chartData.consumption || [];
        const values = consumption.map(w => w >= 1000 ? (w / 1000).toFixed(2) : w);
        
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
        
        const chartInstance = window.dashboard.getChartInstance('energy-page-chart');
        
        if (chartInstance) {
            // Update existing chart
            chartInstance.data.labels = labels;
            chartInstance.data.datasets[0].data = values;
            chartInstance.update();
        } else {
            // Create new chart
            const chartOptions = {
                showLegend: false,
                yAxisTitle: 'Потребление (kW)',
                xAxisTitle: 'Время'
            };
            
            const chartDataForCreation = {
                labels: labels,
                datasets: [{
                    label: 'Потребление (kW)',
                    data: values,
                    borderColor: '#667eea',
                    backgroundColor: 'rgba(102, 126, 234, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4
                }]
            };
            
            window.dashboard.createUniversalChart('energy-page-chart', chartDataForCreation, chartOptions);
        }
    }

    updateEnergyCategories(categories) {
        // Find energy categories container in energy view
        const container = document.querySelector('#energy-categories');
        
        if (!container) {
            console.warn('Energy categories container not found');
            return;
        }
        
        // Clear existing categories
        container.innerHTML = '';
        
        // Add new categories
        categories.forEach(cat => {
            const catEl = document.createElement('div');
            catEl.className = 'device-energy-item';
            
            // Convert watts to kW if needed
            const consumption = cat.consumption >= 1000 ? 
                (cat.consumption / 1000).toFixed(1) + ' kW' : 
                cat.consumption + ' Вт';
            
            catEl.innerHTML = `
                <i class="fas ${cat.icon}"></i>
                <span>${cat.description}</span>
                <span class="energy-usage">${consumption}</span>
            `;
            
            container.appendChild(catEl);
        });
    }

    // Notifications page data handler
    handleNotificationsData(data) {
        console.log('Handling notifications data:', data);
        
        // Check if we have actual data from WebSocket
        if (!data || !data.notifications) {
            console.warn('No notifications data received');
            // Show empty state
            if (window.notificationsSystem) {
                window.notificationsSystem.notifications = [];
                window.notificationsSystem.renderNotifications();
            }
            return;
        }
        
        if (data.notifications) {
            // Update the notification system with real data
            if (window.notificationsSystem) {
                // Convert server notification format to internal format
                const convertedNotifications = data.notifications.map(notif => ({
                    id: notif.timestamp?.toString() || Math.random().toString(),
                    type: notif.type || 'System',
                    message: notif.message,
                    severity: notif.severity || 4,
                    occurredAt: notif.occurred_at * 1000, // Convert from unix timestamp to milliseconds
                    isViewed: notif.is_viewed || false,
                    deviceId: notif.device_id || null
                }));
                
                // Update the notifications system
                window.notificationsSystem.notifications = convertedNotifications;
                window.notificationsSystem.renderNotifications();
                // Don't call updateNotificationCounter() here - it should only be updated from join_msg
            }
            
            // Also update manually for redundancy
            this.updateNotificationsManually(data.notifications);
        }
    }

    updateNotificationsManually(notifications) {
        console.log('Manually updating notifications:', notifications);
        
        // Find all notifications containers (there are duplicates in HTML)
        const containers = document.querySelectorAll('#notifications-list, .notifications-list');
        
        if (containers.length === 0) {
            console.warn('Notifications container not found. Tried: #notifications-list, .notifications-list');
            return;
        }
        
        console.log(`Found ${containers.length} notification containers`);
        
        // Clear and populate all containers
        containers.forEach(container => {
            // Clear existing notifications
            container.innerHTML = '';
            
            if (!notifications || notifications.length === 0) {
                container.innerHTML = `
                    <div class="notification-empty">
                        <i class="fas fa-bell-slash"></i>
                        <h3>Нет уведомлений</h3>
                        <p>По выбранному фильтру уведомлений не найдено.</p>
                    </div>
                `;
                return;
            }
            
            // Add new notifications
            notifications.forEach(notification => {
                const notificationEl = document.createElement('div');
                notificationEl.className = `notification-item ${!notification.is_viewed ? 'unread' : ''} severity-${notification.severity}`;
                
                const timeStr = this.formatNotificationTime(notification.occurred_at);
                
                notificationEl.innerHTML = `
                    <div class="notification-header">
                        <div class="notification-type">${notification.type || 'Уведомление'}</div>
                        <div class="notification-time">${timeStr}</div>
                    </div>
                    <div class="notification-message">${notification.message}</div>
                    ${notification.device_id ? `<div class="notification-device">Устройство: ${notification.device_id}</div>` : ''}
                    <div class="notification-actions">
                        ${!notification.is_viewed ? `<button class="btn-mark-read" data-timestamp="${notification.occurred_at}">Отметить как прочитанное</button>` : ''}
                        <button class="btn-dismiss" data-timestamp="${notification.occurred_at}">Скрыть</button>
                    </div>
                `;
                
                container.appendChild(notificationEl);
            });
        });
        
        console.log(`Rendered ${notifications.length} notifications to ${containers.length} containers`);
    }

    getSeverityClass(severity) {
        if (severity <= 1) return 'severity-critical';
        if (severity <= 2) return 'severity-warning';
        if (severity <= 3) return 'severity-info';
        return 'severity-normal';
    }

    getNotificationIcon(type) {
        const iconMap = {
            'error': 'fa-exclamation-circle',
            'warning': 'fa-exclamation-triangle',
            'info': 'fa-info-circle',
            'success': 'fa-check-circle',
            'device': 'fa-plug',
            'security': 'fa-shield-alt',
            'climate': 'fa-thermometer-half',
            'energy': 'fa-bolt'
        };
        return iconMap[type] || 'fa-bell';
    }

    formatNotificationTime(timestamp) {
        const date = new Date(timestamp * 1000);
        const now = new Date();
        const diff = Math.floor((now - date) / 1000);
        
        if (diff < 60) return 'только что';
        if (diff < 3600) return `${Math.floor(diff / 60)} мин назад`;
        if (diff < 86400) return `${Math.floor(diff / 3600)} ч назад`;
        return date.toLocaleDateString();
    }

    // Automation page data handler
    handleAutomationData(data) {
        console.log('Handling automation data:', data);
        
        if (data.tasks) {
            // Clear existing content
            const automationList = document.querySelector('#automation-list');
            if (automationList) {
                automationList.innerHTML = '';
            }
            
            // Generate new automation cards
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

    updateAutomationTasks(tasks) {
        const container = document.querySelector('#automation-view .automation-list');
        if (!container) return;
        
        tasks.forEach(task => {
            const taskEl = container.querySelector(`[data-automation="${task.id}"]`);
            if (taskEl) {
                const nameEl = taskEl.querySelector('.automation-header h3');
                const descEl = taskEl.querySelector('.automation-description');
                const toggleEl = taskEl.querySelector('.toggle-btn');
                const statusEl = taskEl.querySelector('.automation-status span:last-child');
                const statusIndicator = taskEl.querySelector('.status-indicator');
                
                if (nameEl) nameEl.textContent = task.name;
                if (descEl) descEl.textContent = task.description;
                if (toggleEl) toggleEl.classList.toggle('off', !task.is_enabled);
                if (statusEl) statusEl.textContent = task.is_enabled ? 'Активен' : 'Неактивен';
                if (statusIndicator) {
                    statusIndicator.classList.toggle('active', task.is_enabled);
                    statusIndicator.classList.toggle('inactive', !task.is_enabled);
                }
            }
        });
    }

    // Weather page data handler
    handleWeatherData(data) {
        console.log('Handling weather data:', data);
        
        // Check if we have actual data from WebSocket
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
        
        // Update temperature - find the span with class .temp-value
        const tempElement = document.querySelector('#weather-view .temp-value');
        console.log('Temperature element found:', tempElement);
        
        // Debug: check all temp-related elements
        const allTempElements = document.querySelectorAll('#weather-view .temp-value, #weather-view #current-temp, #weather-view .weather-temp');
        console.log('All temp-related elements:', allTempElements);
        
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
        
        // Update weather icon if provided
        if (current.icon) {
            const weatherIconContainer = document.querySelector('#weather-view .weather-icon');
            if (weatherIconContainer) {
                const iconClass = this.getWeatherIcon(current.icon);
                const animationClass = this.getWeatherAnimationClass(current.icon);
                
                // Update the icon and animation class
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
        
        // Clear existing content
        hourlyForecast.innerHTML = '';
        
        // Determine number of items to show based on screen size
        const isMobile = window.innerWidth <= 768;
        const maxItems = isMobile ? 4 : 8;
        
        // Calculate step to evenly distribute items across 24 hours
        const step = Math.max(1, Math.floor(forecast.length / maxItems));
        
        // Generate hourly forecast items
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
        
        // Clear existing content
        dailyForecast.innerHTML = '';
        
        // Generate daily forecast items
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
        // Map weather icon codes to animation classes
        const animationMap = {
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

    // Utility functions
    updateElement(selector, value) {
        const element = document.querySelector(selector);
        if (element) {
            element.textContent = value;
        }
    }

    getSafetyModeText(mode) {
        const modes = {
            'active': 'Активен',
            'disabled': 'Выключен',
            'night': 'Ночной режим'
        };
        return modes[mode] || mode;
    }

    updateActivityFeed(activities) {
        const feedContainer = document.querySelector('.activity-feed') || document.querySelector('.activities-list');
        if (!feedContainer) return;
        
        feedContainer.innerHTML = '';
        activities.forEach(activity => {
            const item = document.createElement('div');
            item.className = 'activity-item';
            
            const time = new Date(activity.timestamp * 1000);
            const timeStr = this.formatRelativeTime(time);
            
            item.innerHTML = `
                <i class="fas ${activity.icon}"></i>
                <div class="activity-content">
                    <p>${activity.description}</p>
                    <span class="activity-time">${timeStr}</span>
                </div>
            `;
            
            feedContainer.appendChild(item);
        });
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

// Export for use in other modules
window.WebSocketDataHandlers = WebSocketDataHandlers;
