import { NavLink, useLocation } from 'react-router-dom'
import { Icon } from './Icon'

export function TabBar() {
  const { pathname } = useLocation()
  // 拍照页自己有快门，不显示底栏，画面更干净
  if (pathname.startsWith('/capture')) return null
  return (
    <nav className="dock">
      <NavLink to="/" end aria-label="首页" className="press">
        <Icon name="home" />
      </NavLink>
      <NavLink to="/capture" aria-label="拍照收纳" className="shutter press">
        <Icon name="camera" size={24} />
      </NavLink>
      <NavLink to="/locations" aria-label="位置" className="press">
        <Icon name="box" />
      </NavLink>
    </nav>
  )
}
