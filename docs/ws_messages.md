# Входящие сообщения

## При успешном подключении по вебсокету
```json
{
	"type": "join_msg",
	"message": {
					"current_user": {
								"id": string,
								"name": string,
								"role": string,
								"avatar": string,
					},
					
					"weather": {
										"temp_current": int16,
										"temp_unit": string, //°C, °F — вместе со знаком градуса
										"weather_code": uint8, //код погоды WMO 4677, как в Open-Meteo
										"is_day": bool, //false — ночная иконка (луна вместо солнца)
					},
					"unread_notifications": int16,
					"accent_color": {
										"r": uint8,
										"g": uint8,
										"b": uint8,
					},
	},
}
```

## При загрузке страницы Дашборд(ответ на get_page_msg)
```json
{
	"type": "dashboard_page_msg",
	"request_id": uint32,
	"message": {
					"actions": [{
									"id": string,
									"label": string,
									"icon": string,
					}],
					"climate": {
										"temp": float32,
										"temp_unit": string, //°C, °F — вместе со знаком градуса
										"humidity": uint8,
										"co2": uint16,
										
					},
					"energy": { //In watts
										"consumption_current": uint32,
										"consumption_today": uint32,
										"consumption_month": uint32,
					},
					"safety": {
										"mode_current": string, //active, disabled, night
										"is_doors_locked": bool,
					},
					"network": {
										"devices_online": int16,
										"devices_offline": int16,
										"ping": uint16,
										"stability": float32,
					},
					"activity": [{
										"description": string,
										"icon": string,
										"timestamp": int64, //unix time
					}],
	},
}
```

## При загрузке страницы Освещение(ответ на get_page_msg)
```json
{
	"type": "lighting_page_msg",
	"request_id": uint32,
	"message": {
				"rooms": [{
							"id": string,
							"name": string,
							"is_enabled": bool,
							"color_current": {
										"r": uint8,
										"g": uint8,
										"b": uint8,
							},
							"brightness": uint8,
							"effect_current": string,
				}],
	},
}
```

## При загрузке страницы Климат(ответ на get_page_msg)
```json
{
	"type": "climate_page_msg",
	"request_id": uint32,
	"message": {
			"thermostat": {
							"is_enabled": bool,
							"is_available": bool,
							"temp_current": float32,
							"temp_target": int16,
							"temp_unit": string, //°C, °F — вместе со знаком градуса
							"mode": uint8, //0 auto, 1 cool, 2 dry, 3 heat, 255 disabled
			},
			"humidifier": {
							"is_enabled": bool,
							"is_available": bool,
							"humidity_current": uint8,
							"humidity_target": uint8,
			},
			"co2": {
							"is_enabled": bool,
							"is_available": bool,
							"level_current": uint16,
							"level_target": uint16,
			},
	},
}
```

## При загрузке страницы Устройства(ответ на get_page_msg)
```json
{
	"type": "devices_page_msg",
	"request_id": uint32,
	"message": {
				"rooms": [{
							"id": string,
							"name": string,
							"icon": string,
							"devices": [{
											"id": string,
											"name": string,
											"type": string,
											"is_online": bool,
											"is_enabled": bool,
							}],
				}],
	},
}
```

## При загрузке страницы Безопасность(ответ на get_page_msg)
```json
{
	"type": "safety_page_msg",
	"request_id": uint32,
	"message": {
				"system": {
							"mode": string, //active, disabled, night
				},
				"cameras": [{
							"id": string,
							"name": string,
							"is_active": bool,
				}],
				"movement": [{
								"name": string,
								"label": string,
								"last_movement": int64, //unix time
				}],
				
	},
}
```

## При загрузке страницы Энергия(ответ на get_page_msg)
```json
{
	"type": "energy_page_msg",
	"request_id": uint32,
	"message": {
				"consumption": {
									"current": uint32,
									"today": uint32,
									"monthly": uint32,
				},
				"chart": {
							"start_time": int64, //unix time
							"granularity": uint16, //seconds
							"consumption": []uint32,
				},
				"category": [{
								"description": string,
								"icon": string,
								"consumption": uint32,
				}],
	},
}
```

## При загрузке страницы Уведомления(ответ на get_page_msg)
```json
{
	"type": "notifications_page_msg",
	"request_id": uint32,
	"message": {
			"notifications": [{
								"severity": uint8, //от 0 до 7
								"type": string,
								"message": string,
								"occurred_at": int64, //unix time
								"device_id": string, //может быть пустым если сообщение cистемное
								"is_viewed": bool,
			}],
	},
}
```

## При загрузке страницы Автоматизация(ответ на get_page_msg)
```json
{
	"type": "automation_page_msg",
	"request_id": uint32,
	"message": {
			"tasks": [{
						"id": string,
						"name": string,
						"description": string,
						"is_enabled": bool,
			}],
	},
}
```

## При загрузке страницы Погода(ответ на get_page_msg)
```json
{
	"type": "weather_page_msg",
	"request_id": uint32,
	"message": {
			"temp_unit": string, //°C, °F — вместе со знаком градуса
			"distance_unit": string, //meter, feet
			"current": {
							"location_name": string,
							"temp_current": float32,
							"visibility": uint16, //в метрах
							"humidity": uint8,
							"wind": uint16, //км\ч
							"pressure": uint16,
							"weather_code": uint8, //код погоды WMO 4677, как в Open-Meteo
							"is_day": bool, //false — ночная иконка (луна вместо солнца)
			},
			"forecast_day": [{
						"timestamp": int64, //unix time
						"weather_code": uint8,
						"is_day": bool,
						"rain_chance": uint8,
						"temperature": float32,
			}], //каждый час
			"forecast_week": [{
						"timestamp": int64, //unix time
						"weather_code": uint8, //иконка всегда дневная
						"rain_chance": uint8,
						"temperature": float32,
						"temperature_min": float32,
			}], //каждый день
	},
}
```

## Список устройств(ответ на get_devices_msg)
```json
{
	"type": "get_devices_resp_msg",
	"request_id": uint32,
	"message": {
				"devices": [{
								"id": string,
								"name": string,
								"type": string,
								"address": string, //empty if device offline
								"last_seen": int64, //unix time, 0 if device online
				}],
	},
}
```

## Список датчиков(ответ на get_sensors_msg)
```json
{
	"type": "get_sensors_resp_msg",
	"request_id": uint32,
	"message": {		
				"devices":{
							"id": string,
							"name": string,
							"description": string,
							"last_update": int64, //unix time
							"last_value": float64,
				},
	},
}
```

## Метрики(ответ на get_metrics_msg)
```json
{
	"type": "get_metrics_resp_msg",
	"request_id": uint32,
	"message": {		
				"label": string,
				"start_timestamp": int64, //unix time
				"granularity": int32,
				"devices": [{
								"device_id": string,
								"device_name": string,
								"values": []float64,
				}],
	},
}
```

## Ответ на другие пользовательские запросы:
```json
{
	"type": "response_status_msg",
	"request_id": uint32,
	"message": {
				"is_success": bool,
				"error": string //empty if success=true
	}
}
```

## Изменение акцентного цвета:
```json
{
	"type": "accent_color_msg",
	"request_id": uint32,
	"message": {
				"color": {
							"r": uint8,
							"g": uint8,
							"b": uint8,
				}
	}
}
```

# Исходящие сообщения

## Запрос страницы
```json
{
	"type": "get_page_msg",
	"request_id": uint32,
	"message": {
				"page_id": string, //dashboard, lighting, climate, devices, safety, energy, notifications, automation, weather
	},
}
```
Ответ: *_page_msg

## Запрос списка устройств
```json
{
	"type": "get_devices_msg",
	"request_id": uint32,
	"message": {
				"is_online": bool
	},
}
```
Ответ: get_devices_resp_msg

## Переименование устройства
```json
{
	"type": "rename_device_msg",
	"request_id": uint32,
	"message": {
				"device_id": string,
				"new_name": string,
	},
}
```
Ответ: response_status_msg

## Удаление устройства
```json
{
	"type": "delete_device_msg",
	"request_id": uint32,
	"message": {
				"device_id": string
	}
}
```
Ответ: response_status_msg

## Установить цвет и яркость в комнате
```json
{
	"type": "set_color_room_msg",
	"request_id": uint32,
	"message": {
				"room_id": string,
				"color": {
							"r": uint8,
							"g": uint8,
							"b": uint8
				}
	}
}
```
Ответ: response_status_msg

## Установить эффект в комнате
```json
{
	"type": "set_effect_room_msg",
	"request_id": uint32,
	"message": {
				"room_id": string,
				"effect_id": string, //none, fade, rainbow, pulse
				"speed": uint8
	}
}
```
Ответ: response_status_msg

## Установить яркость в комнате
```json
{
	"type": "set_brightness_room_msg",
	"request_id": uint32,
	"message": {
				"room_id": string,
				"brightness": uint8
	}
}
```
Ответ: response_status_msg

## Получение списка датчиков
```json
{
	"type": "get_sensors_msg",
	"request_id": uint32,
	"message": {
				"sensor_type": string //temperature, humidity, co2
	}
}
```
Ответ: get_sensors_resp_msg

## Получение метрик
```json
{
	"type": "get_metrics_msg",
	"request_id": uint32,
	"message": {
				"label": string,
				"period": int32,
				"granularity": int32,
				"device_id": string, //если оставить пустым, то придёт по всем устройствам
	}
}
```
Ответ: get_metrics_resp_msg

## Установить режим термостата
```json
{
	"type": "set_thermostat_mode_msg",
	"request_id": uint32,
	"message": {
				"mode": uint8 //0 auto, 1 cool, 2 dry, 3 heat, 255 disabled
	}
}
```
Ответ: response_status_msg

## Установить целевую температуру термостата
```json
{
	"type": "set_thermostat_temperature_msg",
	"request_id": uint32,
	"message": {
				"temperature": uint8
	}
}
```
Ответ: response_status_msg
