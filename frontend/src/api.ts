import { useEffect, useState } from 'react'
import axios, { type AxiosRequestConfig } from 'axios'
import i18n from 'i18next'
import { initReactI18next, useTranslation } from 'react-i18next'
import { api } from './services/api'
import { ARABIC } from './utils/arabic'

void i18n.use(initReactI18next).init({
  lng: localStorage.getItem('i18nextLng') === 'ar' ? 'ar' : 'en',
  fallbackLng: 'en',
  resources: { en: {}, ar: { translation: ARABIC } },
  // The keys are English sentences, and React already makes text safe to show
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
})

// Translates a text that has an entry in utils/arabic.ts
export function useText() {
  return useTranslation().t
}

export function useLocale() {
  const { i18n } = useTranslation()
  const ar = i18n.language === 'ar'
  const t = (english: string, arabic: string) => (ar ? arabic : english)
  const name = (item: Option) => t(item.name_en, item.name_ar)
  const money = (item: Price) =>
    new Intl.NumberFormat(ar ? 'ar-LB' : 'en-US', {
      style: 'currency',
      currency: item.currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    }).format(Number(item.price)) +
    (item.rent_period === 'monthly'
      ? t(' / month', ' / شهر')
      : item.rent_period === 'yearly'
        ? t(' / year', ' / سنة')
        : '')
  return { ar, t, name, money, i18n }
}

// Keeps <html dir> and <html lang> in step with the chosen language
export function useDocumentLocale() {
  const { ar } = useLocale()
  useEffect(() => {
    document.documentElement.dir = ar ? 'rtl' : 'ltr'
    document.documentElement.lang = ar ? 'ar' : 'en'
    localStorage.setItem('i18nextLng', ar ? 'ar' : 'en')
  }, [ar])
}

export interface Option {
  id: number
  name_en: string
  name_ar: string
  country_id?: number
  currency?: string
}
export interface Price {
  price: string
  currency: string
  listing_type: 'sale' | 'rent'
  rent_period: string | null
}
export interface Photo {
  id: number
  image_url: string
  image_type: 'standard' | 'panorama'
  is_cover: boolean
}
export interface Listing extends Price {
  id: number
  title: string
  status: string
  availability: string
  created_at: string
}
export interface Card extends Price {
  id: number
  title: string
  area_sqm: string
  bedrooms: number | null
  bathrooms: number | null
  city_name_en: string
  city_name_ar: string
  property_type_en: string
  property_type_ar: string
  is_verified: boolean
  cover_image_url?: string
}
export interface Property extends Listing, Card {
  city_id: number
  country_id: number
  property_type_id: number
  address: string
  description: string
  latitude: string | null
  longitude: string | null
  review_note?: string
  amenities: Option[]
  images: Photo[]
}
export interface Page {
  total: number
  page: number
  total_pages: number
  limit: number
}
export interface SmartSearchInfo {
  mode: string
  ai_used: boolean
  fallback_reason?: string
  filters?: Record<string, string>
}
// The reply format agreed by the team
interface Reply<T> {
  data: T
  meta?: Page & { search?: SmartSearchInfo }
}
export class ApiError extends Error {
  status = 0
  code?: string
}

// Every API call uses the shared Axios client, so errors always become an ApiError.
// The client sends the session cookies and adds the CSRF header to changes.
export async function request<T>(path: string, config?: AxiosRequestConfig): Promise<Reply<T>> {
  try {
    const response = await api.request<Reply<T>>({ url: path, ...config })
    return response.data
  } catch (err) {
    if (axios.isCancel(err)) throw err
    const response = axios.isAxiosError(err) ? err.response : undefined
    const error = new ApiError(response?.data?.message || 'Service unavailable')
    error.status = response?.status ?? 0
    error.code = response?.data?.code
    throw error
  }
}

// Changes (POST, PUT, PATCH, DELETE). Axios sends FormData as a file upload and objects as JSON.
export function mutate(path: string, method: string, body?: object) {
  return request<{ id: number }>(path, { method, data: body })
}

// Count one view for each listing in this browser tab.
export function recordView(id: number) {
  const key = 'viewed:' + id
  if (sessionStorage.getItem(key)) return
  sessionStorage.setItem(key, 'yes')
  // A failed count must not disturb the visitor
  mutate('properties/' + id + '/views', 'POST').catch(() => {})
}

export function useApi<T>(path: string, revision = 0) {
  const key = path + ':' + revision
  const [state, set] = useState<{ key: string; reply?: Reply<T>; error?: ApiError }>()
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    request<T>(path, { signal: controller.signal })
      .then((reply) => set({ key, reply }))
      .catch((error) => {
        if (!controller.signal.aborted) set({ key, error })
      })
    return () => controller.abort()
  }, [path, key])
  const current = state?.key === key ? state : undefined
  return { ...current?.reply, error: current?.error, loading: !!path && !current }
}

export function useOptions() {
  const countries = useApi<Option[]>('countries')
  const cities = useApi<Option[]>('cities')
  const types = useApi<Option[]>('property-types')
  const amenities = useApi<Option[]>('amenities')
  return {
    countries: countries.data || [],
    cities: cities.data || [],
    types: types.data || [],
    amenities: amenities.data || [],
    currencies: [...new Set(['USD', 'EUR', ...(countries.data || []).map((c) => c.currency!)])],
    error: countries.error || cities.error || types.error || amenities.error,
    loading: [countries, cities, types, amenities].some((x) => x.loading),
  }
}
