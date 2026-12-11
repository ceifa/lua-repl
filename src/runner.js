import wasmFile from 'wasmoon/dist/glue.wasm?url'
import { LuaRuntime } from 'wasmoon'
import { registerRuntimeHelpers } from './lua-runtime'

const LOG_BATCH_SIZE = 512
const LOG_FLUSH_INTERVAL_MS = 16

const luaPromise = LuaRuntime.load({ wasmFile })

let activeOnLog = () => {}
let activeOnClear = () => {}
let warmState = null
let warmupScheduled = false

const createPreparedState = (lua) => {
    const state = lua.createState()
    registerRuntimeHelpers(state, {
        onLog(line) {
            activeOnLog(line)
        },
        onClear() {
            activeOnClear()
        },
    })
    return state
}

const prepareWarmState = async () => {
    if (warmState) {
        return
    }
    const lua = await luaPromise
    if (!warmState) {
        warmState = createPreparedState(lua)
    }
}

const scheduleWarmup = () => {
    if (warmupScheduled || warmState) {
        return
    }
    warmupScheduled = true
    setTimeout(() => {
        warmupScheduled = false
        prepareWarmState().catch(() => {})
    }, 0)
}

// Start warming WASM + initial Lua state immediately when the worker boots
prepareWarmState().catch(() => {})

const execute = async (luaCode) => {
    console.clear()

    let state = warmState
    warmState = null
    if (!state) {
        const lua = await luaPromise
        state = createPreparedState(lua)
    }

    const logBuffer = []
    let lastFlush = performance.now()

    const flushLogs = () => {
        if (logBuffer.length === 0) {
            return
        }
        const chunk = logBuffer.join('\n')
        logBuffer.length = 0
        lastFlush = performance.now()
        console.log(chunk)
        self.postMessage({ type: 'logBatch', data: chunk })
    }

    activeOnLog = (line) => {
        logBuffer.push(line)
        if (
            logBuffer.length >= LOG_BATCH_SIZE ||
            (logBuffer.length >= 32 && performance.now() - lastFlush >= LOG_FLUSH_INTERVAL_MS)
        ) {
            flushLogs()
        }
    }

    activeOnClear = () => {
        logBuffer.length = 0
        lastFlush = performance.now()
        self.postMessage({ type: 'clear' })
        console.clear()
    }

    const startTime = performance.now()
    let memoryUsed
    try {
        // Sync is faster
        // We are inside a web worker, should not worry about blocking the main thread
        const result = state.doStringSync(luaCode)
        if (result) {
            logBuffer.push(String(result))
        }
        flushLogs()
    } catch (err) {
        flushLogs()
        self.postMessage({ type: 'error', data: err.toString() })
        console.error(err)
    } finally {
        const duration = performance.now() - startTime
        try {
            memoryUsed = state.gc.count()
        } catch {
            // ignore — state may be in a bad shape
        }
        activeOnLog = () => {}
        activeOnClear = () => {}
        state.close()
        self.postMessage({ type: 'finished', data: { duration, memoryUsed } })
        scheduleWarmup()
    }
}

self.onmessage = ({ data: { type, data } }) => {
    if (type === 'execute') {
        execute(data)
    } else if (type === 'warmup') {
        prepareWarmState().catch(() => {})
    }
}
