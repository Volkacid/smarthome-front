// Configuration for Smart Home WebSocket Connection
// This file replaces the need to read config.yaml from the browser
window.SmartHomeConfig = {
    // WebSocket endpoint (token will be added automatically)
    ws_endpoint: "ws://127.0.0.1:3333/ws/user",
    
    // User authentication token (will be appended to URL as query parameter)
    user_token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJjb25uZWN0aW9uX3Byb3RvY29sIjoxLCJ1c2VyX2lkIjoiZTZhOWJiNmItMWRhNC01NjA5LTFhODAtZmNmNDZlYzc3OGNmIiwidXNlcl9uYW1lIjoiVGVzdCB1c2VyIn0.AA9Bek1mxBYcgMjCcPTUM6ottoL9amCoZfyT4lLMcTE",
    
    // Connection settings
    maxReconnectAttempts: 5,
    reconnectInterval: 5000, // 5 seconds
    connectionTimeout: 10000, // 10 seconds
    requestTimeout: 10000, // 10 seconds
    
    // Debug settings
    debug: true,
    logLevel: 'info' // 'debug', 'info', 'warn', 'error'
};

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = window.SmartHomeConfig;
}
