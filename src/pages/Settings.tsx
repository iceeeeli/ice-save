import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, IS_MOCK } from '../api'
import { ThemePicker } from '../components/ThemePicker'
import { TopBar } from '../components/ui'
import { errorText } from '../lib/util'

export default function Settings() {
  const [msg, setMsg] = useState<string>()

  async function reset() {
    if (!confirm('恢复示例数据？现在的修改会被清掉。')) return
    try {
      await api.reset()
      setMsg('已恢复')
    } catch (e) {
      setMsg(errorText(e))
    }
  }

  return (
    <div className="page">
      <TopBar back />
      <h1 className="display rise">设置</h1>

      <section className="rise" style={{ ['--i' as string]: 1 }}>
        <h2 className="label">
          <span>主题</span>
          <small>Theme</small>
        </h2>
        <ThemePicker />
      </section>

      <section className="rise" style={{ ['--i' as string]: 2 }}>
        <h2 className="label">
          <span>数据</span>
        </h2>
        <p className="meta">{IS_MOCK ? '示例模式：数据存在这个浏览器里，AI 是模拟的。' : '数据存在家里的 Mac mini 上。'}</p>
        {IS_MOCK && (
          <button className="pill press" onClick={reset}>
            恢复示例数据
          </button>
        )}
        {msg && <p className="meta">{msg}</p>}
      </section>

      <section className="rise" style={{ ['--i' as string]: 3 }}>
        <h2 className="label">
          <span>参考</span>
        </h2>
        <Link to="/guide" className="pill press">
          收纳心法 →
        </Link>
      </section>

      <p className="colophon">ice-save · v0.1</p>
    </div>
  )
}
