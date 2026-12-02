/**
 * 同一台电脑上开两个校字页时，每个页面 JS 上下文各持一个身份。
 * 身份只用于在并排读数上标注来源页签，不写入共享状态的顶层字段。
 */
const fallbackId = 'page-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36)

export const pageId: string = globalThis.crypto?.randomUUID?.() ?? fallbackId

export const pageLabel: string = '校页 ' + pageId.slice(0, 4).toUpperCase()
