import { describe, expect, it } from 'vitest'
import { validateLuaSource } from '../src/lua-validate'

describe('lua runtime validation', () => {
    it('accepts Lua 5.4 syntax supported by Wasmoon', async () => {
        const result = await validateLuaSource('local answer <const> = 42\nreturn answer')

        expect(result.diagnostics).toEqual([])
    })

    it('reports syntax failures without executing user code', async () => {
        const result = await validateLuaSource('function (')

        expect(result.diagnostics).toEqual([
            expect.objectContaining({
                code: 'runtime-syntax',
                severity: 'error',
            }),
        ])
    })

    it('maps eof syntax errors to the end of the last parsed line', async () => {
        const source = [
            'function broken()',
            '    print("hi")',
        ].join('\n')

        const result = await validateLuaSource(source)

        expect(result.diagnostics).toEqual([
            expect.objectContaining({
                code: 'runtime-syntax',
                startLineNumber: 2,
                startColumn: '    print("hi")'.length + 1,
            }),
        ])
    })

    it('reuses validation state cleanly across alternating invalid and valid sources without executing code', async () => {
        const invalid = await validateLuaSource('local = 123', { version: 1 })
        expect(invalid.diagnostics).toHaveLength(1)
        expect(invalid.version).toBe(1)

        const valid = await validateLuaSource('while true do error("never runs") end', { version: 2 })
        expect(valid.diagnostics).toEqual([])
        expect(valid.version).toBe(2)

        const invalidAgain = await validateLuaSource('return (1 +', { version: 3 })
        expect(invalidAgain.diagnostics).toHaveLength(1)
        expect(invalidAgain.version).toBe(3)
    })
})
