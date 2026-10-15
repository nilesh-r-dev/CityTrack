import { createFileRoute } from '@tanstack/react-router'
import BlacklistedVehiclesPage from '@/pages/BlacklistedVehicles'

export const Route = createFileRoute('/blacklisted-vehicles')({
  component: BlacklistedVehiclesPage,
})

