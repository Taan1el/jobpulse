import { render, screen } from '@testing-library/react'
import App from '../App'

// The app reads its saved data from IndexedDB first, so tests wait for the
// signal board before they look at anything.
export async function renderApp() {
  const view = render(<App />)
  await screen.findByRole('heading', { name: 'Signals' })
  return view
}
