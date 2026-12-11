import { defineConfig } from 'vite'

const criticalLoadPlugin = () => ({
    name: 'critical-load-optimization',
    apply: 'build',
    transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
            const bundle = ctx.bundle
            if (!bundle) {
                return html
            }

            let result = html
            const preloadTags = []

            // Inline small entry stylesheet to eliminate a render-blocking request
            for (const [fileName, asset] of Object.entries(bundle)) {
                if (
                    asset.type === 'asset' &&
                    fileName.endsWith('.css') &&
                    /\/index-[^/]+\.css$/.test('/' + fileName)
                ) {
                    const href = '/' + fileName
                    const linkRe = new RegExp(`<link[^>]+href="${href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>\\s*`)
                    if (linkRe.test(result)) {
                        result = result.replace(linkRe, `<style>${asset.source}</style>\n`)
                        delete bundle[fileName]
                    }
                }
            }

            // Preload critical dynamically-imported editor chunk, its static imports, and its CSS to kill RTT waterfalls
            const preloaded = new Set()
            const addModulePreload = (file) => {
                if (!preloaded.has(file)) {
                    preloaded.add(file)
                    preloadTags.push(`<link rel="modulepreload" crossorigin href="/${file}">`)
                }
            }

            for (const [fileName, output] of Object.entries(bundle)) {
                if (output.type === 'chunk' && output.name === 'monacolua') {
                    addModulePreload(fileName)
                    for (const dep of output.imports || []) {
                        addModulePreload(dep)
                    }
                    for (const cssFile of output.viteMetadata?.importedCss || []) {
                        preloadTags.push(`<link rel="preload" as="style" crossorigin href="/${cssFile}">`)
                    }
                }
            }

            if (preloadTags.length > 0) {
                result = result.replace('</head>', `  ${preloadTags.join('\n  ')}\n</head>`)
            }

            return result
        },
    },
})

export default defineConfig({
    root: 'src',
    publicDir: false,
    plugins: [criticalLoadPlugin()],
    define: {
        global: 'globalThis',
    },
    worker: {
        format: 'es',
    },
    build: {
        outDir: '../dist',
        emptyOutDir: true,
        target: 'es2025',
    },
})
