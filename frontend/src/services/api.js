
import axios from 'axios'

const api = axios.create({
  baseURL: 'https://cinestream-api-pijj.onrender.com',
  timeout: 10000
})

// Automatically attach JWT token to API requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token')

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    return config
  },
  (error) => Promise.reject(error)
)

// Signup
export const signup = async (userData) => {
  const response = await api.post('/api/auth/signup', userData)

  if (response.data.access_token) {
    localStorage.setItem('access_token', response.data.access_token)
  }

  return response.data
}

// Login
export const login = async (credentials) => {
  const response = await api.post('/api/auth/login', credentials)

  if (response.data.access_token) {
    localStorage.setItem('access_token', response.data.access_token)
  }

  return response.data
}

// Logout
export const logout = () => {
  localStorage.removeItem('access_token')
}

// Get logged-in user profile
export const getProfile = async () => {
  const response = await api.get('/api/auth/me')
  return response.data
}

// Check backend connection
export const checkBackend = async () => {
  const response = await api.get('/api/health')
  return response.data
}

// Get all movies
export const getMovies = async (search = '', genre = '') => {
  const response = await api.get('/api/movies', {
    params: { search, genre }
  })
  return response.data
}

// Get single movie
export const getMovie = async (id) => {
  const response = await api.get(`/api/movies/${id}`)
  return response.data
}

// Add movie
export const addMovie = async (movieData) => {
  const response = await api.post('/api/movies', movieData)
  return response.data
}

// Add movie to watchlist
export const addToWatchlist = async (movieId) => {
  const response = await api.post(`/api/watchlist/${movieId}`)
  return response.data
}

// Get watchlist movies
export const getWatchlist = async () => {
  const response = await api.get('/api/watchlist')
  return response.data
}

// Remove movie from watchlist
export const removeFromWatchlist = async (movieId) => {
  const response = await api.delete(`/api/watchlist/${movieId}`)
  return response.data
}

// ===============================
// MOVIE RATINGS & REVIEWS
// ===============================

// Get reviews for a movie
export const getMovieReviews = async (movieId) => {
  const response = await api.get(`/api/movies/${movieId}/reviews`)
  return response.data
}

// Submit or update a movie review
export const submitMovieReview = async (movieId, reviewData) => {
  const response = await api.post(
    `/api/movies/${movieId}/reviews`,
    reviewData
  )
  return response.data
}

// Delete your own movie review
export const deleteMovieReview = async (movieId) => {
  const response = await api.delete(`/api/movies/${movieId}/reviews`)
  return response.data
}

export default api
