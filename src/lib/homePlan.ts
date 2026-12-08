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
 * 葛城水岸花园 · 标准层 101 m² 三房两厅两卫（南入户）。
 * 尺寸由户型图的墙线像素位置换算（整体进深按「约 9.5 米」定标，1 px ≈ 1.44 cm），实际请以量房为准。
 * 坐标原点在厨房内墙左上角；上 = 入户一侧（南），下 = 阳台一侧。
 */
export const MY_HOME: HomeTemplate = {
  name: "我家 · 101 m² 三房两厅",
  w: 800,
  d: 935,
  h: 270,
  rooms: [
    {
      id: "kitchen",
      name: "厨房",
      matches: ["厨房"],
      x: 0,
      y: 0,
      w: 150,
      d: 253,
      openings: [
        { kind: "door", wall: "right", offset: 165, width: 80 },
        { kind: "window", wall: "top", offset: 10, width: 90 },
      ],
    },
    {
      id: "garden",
      name: "入户花园",
      matches: ["入户花园", "花园"],
      x: 162,
      y: 0,
      w: 117,
      d: 135,
      openings: [
        { kind: "door", wall: "top", offset: 10, width: 90 },
        { kind: "door", wall: "bottom", offset: 20, width: 80 },
        { kind: "window", wall: "right", offset: 10, width: 110 },
      ],
    },
    {
      id: "entry",
      name: "玄关",
      matches: ["玄关", "门厅"],
      x: 162,
      y: 147,
      w: 117,
      d: 108,
      openings: [
        { kind: "open", wall: "top", offset: 20, width: 80 },
        { kind: "open", wall: "bottom", offset: 0, width: 117 },
      ],
    },
    // 卫生间干湿分离：马桶间 + 外面的洗手台
    {
      id: "bath",
      name: "卫生间",
      matches: ["卫生间", "公卫", "客卫"],
      x: 298,
      y: 161,
      w: 150,
      d: 140,
      openings: [
        { kind: "door", wall: "bottom", offset: 40, width: 70 },
        { kind: "window", wall: "top", offset: 40, width: 80 },
      ],
    },
    {
      id: "basin",
      name: "洗手台",
      matches: ["洗手台", "洗手区"],
      x: 298,
      y: 313,
      w: 150,
      d: 88,
      openings: [
        { kind: "open", wall: "top", offset: 40, width: 70 },
        { kind: "open", wall: "bottom", offset: 0, width: 150 },
      ],
    },
    // 图上标「卧室」，实际当储物间用；门正对洗手台，右墙飘窗
    {
      id: "storage",
      name: "储物间",
      matches: ["书房", "储物间", "次卧", "客房", "儿童房"],
      x: 460,
      y: 161,
      w: 340,
      d: 232,
      openings: [
        { kind: "door", wall: "bottom", offset: 10, width: 80 },
        { kind: "window", wall: "right", offset: 20, width: 190 },
      ],
    },
    {
      id: "dining",
      name: "餐厅",
      matches: ["餐厅"],
      x: 0,
      y: 267,
      w: 279,
      d: 238,
      openings: [
        { kind: "open", wall: "top", offset: 162, width: 117 },
        { kind: "open", wall: "right", offset: 146, width: 91 },
        { kind: "open", wall: "bottom", offset: 0, width: 279 },
      ],
    },
    // 过道：横着一段，到尽头拐下去一小段「走道」，次卧门和主卧门在拐角成直角
    {
      id: "hall",
      name: "过道",
      matches: ["过道", "走廊"],
      x: 298,
      y: 413,
      w: 330,
      d: 91,
      openings: [
        { kind: "open", wall: "left", offset: 0, width: 91 },
        { kind: "open", wall: "top", offset: 0, width: 150 },
        { kind: "open", wall: "top", offset: 172, width: 80 },
        { kind: "open", wall: "bottom", offset: 249, width: 81 },
        { kind: "open", wall: "right", offset: 10, width: 70 },
      ],
    },
    {
      id: "hall2",
      name: "走道",
      matches: ["走道"],
      x: 547,
      y: 516,
      w: 81,
      d: 67,
      openings: [
        { kind: "open", wall: "top", offset: 0, width: 81 },
        { kind: "open", wall: "left", offset: 0, width: 67 },
        { kind: "open", wall: "bottom", offset: 0, width: 81 },
      ],
    },
    {
      id: "bath-master",
      name: "主卫",
      matches: ["主卫"],
      x: 640,
      y: 413,
      w: 160,
      d: 157,
      openings: [
        { kind: "door", wall: "left", offset: 10, width: 70 },
        { kind: "window", wall: "right", offset: 40, width: 70 },
      ],
    },
    {
      id: "living",
      name: "客厅",
      matches: ["客厅", "起居室"],
      x: 0,
      y: 517,
      w: 279,
      d: 269,
      openings: [
        { kind: "open", wall: "top", offset: 0, width: 279 },
        { kind: "open", wall: "bottom", offset: 20, width: 240 },
      ],
    },
    {
      id: "bed-mid",
      name: "次卧",
      matches: ["次卧", "儿童房", "客房"],
      x: 298,
      y: 509,
      w: 230,
      d: 277,
      openings: [
        { kind: "door", wall: "right", offset: 10, width: 80 },
        { kind: "window", wall: "bottom", offset: 30, width: 170 },
      ],
    },
    // 主卧：门在走道尽头（上墙左端），下墙飘窗
    {
      id: "bed-master",
      name: "主卧",
      matches: ["主卧", "卧室"],
      x: 540,
      y: 595,
      w: 260,
      d: 300,
      openings: [
        { kind: "door", wall: "top", offset: 10, width: 80 },
        { kind: "window", wall: "bottom", offset: 30, width: 200 },
      ],
    },
    {
      id: "balcony",
      name: "阳台",
      matches: ["阳台"],
      x: 0,
      y: 798,
      w: 528,
      d: 95,
      openings: [
        { kind: "open", wall: "top", offset: 20, width: 240 },
        { kind: "window", wall: "bottom", offset: 0, width: 528 },
        { kind: "window", wall: "left", offset: 0, width: 95 },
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
 * 把已有房间归到模板里：按名字匹配，一间只能归一次；
 * 返回每个模板房间对应的位置 id（没有的为 undefined，需要新建）。
 */
export function matchRooms(
  template: HomeTemplate,
  rooms: Pick<StorageLocation, "id" | "name">[],
) {
  const used = new Set<string>();
  const result = new Map<string, string | undefined>();
  for (const tr of template.rooms) {
    const name = tr.name.trim();
    const hit = rooms.find(
      (r) =>
        !used.has(r.id) &&
        (r.name.trim() === name || tr.matches.includes(r.name.trim())),
    );
    if (hit) used.add(hit.id);
    result.set(tr.id, hit?.id);
  }
  return result;
}

/** 全家图里一间房的实际矩形：位置来自户型，尺寸优先用房间自己的布局（在房间页改过尺寸也能跟上） */
export function roomRect(room: HomeRoom, plan?: RoomPlan) {
  return { x: room.x, y: room.y, w: plan?.w ?? room.w, d: plan?.d ?? room.d };
}

export const roomsOverlap = (
  a: { x: number; y: number; w: number; d: number },
  b: { x: number; y: number; w: number; d: number },
) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.d && a.y + a.d > b.y;
