import { useState } from 'react'
import { Ink, Reveal } from '../components/motion'
import { TopBar } from '../components/ui'
import { useFirstEntrance } from '../lib/motion'

interface Principle {
  title: string
  line: string
  example: string
}

/** 日式收纳核心理念（精简版） */
const PRINCIPLES: Principle[] = [
  {
    title: '先减，再收',
    line: '东西少了，收纳才有意义。',
    example: '留下常用的、让你心动的；其余道一声谢，放手。买收纳盒之前先做这一步。',
  },
  {
    title: '一物一位',
    line: '每件东西都有固定的家。',
    example: '乱，往往不是因为懒，而是东西没有家。用完放回原处，就不会乱。',
  },
  {
    title: '放在用它的地方',
    line: '收纳跟着动线走。',
    example: '钥匙放玄关，剪刀放拆快递的地方，充电线放沙发边。',
  },
  {
    title: '常用在手边',
    line: '按使用频率决定高低远近。',
    example: '每天用 → 腰到眼睛的黄金区；偶尔用 → 高处或低处；很少用 → 深处。',
  },
  {
    title: '竖着放',
    line: '像书一样立起来，一眼看全。',
    example: '衣服叠成豆腐块后竖放，抽一件不会乱一片；压在最下面的东西，等于不存在。',
  },
  {
    title: '七五一',
    line: '柜里七成，开放架五成，展示台一成。',
    example: '留出的空间让取放顺手，也让视线安静。这个 App 会在超过上限时亮一个朱色小点。',
  },
  {
    title: '统一与留白',
    line: '少一些颜色，多一些空白。',
    example: '收纳盒尽量统一颜色和材质；空出来的地方，本身就是美（間）。',
  },
  {
    title: '物与人',
    line: '少而精，用得好，用得久。',
    example: '东西是陪你生活的伙伴，而不是负担。',
  },
]

const FLOW = ['清空', '分类', '筛选', '定位', '竖放', '放回']
const ORDER = ['衣服', '书', '文件', '杂物', '纪念品']

export default function Guide() {
  const [open, setOpen] = useState<number | null>(0)
  const first = useFirstEntrance('guide')

  return (
    <div className={`page guide ${first ? '' : 'calm'}`}>
      <TopBar back />
      <div className="guide-head">
        <div>
          <span className="eyebrow rise">收纳心法 · Principles</span>
          <h1 className="display">
            <Ink text={'少一点，\n放好一点。'} delay={120} />
          </h1>
        </div>
        {/* 竖排装饰 */}
        <span className="tategaki" aria-hidden="true">
          整理・收纳・留白
        </span>
      </div>

      <ol className="principles">
        {PRINCIPLES.map((p, i) => {
          const isOpen = open === i
          return (
            <li key={p.title} className={`principle rise ${isOpen ? 'open' : ''}`} style={{ ['--i' as string]: i + 1 }}>
              <button onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen}>
                <span className="principle-no">{String(i + 1).padStart(2, '0')}</span>
                <span className="principle-text">
                  <strong>{p.title}</strong>
                  <span>{p.line}</span>
                </span>
                <span className="principle-mark" aria-hidden="true" />
              </button>
              <div className="principle-body">
                <p>{p.example}</p>
              </div>
            </li>
          )
        })}
      </ol>

      <Reveal>
        <h2 className="label">
          <span>整理的顺序</span>
          <small>Flow</small>
        </h2>
        <div className="flow">
          <Steps steps={FLOW} />
        </div>
      </Reveal>

      <Reveal>
        <h2 className="label">
          <span>从哪里开始</span>
          <small>Start</small>
        </h2>
        <p className="meta">从容易做决定的开始，最后再碰有感情的东西。</p>
        <div className="flow light">
          <Steps steps={ORDER} />
        </div>
      </Reveal>
    </div>
  )
}

function Steps({ steps }: { steps: string[] }) {
  return (
    <>
      {steps.map((s, i) => (
        <span key={s} style={{ ['--i' as string]: i }}>
          <b>{i + 1}</b>
          {s}
        </span>
      ))}
    </>
  )
}
