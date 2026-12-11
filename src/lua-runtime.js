import { raw } from 'wasmoon'

export const registerRuntimeHelpers = (state, handlers = {}) => {
    const { onLog = () => {}, onClear = () => {} } = handlers

    state.set('print', raw((thread, argCount) => {
        if (argCount === 0) {
            onLog('')
            return 0
        }

        if (argCount === 1) {
            onLog(thread.indexToString(1))
            return 0
        }

        const values = new Array(argCount)
        for (let i = 1; i <= argCount; i++) {
            values[i - 1] = thread.indexToString(i)
        }

        onLog(values.join('\t'))
        return 0
    }))

    state.set('clear', () => {
        onClear()
    })
}
