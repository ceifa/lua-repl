import path from 'node:path'
import { defineConfig } from 'vite'

const monacoTrimPlugin = () => {
    const stubs = new Map([
        ['/diffEditor/diffEditorWidget.js', '\0monaco-stub:diffEditor'],
        ['/multiDiffEditor/multiDiffEditorWidget.js', '\0monaco-stub:multiDiffEditor'],
        ['/diff/linesDiffComputers.js', '\0monaco-stub:linesDiffComputers'],
        ['/gpu/viewGpuContext.js', '\0monaco-stub:viewGpuContext'],
        ['/viewLinesGpu/viewLinesGpu.js', '\0monaco-stub:viewLinesGpu'],
        ['/viewLinesGpu/gpuMarkOverlay.js', '\0monaco-stub:gpuMarkOverlay'],
        ['/rulersGpu/rulersGpu.js', '\0monaco-stub:rulersGpu'],
        ['/minimap/minimap.js', '\0monaco-stub:minimap'],
        ['/quickInput/standaloneQuickInputService.js', '\0monaco-stub:quickInput'],
        ['/platform/list/browser/listService.js', '\0monaco-stub:listService'],
        ['/gotoSymbol/browser/link/goToDefinitionAtPosition.js', '\0monaco-stub:gotoDef'],
        ['/codeAction/browser/codeActionController.js', '\0monaco-stub:codeActionCtrl'],
        ['/codeAction/browser/codeAction.js', '\0monaco-stub:codeAction'],
        ['/dropOrPasteInto/browser/copyPasteController.js', '\0monaco-stub:copyPaste'],
        ['/inlayHints/browser/inlayHintsController.js', '\0monaco-stub:inlayHints'],
        ['/colorPicker/browser/hoverColorPicker/hoverColorPickerParticipant.js', '\0monaco-stub:hoverColorPickerParticipant'],
        ['/colorPicker/browser/hoverColorPicker/hoverColorPicker.js', '\0monaco-stub:hoverColorPicker'],
    ])

    const stubSources = {
        '\0monaco-stub:diffEditor': 'export class DiffEditorWidget {}',
        '\0monaco-stub:multiDiffEditor': 'export class MultiDiffEditorWidget {}',
        '\0monaco-stub:linesDiffComputers':
            'export const linesDiffComputers = { getLegacy: () => null, getDefault: () => null, getAdvancedExternal: () => null, getAdvancedWasm: () => null };',
        '\0monaco-stub:viewGpuContext': 'export class ViewGpuContext {}',
        '\0monaco-stub:viewLinesGpu': 'export class ViewLinesGpu {}',
        '\0monaco-stub:gpuMarkOverlay': 'export class GpuMarkOverlay {}',
        '\0monaco-stub:rulersGpu': 'export class RulersGpu {}',
        '\0monaco-stub:minimap': `
            import { ViewPart } from 'monaco-editor/editor/browser/view/viewPart';
            import { createFastDomNode } from 'monaco-editor/base/browser/fastDomNode';
            export class Minimap extends ViewPart {
                constructor(context) {
                    super(context);
                    this._domNode = createFastDomNode(document.createElement('div'));
                }
                getDomNode() { return this._domNode; }
                prepareRender() {}
                render() {}
            }
        `,
        '\0monaco-stub:quickInput': 'export class StandaloneQuickInputService {}',
        '\0monaco-stub:listService': `
            import { createDecorator } from 'monaco-editor/platform/instantiation/common/instantiation';
            import { DisposableStore, toDisposable } from 'monaco-editor/base/common/lifecycle';
            export const IListService = createDecorator('listService');
            export class ListService {
                constructor() {
                    this.disposables = new DisposableStore();
                    this.lists = [];
                    this._lastFocusedWidget = undefined;
                }
                get lastFocusedList() { return this._lastFocusedWidget; }
                setLastFocusedList(widget) { this._lastFocusedWidget = widget; }
                register(widget) {
                    const entry = { widget };
                    this.lists.push(entry);
                    return toDisposable(() => {
                        const idx = this.lists.indexOf(entry);
                        if (idx >= 0) this.lists.splice(idx, 1);
                        if (this._lastFocusedWidget === widget) this._lastFocusedWidget = undefined;
                    });
                }
                dispose() { this.disposables.dispose(); }
            }
        `,
        '\0monaco-stub:gotoDef':
            'export class GotoDefinitionAtPositionEditorContribution { static get() { return null; } }',
        '\0monaco-stub:codeActionCtrl':
            'export class CodeActionController { static get() { return null; } }',
        '\0monaco-stub:codeAction': `
            export const quickFixCommandId = 'editor.action.quickFix';
            export const ApplyCodeActionReason = { FromProblemsHover: 'problemsHover' };
            export async function getCodeActions() {
                return { validActions: [], allActions: [], hasAutoFix: false, hasAIFix: false, allAIFixes: false, dispose() {} };
            }
        `,
        '\0monaco-stub:copyPaste':
            'export class CopyPasteController { static get() { return null; } }',
        '\0monaco-stub:inlayHints':
            'export class InlayHintsController { static get() { return null; } } export class RenderedInlayHintLabelPart {}',
        '\0monaco-stub:hoverColorPickerParticipant':
            'export class ColorHover {} export class HoverColorPickerParticipant {}',
        '\0monaco-stub:hoverColorPicker':
            'export function isOnColorDecorator() { return false; }',
    }

    return {
        name: 'monaco-trim-unused',
        enforce: 'pre',
        resolveId(id, importer) {
            if (!importer || !importer.includes('monaco-editor')) {
                return null
            }

            const resolved = id.startsWith('.')
                ? path.resolve(path.dirname(importer), id).replaceAll('\\', '/')
                : id

            for (const [suffix, virtualId] of stubs) {
                if (resolved.endsWith(suffix)) {
                    return virtualId
                }
            }

            return null
        },
        load(id) {
            return stubSources[id] ?? null
        },
    }
}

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
    plugins: [monacoTrimPlugin(), criticalLoadPlugin()],
    define: {
        global: 'globalThis',
    },
    worker: {
        format: 'es',
        plugins: () => [monacoTrimPlugin()],
    },
    build: {
        outDir: '../dist',
        emptyOutDir: true,
        target: 'es2025',
    },
})
