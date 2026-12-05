import { Navigate } from 'react-router-dom'

export default function ReviewQueuePage() {
  return <Navigate to="/physio-dashboard?tab=pending" replace />
}
