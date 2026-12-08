import type { StorageLocation } from '../types'
import type { Opening, RoomPlan } from './roomPlan'

/**
 * 全家户型：各房间在整套房子里的位置（cm，原点在户型左上角，x 向右，y 向下）。
 * 房间之间留 WALL 厚的缝给墙；每个房间自己的布局（门窗、家具）存在房间位置的 plan 里。
 */

/** 房间之间的墙厚 */
export const WALL = 12

export interface HomeRoom {
  id: string
  name: string
  /** 对应的房间位置 */
  locationId?: string
  x: number
  y: number
  w: number
  d: number
}

export interface HomePlan {
  name: string
  w: number
  d: number
  /** 层高 */
  h: number
  rooms: HomeRoom[]
}

export interface TemplateRoom extends Omit<HomeRoom, 'locationId'> {
  /** 已有房间叫这些名字的，归到这一间 */
  matches: string[]
  openings: Omit<Opening, 'id'>[]
}

export interface HomeTemplate extends Omit<HomePlan, 'rooms'> {
  rooms: TemplateRoom[]
}

/**
 * 葛城水岸花园 · 标准层 101 m² 三房两厅两卫（南入户）。
 * 尺寸按户型图比例估算（整体进深按「约 9.5 米」定标），实际请以量房为准。
 */
export const MY_HOME: HomeTemplate = {
  name: '我家 · 101 m² 三房两厅',
  w: 845,
  d: 950,
  h: 270,
  rooms: [
    {
      id: 'kitchen',
      name: '厨房',
      matches: ['厨房'],
      x: 0,
      y: 0,
      w: 155,
      d: 270,
      openings: [
        { kind: 'door', wall: 'right', offset: 190, width: 75 },
        { kind: 'window', wall: 'top', offset: 20, width: 100 },
      ],
    },
    {
      id: 'garden',
      name: '入户花园',
      matches: ['入户花园', '花园'],
      x: 167,
      y: 0,
      w: 140,
      d: 160,
      openings: [
        { kind: 'door', wall: 'top', offset: 25, width: 90 },
        { kind: 'open', wall: 'bottom', offset: 30, width: 80 },
        { kind: 'window', wall: 'right', offset: 20, width: 100 },
      ],
    },
    {
      id: 'entry',
      name: '玄关',
      matches: ['玄关', '门厅'],
      x: 167,
      y: 172,
      w: 140,
      d: 110,
      openings: [
        { kind: 'open', wall: 'top', offset: 30, width: 80 },
        { kind: 'open', wall: 'bottom', offset: 0, width: 140 },
      ],
    },
    {
      id: 'bath',
      name: '卫生间',
      matches: ['卫生间', '公卫', '客卫'],
      x: 319,
      y: 160,
      w: 150,
      d: 250,
      openings: [
        { kind: 'door', wall: 'bottom', offset: 10, width: 70 },
        { kind: 'window', wall: 'top', offset: 40, width: 60 },
      ],
    },
    {
      id: 'bed-north',
      name: '次卧',
      matches: ['书房', '次卧', '客房', '儿童房'],
      x: 481,
      y: 160,
      w: 300,
      d: 250,
      openings: [
        { kind: 'door', wall: 'bottom', offset: 10, width: 80 },
        { kind: 'window', wall: 'top', offset: 80, width: 200 },
        { kind: 'window', wall: 'right', offset: 40, width: 170 },
      ],
    },
    {
      id: 'dining',
      name: '餐厅',
      matches: ['餐厅'],
      x: 0,
      y: 282,
      w: 307,
      d: 250,
      openings: [
        { kind: 'open', wall: 'top', offset: 167, width: 140 },
        { kind: 'open', wall: 'bottom', offset: 0, width: 307 },
        { kind: 'open', wall: 'right', offset: 140, width: 110 },
      ],
    },
    {
      id: 'hall',
      name: '过道',
      matches: ['过道', '走廊'],
      x: 319,
      y: 422,
      w: 320,
      d: 110,
      openings: [
        { kind: 'open', wall: 'left', offset: 0, width: 110 },
        { kind: 'open', wall: 'top', offset: 10, width: 70 },
        { kind: 'open', wall: 'bottom', offset: 10, width: 80 },
        { kind: 'open', wall: 'bottom', offset: 240, width: 80 },
      ],
    },
    {
      id: 'bath-master',
      name: '主卫',
      matches: ['主卫'],
      x: 651,
      y: 434,
      w: 194,
      d: 165,
      openings: [
        { kind: 'door', wall: 'bottom', offset: 20, width: 70 },
        { kind: 'window', wall: 'right', offset: 40, width: 60 },
      ],
    },
    {
      id: 'living',
      name: '客厅',
      matches: ['客厅', '起居室'],
      x: 0,
      y: 544,
      w: 307,
      d: 285,
      openings: [
        { kind: 'open', wall: 'top', offset: 0, width: 307 },
        { kind: 'open', wall: 'bottom', offset: 20, width: 260 },
      ],
    },
    {
      id: 'bed-mid',
      name: '次卧',
      matches: ['次卧', '儿童房', '客房', '书房'],
      x: 319,
      y: 544,
      w: 250,
      d: 285,
      openings: [
        { kind: 'door', wall: 'top', offset: 10, width: 80 },
        { kind: 'window', wall: 'bottom', offset: 40, width: 170 },
      ],
    },
    {
      id: 'bed-master',
      name: '主卧',
      matches: ['主卧', '卧室'],
      x: 581,
      y: 611,
      w: 264,
      d: 320,
      openings: [
        { kind: 'door', wall: 'top', offset: 10, width: 80 },
        { kind: 'door', wall: 'top', offset: 90, width: 70 },
        { kind: 'window', wall: 'bottom', offset: 40, width: 200 },
        { kind: 'window', wall: 'right', offset: 60, width: 120 },
      ],
    },
    {
      id: 'balcony',
      name: '阳台',
      matches: ['阳台'],
      x: 0,
      y: 841,
      w: 569,
      d: 109,
      openings: [
        { kind: 'open', wall: 'top', offset: 20, width: 260 },
        { kind: 'window', wall: 'bottom', offset: 10, width: 549 },
        { kind: 'window', wall: 'left', offset: 10, width: 90 },
      ],
    },
  ],
}

/** 模板房间 → 房间布局（门窗带上 id） */
export function roomPlanFromTemplate(room: TemplateRoom, h: number, makeId: () => string): RoomPlan {
  return { w: room.w, d: room.d, h, openings: room.openings.map((o) => ({ ...o, id: makeId() })), items: [] }
}

/**
 * 把已有房间归到模板里：按名字匹配，一间只能归一次；
 * 返回每个模板房间对应的位置 id（没有的为 undefined，需要新建）。
 */
export function matchRooms(template: HomeTemplate, rooms: Pick<StorageLocation, 'id' | 'name'>[]) {
  const used = new Set<string>()
  const result = new Map<string, string | undefined>()
  for (const tr of template.rooms) {
    const name = tr.name.trim()
    const hit = rooms.find((r) => !used.has(r.id) && (r.name.trim() === name || tr.matches.includes(r.name.trim())))
    if (hit) used.add(hit.id)
    result.set(tr.id, hit?.id)
  }
  return result
}

/** 全家图里一间房的实际矩形：位置来自户型，尺寸优先用房间自己的布局（在房间页改过尺寸也能跟上） */
export function roomRect(room: HomeRoom, plan?: RoomPlan) {
  return { x: room.x, y: room.y, w: plan?.w ?? room.w, d: plan?.d ?? room.d }
}

export const roomsOverlap = (a: { x: number; y: number; w: number; d: number }, b: { x: number; y: number; w: number; d: number }) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.d && a.y + a.d > b.y
