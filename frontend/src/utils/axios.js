import axios from 'axios'
import { IS_DEMO_MODE } from './utils'
import { handleDemoRequest } from './demoMock'

const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
})

if (IS_DEMO_MODE) {
  axiosInstance.defaults.adapter = config => handleDemoRequest(config)
}

axiosInstance.interceptors.request.use(config => {
  const token = localStorage.getItem('App-Token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

axiosInstance.interceptors.response.use(
  response => {
    return response
  },
  error => {
    if (error.response?.status === 401) {
      localStorage.removeItem('App-Token')
      localStorage.removeItem('App-User')
      
      window.location.href = '/'
    }
      
    return Promise.reject(error)
  },
)
export default axiosInstance
