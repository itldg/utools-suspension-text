const { ipcRenderer } = require('electron')
// 存储只与当前设备相关的信息
const nativeId = utools.getNativeId() + '/'
const fs = require('fs')
const path = require('path')
// 同步库只保存用户数据(文本、设置等)，避免放大账号同步体积
const SYNC_KEYS = ['lastText', 'option', 'readonly', 'AlwaysOnTop', 'new']
// 设备本地状态(字体缓存、窗口尺寸位置、上次保存目录)，旧版本曾写在同步库中，需要迁移
const LOCAL_KEYS = ['fontListCache', 'width', 'height', 'position', 'save_dir']
// 设备本地状态文件，存放在插件本地数据目录，不随账号同步
const localStoreFile = path.join(utools.getPath('userData'), 'suspension-text', 'localStore.json')
let localStoreDirty = false
let localStore = loadLocalStore()

function loadLocalStore() {
	try {
		const data = JSON.parse(fs.readFileSync(localStoreFile, 'utf8'))
		return data && typeof data === 'object' ? data : {}
	} catch (e) {
		return {}
	}
}
function saveLocalStore() {
	try {
		fs.mkdirSync(path.dirname(localStoreFile), { recursive: true })
		fs.writeFileSync(localStoreFile, JSON.stringify(localStore))
	} catch (e) {
		console.error('保存本地数据失败', e)
	}
}
function getNow() {
	const now = new Date()
	const year = now.getFullYear()
	const month = String(now.getMonth() + 1).padStart(2, '0')
	const day = String(now.getDate()).padStart(2, '0')
	const hours = String(now.getHours()).padStart(2, '0')
	const minutes = String(now.getMinutes()).padStart(2, '0')
	const seconds = String(now.getSeconds()).padStart(2, '0')

	const currentDateTime = `${year}_${month}_${day} ${hours}_${minutes}_${seconds}`
	return currentDateTime
}
function show() {
	const ubWindow = utools.createBrowserWindow(
		'win.html',
		{
			show: false,
			// 无任务栏图标
			skipTaskbar: true,
			//不能最大最小化
			minimizable: false,
			maximizable: false,
			//最小尺寸
			minWidth: 250,
			minHeight: 10,
			// 全屏
			fullscreenable: false,
			//背景透明，防止放大缩小时出现白框
			transparent: true,
			backgroundColor: '#00000000',
			frame: false,
			// alwaysOnTop: true,//改为自定义
			// 无边框
			thickFrame: false,
			webPreferences: {
				preload: 'win_preload.js',
				devTools: true,
			},
		},
		() => {
			if (utools.isDev()) {
				ubWindow.webContents.openDevTools()
			}

			//调整窗口尺寸
			ipcRenderer.on('resize', (event, width, height) => {
				if (event.senderId != ubWindow.webContents.id) return
				ubWindow.setSize(parseInt(width), parseInt(height))
				ubWindow.center() // 窗口居中
			})

			//保存悬浮文本
			ipcRenderer.on('saveText', (event, text) => {
				if (event.senderId != ubWindow.webContents.id) return
				let save_dir = localStore['save_dir']
				if (save_dir == null) {
					save_dir = utools.getPath('downloads')
				}
				let defaultPath = save_dir + '/悬浮文本_' + getNow() + '.txt'
				let savePath = utools.showSaveDialog({
					title: '保存悬浮文本',
					defaultPath: defaultPath,
					buttonLabel: '保存',
				})
				if (savePath) {
					try {
						fs.writeFileSync(savePath, text)
					} catch (err) {
						utools.showNotification('保存失败：' + (err && err.message ? err.message : err))
						return
					}
					const folderPath = path.dirname(savePath)
					localStore['save_dir'] = folderPath
					saveLocalStore()
					utools.showNotification('保存成功')
					utools.shellShowItemInFolder(savePath)
				}
			})

			//复制悬浮文本
			ipcRenderer.on('copyText', (event, text) => {
				if (event.senderId != ubWindow.webContents.id) return
				if (utools.copyText(text)) {
					utools.showNotification('内容已复制')
				} else {
					utools.showNotification('复制内容失败')
				}
			})
			ipcRenderer.on('dbSetItem', (event, key, value) => {
				if (event.senderId != ubWindow.webContents.id) return
				//只允许写入用户数据键，设备状态等其他数据请存本地
				if (!SYNC_KEYS.includes(key)) return
				utools.dbStorage.setItem(nativeId + key, value)
			})

			//设备本地状态读取
			ipcRenderer.on('localGet', (event, id, key) => {
				if (event.senderId != ubWindow.webContents.id) return
				const value = Object.prototype.hasOwnProperty.call(localStore, key) ? localStore[key] : null
				ipcRenderer.sendTo(ubWindow.webContents.id, 'localValue', id, value)
			})
			//设备本地状态保存，只接受设备状态键
			ipcRenderer.on('localSet', (event, key, value) => {
				if (event.senderId != ubWindow.webContents.id) return
				if (!LOCAL_KEYS.includes(key)) return
				if (value === null || value === undefined) {
					delete localStore[key]
				} else {
					localStore[key] = value
				}
				saveLocalStore()
			})

			// ipcMain.handle('dbGetItem', (event, args) => {
			// 	// if (event.senderId != ubWindow.webContents.id) return
			// 	return utools.dbStorage.getItem(nativeId + args.key)
			// })

			ipcRenderer.on('dbRemoveItem', (event, key) => {
				if (event.senderId != ubWindow.webContents.id) return
				if (!SYNC_KEYS.includes(key)) return
				utools.dbStorage.removeItem(nativeId + key)
			})
			function setOnTop() {
				// 设置窗口在所有工作区都可见
				ubWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
				ubWindow.setAlwaysOnTop(true, 'screen-saver') // 设置窗口置顶状态
			}
			//设置窗口置顶 value不等于空时设置为置顶
			ipcRenderer.on('setAlwaysOnTop', (event, value) => {
				if (event.senderId != ubWindow.webContents.id) return
				if (value) {
					setOnTop()
				} else {
					ubWindow.setAlwaysOnTop(false) // 设置窗口非置顶状态
				}

				utools.dbStorage.setItem(nativeId + 'AlwaysOnTop', value)
			})
			if (!!localStorage.getItem('AlwaysOnTop')) {
				setOnTop()
			}
			//拖拽移动窗口(纯css的win支持不好,光标不变化)
			ipcRenderer.on('moveBounds', (event, x, y, width, height) => {
				if (event.senderId != ubWindow.webContents.id) return
				let newBounds = {
					x: parseInt(x),
					y: parseInt(y),
					width: parseInt(width),
					height: parseInt(height),
				}
				ubWindow.setBounds(newBounds)
			})

			// 显示
			ubWindow.show()
			// 初始化
			ipcRenderer.sendTo(ubWindow.webContents.id, 'init')
		}
	)
}
window.exports = {
	suspend: {
		mode: 'none',
		args: {
			enter: (action) => {
				window.utools.hideMainWindow()
				localStorage.clear()
				const datas = utools.db.allDocs(nativeId)
				datas.forEach((data) => {
					const key = data._id.substr(nativeId.length)
					//旧版本把设备状态写在同步库中，迁移到本地数据目录并清理
					if (LOCAL_KEYS.includes(key)) {
						if (localStore[key] === undefined) {
							localStore[key] = data.value
							localStoreDirty = true
						}
						utools.dbStorage.removeItem(data._id)
						return
					}
					localStorage.setItem(key, data.value)
				})
				if (localStoreDirty) {
					saveLocalStore()
					localStoreDirty = false
				}
				if (action.type === 'over') {
					localStorage.setItem('clipText', action.payload)
					localStorage.setItem('new', true)
				}
				show()
				if (!utools.isDev()) {
					window.utools.outPlugin()
				}
			},
		},
	},
}
