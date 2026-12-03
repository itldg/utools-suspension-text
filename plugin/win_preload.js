const { ipcRenderer } = require('electron')
let winId
ipcRenderer.on('init', (event) => {
	winId = event.senderId
	window.init()
})

window.resize = (width, height) => {
	ipcRenderer.sendTo(winId, 'resize', width, height)
}

window.saveText = (text) => {
	ipcRenderer.sendTo(winId, 'saveText', text)
}
window.copyText = (text) => {
	ipcRenderer.sendTo(winId, 'copyText', text)
}

window.moveBounds = (x, y, width, height) => {
	ipcRenderer.sendTo(winId, 'moveBounds', x, y, width, height)
}

window.dbSetItem = (key, value) => {
	// console.log('dbSetItem', key, value)
	ipcRenderer.sendTo(winId, 'dbSetItem', key, value)
	// localStorage.setItem(key, value)
}

window.dbRemoveItem = (key) => {
	// console.log('dbRemoveItem', key)
	ipcRenderer.sendTo(winId, 'dbRemoveItem', key)
	// localStorage.removeItem(key)
}

// 设备本地状态(字体缓存、窗口尺寸位置)读写，保存在插件本地数据目录，不进入同步库
let localGetSeq = 0
const localGetCallbacks = new Map()
window.localGetItem = (key, callback) => {
	const id = ++localGetSeq
	localGetCallbacks.set(id, callback)
	ipcRenderer.sendTo(winId, 'localGet', id, key)
}
window.localSetItem = (key, value) => {
	ipcRenderer.sendTo(winId, 'localSet', key, value)
}
ipcRenderer.on('localValue', (event, id, value) => {
	const callback = localGetCallbacks.get(id)
	if (!callback) return
	localGetCallbacks.delete(id)
	callback(value)
})

window.setAlwaysOnTop = (value) => {
	ipcRenderer.sendTo(winId, 'setAlwaysOnTop', !!value ? 'true' : '')
}
