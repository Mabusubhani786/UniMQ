"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.onEvent = onEvent;
exports.connectMqtt = connectMqtt;
exports.disconnectMqtt = disconnectMqtt;
exports.subscribeMqtt = subscribeMqtt;
exports.unsubscribeMqtt = unsubscribeMqtt;
exports.publishMqtt = publishMqtt;
exports.getState = getState;
const mqtt_1 = __importDefault(require("mqtt"));
let client = null;
let subscriptions = new Set();
let eventCallbacks = [];
function onEvent(callback) {
    eventCallbacks.push(callback);
    return () => {
        eventCallbacks = eventCallbacks.filter((cb) => cb !== callback);
    };
}
function emitEvent(event) {
    eventCallbacks.forEach((callback) => callback(event));
}
function buildUrl(config) {
    const protocolMap = {
        mqtt: "mqtt://",
        mqtts: "mqtts://",
        ws: "ws://",
        wss: "wss://",
    };
    return `${protocolMap[config.protocol]}${config.host}:${config.port}`;
}
function connectMqtt(config) {
    if (client) {
        client.end(true);
        client = null;
    }
    const url = buildUrl(config);
    const options = {
        clientId: config.clientId || `unimq-${Date.now()}`,
        username: config.username || undefined,
        password: config.password || undefined,
        keepalive: config.keepAlive || 60,
        clean: config.cleanSession ?? true,
        reconnectPeriod: config.reconnectPeriod || 5000,
        connectTimeout: config.connectTimeout || 10000,
        protocolVersion: config.mqttVersion === "5.0" ? 5 : 4,
    };
    try {
        client = mqtt_1.default.connect(url, options);
        client.on("connect", () => {
            emitEvent({ type: "connected", payload: {} });
        });
        client.on("message", (topic, payload, packet) => {
            emitEvent({
                type: "message",
                payload: {
                    topic,
                    payload: payload.toString(),
                    qos: packet.qos,
                    retained: packet.retain,
                },
            });
        });
        client.on("error", (err) => {
            disconnectMqtt();
            emitEvent({
                type: "error",
                payload: { message: err.message },
            });
        });
        client.on("close", () => {
            disconnectMqtt();
            emitEvent({ type: "disconnected", payload: {} });
        });
        client.on("offline", () => {
            emitEvent({
                type: "error",
                payload: { message: "Client offline" },
            });
        });
        client.on("reconnect", () => {
            emitEvent({ type: "reconnecting", payload: {} });
        });
        return { success: true, url };
    }
    catch (err) {
        return {
            success: false,
            error: err instanceof Error ? err.message : "Connection failed",
        };
    }
}
function disconnectMqtt() {
    if (client) {
        client.end(true);
        client = null;
    }
    subscriptions.clear();
}
function subscribeMqtt(topic) {
    if (client && client.connected) {
        client.subscribe(topic, (err) => {
            if (!err) {
                subscriptions.add(topic);
            }
        });
    }
    return { success: true };
}
function unsubscribeMqtt(topic) {
    if (client && client.connected) {
        client.unsubscribe(topic);
        subscriptions.delete(topic);
    }
    return { success: true };
}
function publishMqtt(topic, payload, qos, retain) {
    if (client && client.connected) {
        client.publish(topic, payload, { qos, retain });
    }
    return { success: true };
}
function getState() {
    const isConnected = client?.connected ?? false;
    const status = isConnected ? "connected" : "disconnected";
    return {
        isConnected,
        status,
        subscriptions: Array.from(subscriptions),
    };
}
