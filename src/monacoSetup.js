import { loader } from '@monaco-editor/react'
import { initLSP } from './themeloader'

export function setupMonacoProviders({ getDataTree = () => ({}), getApiClasses = () => ({}) } = {}) {
    let formattingProvider = null
    let completionProvider = null
    let semanticProvider = null

    loader.init().then(monaco => {
        try {
            formattingProvider = monaco.languages.registerDocumentFormattingEditProvider('lua', {
                provideDocumentFormattingEdits: (model) => {
                    const lines = model.getLinesContent()
                    const edits = []
                    let indentLevel = 0
                    const indentChar = '\t'

                    for (let i = 0; i < lines.length; i++) {
                        const line = lines[i]
                        const trimmed = line.trim()
                        if (trimmed.length === 0) continue

                        if (/^(end|until|else|elseif|\}|\))/.test(trimmed)) {
                            indentLevel = Math.max(0, indentLevel - 1)
                        }

                        const newIndent = indentChar.repeat(indentLevel)
                        const currentIndentMatch = line.match(/^\s*/)
                        const currentIndent = currentIndentMatch ? currentIndentMatch[0] : ''

                        if (currentIndent !== newIndent) {
                            edits.push({
                                range: new monaco.Range(i + 1, 1, i + 1, currentIndent.length + 1),
                                text: newIndent
                            })
                        }

                        const isBlockStart = /\b(then|do|repeat)\b\s*(--.*)?$/.test(trimmed) ||
                            /(\{|\()\s*(--.*)?$/.test(trimmed) ||
                            /\bfunction\b/.test(trimmed)
                        const isInline = /\bend\b\s*(--.*)?$/.test(trimmed) || /\}\s*(--.*)?$/.test(trimmed)

                        if (isBlockStart && !isInline) {
                            indentLevel++
                        } else if (/^(else|elseif)\b/.test(trimmed)) {
                            indentLevel++
                        }
                    }
                    return edits
                }
            })

            completionProvider = monaco.languages.registerCompletionItemProvider('lua', {
                triggerCharacters: ['.', ':', '"', "'"],
                provideCompletionItems: (model, position) => {
                    const line = model.getValueInRange({
                        startLineNumber: position.lineNumber, startColumn: 1,
                        endLineNumber: position.lineNumber, endColumn: position.column
                    })

                    const regex = /(?:game|workspace)[.:]([a-zA-Z0-9_.:]*)$/i
                    const match = line.match(regex)
                    if (!match) return

                    let tree = getDataTree()
                    if (!tree || typeof tree !== 'object' || Object.keys(tree).length === 0) {
                        tree = {
                            Workspace: { _type: 'Instance', _className: 'Workspace' },
                            Players: { _type: 'Instance', _className: 'Players' },
                            Lighting: { _type: 'Instance', _className: 'Lighting' },
                            ReplicatedStorage: { _type: 'Instance', _className: 'ReplicatedStorage' },
                            CoreGui: { _type: 'Instance', _className: 'CoreGui' },
                            HttpService: { _type: 'Instance', _className: 'HttpService' },
                            RunService: { _type: 'Instance', _className: 'RunService' }
                        }
                    }
                    if (!tree.GetService) tree.GetService = { _type: 'Method' }
                    if (!tree.GetChildren) tree.GetChildren = { _type: 'Method' }
                    if (!tree.FindFirstChild) tree.FindFirstChild = { _type: 'Method' }

                    let current = tree
                    const textToLower = line.toLowerCase()
                    const isWorkspace = textToLower.match(/(^|\s)workspace[.:]/)
                    if (isWorkspace && !textToLower.match(/(^|\s)game\.workspace[.:]/)) {
                        current = tree['Workspace'] || current
                    }

                    const path = match[1]
                    if (typeof path === 'string') {
                        const parts = path.split(/[.:]/)
                        parts.pop()
                        for (const p of parts) {
                            if (current && current[p] && typeof current[p] === 'object') {
                                current = current[p]
                            } else { current = null; break }
                        }
                    }

                    if (!current || typeof current !== 'object') return

                    const apiClasses = getApiClasses()
                    if (current._type === 'Instance' || current._className) {
                        if (apiClasses && current._className) {
                            let className = current._className
                            let depth = 0
                            while (className && apiClasses[className] && depth < 20) {
                                depth++
                                const classData = apiClasses[className]
                                if (classData.Members) {
                                    classData.Members.forEach(m => {
                                        if (current[m.Name]) return
                                        if (m.MemberType === 'Function' || m.MemberType === 'Event') current[m.Name] = { _type: 'Method' }
                                        else if (m.MemberType === 'Property') current[m.Name] = { _type: 'Property', _valueType: m.ValueType || 'any' }
                                    })
                                }
                                className = classData.Superclass
                            }
                        } else {
                            ['GetService','FindFirstChild','WaitForChild','Destroy','GetChildren','GetDescendants','Clone','ClearAllChildren','IsA'].forEach(m => { if (!current[m]) current[m] = { _type: 'Method' } })
                            ['Name','Parent','ClassName','Archivable'].forEach(p => { if (!current[p]) current[p] = { _type: 'Property', _valueType: 'any' } })
                        }
                    }

                    const keys = current.Children
                        ? current.Children.map(c => c.Name || 'Unknown')
                        : Object.keys(current).filter(k => !k.startsWith('_') && current[k] !== null && typeof current[k] === 'object')

                    if (keys.length === 0) return { suggestions: [] }

                    const isMethodTrigger = typeof path === 'string' && path.includes(':') && !path.split(':').pop().includes('.')
                    const word = model.getWordUntilPosition(position)
                    const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn }

                    return {
                        suggestions: keys.map(key => {
                            if (typeof key !== 'string' || key.trim() === '') return null
                            const insertText = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key) ? key : `["${key}"]`
                            const itemInfo = current[key]
                            const isProp = itemInfo && itemInfo._type === 'Property'
                            const isMethod = itemInfo && itemInfo._type === 'Method'
                            if (isMethodTrigger && !isMethod) return null
                            return {
                                label: key,
                                kind: isProp ? monaco.languages.CompletionItemKind.Property : isMethod ? monaco.languages.CompletionItemKind.Method : monaco.languages.CompletionItemKind.Class,
                                insertText,
                                detail: isProp ? `Property<${itemInfo._valueType || 'any'}>` : isMethod ? 'Method<Instance>' : `Instance<${itemInfo?._className || 'Unknown'}>`,
                                range
                            }
                        }).filter(Boolean),
                        incomplete: false
                    }
                }
            })

            semanticProvider = monaco.languages.registerDocumentSemanticTokensProvider('lua', {
                getLegend: () => ({ tokenTypes: ['namespace','class','property','method','variable','function','keyword'], tokenModifiers: [] }),
                provideDocumentSemanticTokens: (model) => {
                    const lines = model.getLinesContent()
                    const data = []
                    let prevLine = 0, prevChar = 0
                    const apiClasses = getApiClasses() || {}
                    const robloxGlobals = new Set(['game','workspace','script','plugin','shared','_G'])
                    const robloxServices = new Set(['Workspace','Players','Lighting','ReplicatedStorage','ReplicatedFirst','CoreGui','HttpService','RunService'])

                    for (let i = 0; i < lines.length; i++) {
                        const line = lines[i]
                        const commentIdx = line.indexOf('--')
                        const codePart = commentIdx !== -1 ? line.substring(0, commentIdx) : line
                        const cleanCode = codePart.replace(/(["'])(?:(?=(\?))\2.)*?\1/g, m => ' '.repeat(m.length))
                        const regex = /[a-zA-Z_]\w*/g
                        let match
                        while ((match = regex.exec(cleanCode)) !== null) {
                            const word = match[0]
                            const before = cleanCode.substring(0, match.index).trimEnd()
                            const lastChar = before.slice(-1)
                            let tokenType = -1
                            if (lastChar === ':') tokenType = 3
                            else if (lastChar === '.') tokenType = 2
                            else if (robloxGlobals.has(word)) tokenType = 6
                            else if (robloxServices.has(word) || apiClasses[word]) tokenType = 1
                            if (tokenType !== -1) {
                                const deltaLine = i - prevLine
                                const deltaChar = deltaLine === 0 ? match.index - prevChar : match.index
                                data.push(deltaLine, deltaChar, word.length, tokenType, 0)
                                prevLine = i; prevChar = match.index
                            }
                        }
                    }
                    return { data: new Uint32Array(data) }
                },
                releaseDocumentSemanticTokens: () => {}
            })
        } catch (e) {}
    })

    initLSP()

    return () => {
        if (formattingProvider) formattingProvider.dispose()
        if (completionProvider) completionProvider.dispose()
        if (semanticProvider) semanticProvider.dispose()
    }
}
