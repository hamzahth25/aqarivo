import { useDocumentLocale } from './api'
import AppRoutes from './routes/AppRoutes'

export default function App() {
  useDocumentLocale()
  return <AppRoutes />
}
