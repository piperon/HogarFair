import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { RealtimeProvider } from './context/RealtimeContext.jsx';
import BottomNav from './components/BottomNav.jsx';
import Login from './pages/Login.jsx';
import Household from './pages/Household.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Tasks from './pages/Tasks.jsx';
import MyTasks from './pages/MyTasks.jsx';
import Shopping from './pages/Shopping.jsx';

function Splash() {
  return (
    <div className="min-h-screen grid place-items-center bg-ink-950">
      <div className="h-10 w-10 rounded-full border-2 border-ink-700 border-t-accent animate-spin" />
    </div>
  );
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) return <Splash />;
  if (!user) return <Login />;
  if (!user.household_id) return <Household />;

  return (
    <RealtimeProvider>
      <div className="min-h-screen bg-ink-950">
        <main className="mx-auto max-w-md px-4 pb-28 pt-6">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/tareas" element={<Tasks />} />
            <Route path="/mis-tareas" element={<MyTasks />} />
            <Route path="/compras" element={<Shopping />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <BottomNav />
      </div>
    </RealtimeProvider>
  );
}
