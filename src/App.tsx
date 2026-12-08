import { createBrowserRouter, Navigate, Outlet, RouterProvider, ScrollRestoration } from 'react-router-dom'
import { TabBar } from './components/TabBar'
import Capture from './pages/Capture'
import Guide from './pages/Guide'
import Home from './pages/Home'
import House from './pages/House'
import ItemDetail from './pages/ItemDetail'
import Locations from './pages/Locations'
import Settings from './pages/Settings'
import RoomPlanner from './pages/RoomPlanner'
import ShelfDesigner from './pages/ShelfDesigner'

function Layout() {
  return (
    <div className="app">
      <main className="main">
        <Outlet />
      </main>
      <TabBar />
      <ScrollRestoration />
    </div>
  )
}

// data router 才支持 viewTransition（页面切换时的共享元素动画）
const router = createBrowserRouter(
  [
    {
      element: <Layout />,
      children: [
        { path: '/', element: <Home /> },
        { path: '/capture', element: <Capture /> },
        { path: '/items/:id', element: <ItemDetail /> },
        { path: '/locations', element: <Locations /> },
        { path: '/locations/:id', element: <Locations /> },
        { path: '/settings', element: <Settings /> },
        { path: '/guide', element: <Guide /> },
        { path: '/shelf/:id', element: <ShelfDesigner /> },
        { path: '/room/:id', element: <RoomPlanner /> },
        { path: '/house', element: <House /> },
        { path: '*', element: <Navigate to="/" replace /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
)

export default function App() {
  return <RouterProvider router={router} />
}
