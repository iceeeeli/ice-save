import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { TabBar } from './components/TabBar'
import Capture from './pages/Capture'
import Guide from './pages/Guide'
import Home from './pages/Home'
import ItemDetail from './pages/ItemDetail'
import Locations from './pages/Locations'
import Settings from './pages/Settings'

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <div className="app">
        <main className="main">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/capture" element={<Capture />} />
            <Route path="/items/:id" element={<ItemDetail />} />
            <Route path="/locations" element={<Locations />} />
            <Route path="/locations/:id" element={<Locations />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <TabBar />
      </div>
    </BrowserRouter>
  )
}
