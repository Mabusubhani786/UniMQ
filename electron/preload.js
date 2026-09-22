const { contextBridge, ipcRenderer } = require("electron");
const mqttApi = {
    connect: (config) => ipcRenderer.invoke("mqtt:connect", config),
    disconnect: () => ipcRenderer.invoke("mqtt:disconnect"),
    subscribe: (topic) => ipcRenderer.invoke("mqtt:subscribe", topic),
    unsubscribe: (topic) => ipcRenderer.invoke("mqtt:unsubscribe", topic),
    publish: (topic, payload, qos, retain) => ipcRenderer.invoke("mqtt:publish", topic, payload, qos, retain),
    getState: () => ipcRenderer.invoke("mqtt:getState"),
    onEvent: (callback) => {
        const listener = (_event, data) => callback(data);
        ipcRenderer.on("mqtt:event", listener);
        return () => ipcRenderer.removeListener("mqtt:event", listener);
    },
};
contextBridge.exposeInMainWorld("mqtt", mqttApi);
