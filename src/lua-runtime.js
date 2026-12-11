import { raw } from 'wasmoon'

export const registerRuntimeHelpers = (state, handlers = {}) => {
    const { onLog = () => {}, onClear = () => {} } = handlers

    state.set('print', raw((thread, argCount) => {
        const values = []
        for (let i = 1; i <= argCount; i++) {
            values.push(thread.indexToString(i))
        }

        onLog(values)
        return 0
    }))

    state.set('clear', () => {
        onClear()
    })
}
