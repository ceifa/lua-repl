import { analyzeLua, createCompletionItems, summarizeLuaAnalysis } from './lua-analysis-core'

const analysisCache = new Map()
let validateModulePromise

const loadValidator = () => {
    validateModulePromise ||= import('./lua-validate')
    return validateModulePromise
}

const ensureAnalysis = request => {
    const cached = analysisCache.get(request.uri)
    if (cached && cached.version === request.version) {
        return cached.analysis
    }

    const analysis = analyzeLua(request)
    analysisCache.set(request.uri, {
        version: request.version,
        source: request.source,
        analysis,
    })

    return analysis
}

self.onmessage = async ({ data }) => {
    const { type, request, id } = data

    if (type === 'analyze') {
        const analysis = ensureAnalysis(request)
        self.postMessage({
            type: 'analyzeResult',
            id,
            response: summarizeLuaAnalysis(analysis),
        })
        return
    }

    if (type === 'complete') {
        const analysis = ensureAnalysis(request)
        self.postMessage({
            type: 'completeResult',
            id,
            response: {
                uri: request.uri,
                version: request.version,
                suggestions: createCompletionItems(analysis, request.position),
            },
        })
        return
    }

    if (type === 'validate') {
        const cached = analysisCache.get(request.uri)
        const source =
            typeof request.source === 'string'
                ? request.source
                : cached && cached.version === request.version
                    ? cached.source
                    : ''

        const { validateLuaSource } = await loadValidator()
        const response = await validateLuaSource(source, { version: request.version })
        self.postMessage({
            type: 'validateResult',
            id,
            response,
        })
    }
}
