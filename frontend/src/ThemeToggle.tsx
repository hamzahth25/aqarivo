import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useLocale } from './api'

const root = document.documentElement
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

// Apply the saved choice before the page is drawn.
// Without one, index.css follows the device setting by itself.
const savedTheme = localStorage.getItem('theme')
if (savedTheme === 'dark' || savedTheme === 'light') root.dataset.theme = savedTheme

const isDarkNow = () =>
  root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches

export function ThemeToggle() {
  const { t } = useLocale()
  const [isDark, setIsDark] = useState(isDarkNow)

  // Keep the icon correct when the device setting changes
  useEffect(() => {
    const update = () => setIsDark(isDarkNow())
    systemDark.addEventListener('change', update)
    return () => systemDark.removeEventListener('change', update)
  }, [])

  function toggle() {
    const theme = isDark ? 'light' : 'dark'
    root.dataset.theme = theme
    localStorage.setItem('theme', theme)
    setIsDark(!isDark)
  }

  const label = isDark
    ? t('Switch to light theme', 'التبديل إلى المظهر الفاتح')
    : t('Switch to dark theme', 'التبديل إلى المظهر الداكن')

  return (
    <button className="plain" onClick={toggle} aria-label={label} title={label}>
      {isDark ? <Sun /> : <Moon />}
    </button>
  )
}
