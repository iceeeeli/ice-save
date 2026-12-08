import type { StorageLocation } from "../types";
import type { Opening, RoomPlan } from "./roomPlan";

/**
 * 全家户型：各房间在整套房子里的位置（cm，原点在户型左上角，x 向右，y 向下）。
 * 房间之间留 WALL 厚的缝给墙；每个房间自己的布局（门窗、家具）存在房间位置的 plan 里。
 */

/** 房间之间的墙厚 */
export const WALL = 12;

export interface HomeRoom {
  id: string;
  name: string;
  /** 对应的房间位置 */
  locationId?: string;
  x: number;
  y: number;
  w: number;
  d: number;
  /** 嵌在另一间房里（如主卧里的主卫），允许和它重叠 */
  inside?: string;
}

export interface HomePlan {
  name: string;
  w: number;
  d: number;
  /** 层高 */
  h: number;
  rooms: HomeRoom[];
}

export interface TemplateRoom extends Omit<HomeRoom, "locationId"> {
  /** 已有房间叫这些名字的，归到这一间 */
  matches: string[];
  openings: Omit<Opening, "id">[];
}

export interface HomeTemplate extends Omit<HomePlan, "rooms"> {
  rooms: TemplateRoom[];
}

/**
 * 我家 · 101 m² 三房两厅两卫（南入户）。
 * 布局按用户手绘草图（2026-12-08）：客厅一整间；公卫干湿分离，洗手台在过道左侧、正对储物间门；
 * 主卫嵌在主卧右上角；次卧门在上墙、主卧门在左墙，两门在走道尽头成直角；储物间右墙、主卧下墙是飘窗。
 * 尺寸按草图比例配合 800 cm 面宽换算，实际请以量房为准。
 * 坐标原点在厨房内墙左上角；上 = 入户一侧（南），下 = 阳台一侧。
 */
export const MY_HOME: HomeTemplate = {
  name: "我家 · 101 m² 三房两厅",
  w: 800,
  d: 909,
  h: 270,
  rooms: [
    {
      id: "kitchen",
      name: "厨房",
      matches: ["厨房"],
      x: 0,
      y: 0,
      w: 160,
      d: 276,
      openings: [
        { kind: "door", wall: "right", offset: 190, width: 80 },
        { kind: "window", wall: "top", offset: 20, width: 100 },
      ],
    },
    {
      id: "garden",
      name: "入户花园",
      matches: ["入户花园", "花园"],
      x: 172,
      y: 0,
      w: 143,
      d: 145,
      openings: [
        { kind: "door", wall: "top", offset: 25, width: 95 },
        { kind: "door", wall: "bottom", offset: 30, width: 85 },
        { kind: "window", wall: "right", offset: 20, width: 100 },
      ],
    },
    // 入户花园下来、厨房门口这一块
    {
      id: "entry",
      name: "玄关",
      matches: ["玄关", "门厅"],
      x: 172,
      y: 157,
      w: 126,
      d: 119,
      openings: [
        { kind: "open", wall: "top", offset: 30, width: 85 },
        { kind: "open", wall: "left", offset: 33, width: 80 },
        { kind: "open", wall: "bottom", offset: 0, width: 126 },
      ],
    },
    // 公卫干湿分离：马桶间，门开在下墙右段、出来就是过道
    {
      id: "bath",
      name: "卫生间",
      matches: ["卫生间", "公卫", "客卫", "厕所"],
      x: 310,
      y: 157,
      w: 140,
      d: 137,
      openings: [
        { kind: "door", wall: "bottom", offset: 62, width: 78 },
        { kind: "window", wall: "top", offset: 30, width: 80 },
      ],
    },
    // 洗手台在过道左侧，正对储物间的门
    {
      id: "basin",
      name: "洗手台",
      matches: ["洗手台", "洗手区"],
      x: 310,
      y: 306,
      w: 50,
      d: 110,
      openings: [{ kind: "open", wall: "right", offset: 0, width: 110 }],
    },
    {
      id: "hall",
      name: "过道",
      matches: ["过道", "走廊"],
      x: 372,
      y: 306,
      w: 78,
      d: 110,
      openings: [
        { kind: "open", wall: "top", offset: 0, width: 78 },
        { kind: "open", wall: "left", offset: 0, width: 110 },
        { kind: "open", wall: "right", offset: 21, width: 80 },
        { kind: "open", wall: "bottom", offset: 0, width: 78 },
      ],
    },
    // 图上标「卧室」，实际当储物间用；门在左墙正对洗手台，右墙飘窗
    {
      id: "storage",
      name: "储物间",
      matches: ["书房", "储物间", "储物室", "杂物间"],
      x: 462,
      y: 157,
      w: 338,
      d: 259,
      openings: [
        { kind: "door", wall: "left", offset: 170, width: 80 },
        { kind: "window", wall: "right", offset: 30, width: 200 },
      ],
    },
    // 客厅一整间（含餐区），左半边从厨房底下一直到阳台
    {
      id: "living",
      name: "客厅",
      matches: ["客厅", "起居室", "餐厅"],
      x: 0,
      y: 288,
      w: 298,
      d: 499,
      openings: [
        { kind: "open", wall: "top", offset: 172, width: 126 },
        { kind: "open", wall: "right", offset: 140, width: 76 },
        { kind: "open", wall: "bottom", offset: 30, width: 240 },
      ],
    },
    // 走道：过道往下拐、横在次卧上方的一段；尽头右手是主卧门，脚下是次卧门，两门成直角
    {
      id: "hall2",
      name: "走道",
      matches: ["走道"],
      x: 310,
      y: 428,
      w: 215,
      d: 76,
      openings: [
        { kind: "open", wall: "top", offset: 62, width: 78 },
        { kind: "open", wall: "left", offset: 0, width: 76 },
        { kind: "open", wall: "right", offset: 0, width: 76 },
        { kind: "open", wall: "bottom", offset: 125, width: 80 },
      ],
    },
    {
      id: "bed-mid",
      name: "次卧",
      matches: ["次卧", "儿童房", "客房"],
      x: 310,
      y: 516,
      w: 215,
      d: 271,
      openings: [
        { kind: "door", wall: "top", offset: 125, width: 80 },
        { kind: "window", wall: "bottom", offset: 25, width: 165 },
      ],
    },
    // 主卧：门在左墙顶端（走道尽头），右上角嵌着主卫（那两段外墙让给主卫画），下墙飘窗
    {
      id: "bed-master",
      name: "主卧",
      matches: ["主卧", "卧室"],
      x: 537,
      y: 428,
      w: 263,
      d: 481,
      openings: [
        { kind: "door", wall: "left", offset: 0, width: 76 },
        { kind: "open", wall: "top", offset: 93, width: 170 },
        { kind: "open", wall: "right", offset: 0, width: 158 },
        { kind: "window", wall: "bottom", offset: 30, width: 200 },
      ],
    },
    {
      id: "bath-master",
      name: "主卫",
      matches: ["主卫"],
      inside: "bed-master",
      x: 630,
      y: 428,
      w: 170,
      d: 158,
      openings: [
        { kind: "door", wall: "bottom", offset: 20, width: 70 },
        { kind: "window", wall: "right", offset: 44, width: 70 },
      ],
    },
    {
      id: "balcony",
      name: "阳台",
      matches: ["阳台"],
      x: 0,
      y: 799,
      w: 525,
      d: 110,
      openings: [
        { kind: "open", wall: "top", offset: 30, width: 240 },
        { kind: "window", wall: "bottom", offset: 0, width: 525 },
        { kind: "window", wall: "left", offset: 0, width: 110 },
      ],
    },
  ],
};

/** 模板房间 → 房间布局（门窗带上 id） */
export function roomPlanFromTemplate(
  room: TemplateRoom,
  h: number,
  makeId: () => string,
): RoomPlan {
  return {
    w: room.w,
    d: room.d,
    h,
    openings: room.openings.map((o) => ({ ...o, id: makeId() })),
    items: [],
  };
}

/**
 * 把已有房间归到模板里：先按同名、再按别名匹配，一间只能归一次；
 * 返回每个模板房间对应的位置 id（没有的为 undefined，需要新建）。
 */
export function matchRooms(
  template: HomeTemplate,
  rooms: Pick<StorageLocation, "id" | "name">[],
) {
  const used = new Set<string>();
  const result = new Map<string, string | undefined>();
  const free = (r: { id: string }) => !used.has(r.id);
  for (const tr of template.rooms) {
    const name = tr.name.trim();
    const hit =
      rooms.find((r) => free(r) && r.name.trim() === name) ??
      rooms.find((r) => free(r) && tr.matches.includes(r.name.trim()));
    if (hit) used.add(hit.id);
    result.set(tr.id, hit?.id);
  }
  return result;
}

/** 全家图里一间房的实际矩形：位置来自户型，尺寸优先用房间自己的布局（在房间页改过尺寸也能跟上） */
export function roomRect(room: HomeRoom, plan?: RoomPlan) {
  return { x: room.x, y: room.y, w: plan?.w ?? room.w, d: plan?.d ?? room.d };
}

type Rect = { x: number; y: number; w: number; d: number };

export const roomsOverlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.d && a.y + a.d > b.y;

/** b 完全在 a 里面 */
export const roomContains = (a: Rect, b: Rect) =>
  b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.d <= a.y + a.d;
