import { createMockApi } from './mock/mockApi'
import type { Api } from './types'

/**
 * 当前为 mock 模式。
 * 接入 Mac mini 后端后，在这里换成 createHttpApi(baseUrl)，页面代码不用动。
 */
export const api: Api = createMockApi()

export const IS_MOCK = true

export type * from './types'
