import wasmFile from 'wasmoon/dist/glue.wasm?url'
import { LuaRuntime } from 'wasmoon'

let validatorStatePromise

const getValidatorState = () => {
    validatorStatePromise ||= LuaRuntime.load({ wasmFile, fs: 'none' }).then(lua =>
        lua.createState({ libs: false, inject: false })
    )
    return validatorStatePromise
}

const clampLine = (line, totalLines) => Math.min(Math.max(line, 1), Math.max(totalLines, 1))

const parseRuntimeError = (source, message) => {
    const lines = source.split('\n')
    const scopedMatch = message.match(/\[string\s+"editor"\]:(\d+):\s*(.+)$/)
    const genericMatch = message.match(/:(\d+):\s*(.+)$/)
    const [, rawLine = '1', details = message] = scopedMatch || genericMatch || []
    const line = clampLine(Number(rawLine), lines.length)
    const lineText = lines[line - 1] || ''
    const nearToken = details.match(/near '([^']+)'/)
    const eofToken = /near <eof>/.test(details)

    if (eofToken || nearToken?.[1] === '<eof>') {
        const column = lineText.length + 1
        return {
            line,
            startColumn: column,
            endColumn: column + 1,
            message: details,
        }
    }

    if (nearToken?.[1] && nearToken[1] !== '?') {
        const token = nearToken[1]
        const tokenIndex = lineText.lastIndexOf(token)
        if (tokenIndex >= 0) {
            return {
                line,
                startColumn: tokenIndex + 1,
                endColumn: tokenIndex + token.length + 1,
                message: details,
            }
        }
    }

    return {
        line,
        startColumn: 1,
        endColumn: Math.min(lineText.length + 1, 2),
        message: details,
    }
}

export const validateLuaSource = async (source, options = {}) => {
    const state = await getValidatorState()

    try {
        state.loadString(source, { name: 'editor' })
        return {
            version: options.version,
            diagnostics: [],
        }
    } catch (error) {
        const parsed = parseRuntimeError(source, error.message || String(error))
        return {
            version: options.version,
            diagnostics: [
                {
                    severity: 'error',
                    code: 'runtime-syntax',
                    message: parsed.message,
                    startLineNumber: parsed.line,
                    startColumn: parsed.startColumn,
                    endLineNumber: parsed.line,
                    endColumn: parsed.endColumn,
                },
            ],
        }
    } finally {
        try {
            state.setTop(0)
        } catch {
            validatorStatePromise = undefined
        }
    }
}
