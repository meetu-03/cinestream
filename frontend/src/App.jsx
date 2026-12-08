
import { useEffect, useState } from 'react'
import { Routes, Route, Link, useNavigate } from 'react-router-dom'

import {
  Search,
  Home,
  Film,
  Bookmark,
  Play,
  Info,
  Star,
  LogOut,
  User,
  Mail,
  Calendar,
  UserCircle
} from 'lucide-react'

import { getMovies, getProfile, logout } from './services/api'
import MovieDetails from './MovieDetails'
import Watchlist from './Watchlist'
import Login from './Login'
import Signup from './Signup'
import './style.css'

const DEFAULT_POSTER = '/default-poster.png'

const genres = [
  'All',
  'Action',
  'Drama',
  'Comedy',
  'Thriller',
  'Romance'
]

// ==============================
// REUSABLE MOVIE POSTER
// ==============================

function MoviePoster({ poster, title, onLoad, onError }) {
  const [imageSrc, setImageSrc] = useState(
    poster || DEFAULT_POSTER
  )

  useEffect(() => {
    setImageSrc(poster || DEFAULT_POSTER)
  }, [poster])

  const isDefault = imageSrc === DEFAULT_POSTER

  return (
    <img
      src={imageSrc}
      alt={title}
      loading="lazy"
      onLoad={() => {
        onLoad?.(!isDefault)
      }}
      onError={() => {
        if (!isDefault) {
          setImageSrc(DEFAULT_POSTER)
          onError?.()
        }
      }}
    />
  )
}

// ==============================
// HOME PAGE
// ==============================

function HomePage() {
  const navigate = useNavigate()

  const [movies, setMovies] = useState([])
  const [posterStatus, setPosterStatus] = useState({})
  const [search, setSearch] = useState('')
  const [genre, setGenre] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [isLoggedIn, setIsLoggedIn] = useState(
    !!localStorage.getItem('access_token')
  )

  useEffect(() => {
    let active = true

    async function loadMovies() {
      try {
        setLoading(true)
        setError('')

        const data = await getMovies(search, genre)

        if (active) {
          setMovies(data.movies || [])
          setPosterStatus({})
        }
      } catch {
        if (active) {
          setError(
            'Unable to load movies. Please check your backend.'
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadMovies()

    return () => {
      active = false
    }
  }, [search, genre])

  // ==============================
  // SORT MOVIES BY POSTER STATUS
  // ==============================

  const sortedMovies = [...movies].sort((a, b) => {
    const aStatus = posterStatus[a._id]
    const bStatus = posterStatus[b._id]

    const rank = status => {
      if (status === true) return 0
      if (status === false) return 2
      return 1
    }

    return rank(aStatus) - rank(bStatus)
  })

  const scrollToMovies = () => {
    document.getElementById('movies')?.scrollIntoView({
      behavior: 'smooth'
    })
  }

  const handleLogout = () => {
    logout()
    setIsLoggedIn(false)
    navigate('/login')
  }

  return (
    <>
      <header className="navbar">
        <Link to="/" className="logo">
          CINE<span>STREAM</span>
        </Link>

        <nav>
          <Link to="/" className="active">
            <Home size={16} />
            Home
          </Link>

          <a href="#movies">
            <Film size={16} />
            Movies
          </a>

          <Link to="/watchlist">
            <Bookmark size={16} />
            My Watchlist
          </Link>

          {isLoggedIn && (
            <Link to="/profile">
              <User size={16} />
              My Profile
            </Link>
          )}
        </nav>

        <div className="nav-right">
          <div className="search-box">
            <Search size={17} />

            <input
              type="search"
              placeholder="Search movies..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          {isLoggedIn ? (
            <div className="nav-account">
              <Link to="/profile" className="account-label">
                <User size={16} />
                Account
              </Link>

              <button
                className="nav-logout"
                onClick={handleLogout}
              >
                <LogOut size={16} />
                Logout
              </button>
            </div>
          ) : (
            <>
              <Link to="/login" className="nav-login">
                Login
              </Link>

              <Link to="/signup" className="nav-signup">
                Sign Up
              </Link>
            </>
          )}
        </div>
      </header>

      <section className="hero">
        <div className="hero-overlay"></div>

        <div className="hero-content">
          <span className="tag">
            WELCOME TO CINESTREAM
          </span>

          <h1>
            Unlimited
            <br />
            Entertainment.
          </h1>

          <div className="hero-meta">
            <span>Premium Movie Experience</span>
            <span>★ Discover Your Next Favourite</span>
          </div>

          <p>
            Explore movies, discover new stories and find your next
            favourite film. Your entertainment journey starts here.
          </p>

          <div className="hero-buttons">
            <button
              className="play-btn"
              onClick={scrollToMovies}
            >
              <Play size={17} fill="white" />
              Explore Movies
            </button>

            <button
              className="info-btn"
              onClick={scrollToMovies}
            >
              <Info size={17} />
              Browse Collection
            </button>
          </div>
        </div>
      </section>

      <section className="movie-section" id="movies">
        <div className="section-heading">
          <div>
            <span className="section-label">
              YOUR ENTERTAINMENT HUB
            </span>

            <h2>Explore Movies</h2>
          </div>

          <span className="movie-count">
            {movies.length} Movies Available
          </span>
        </div>

        <div className="categories">
          {genres.map(item => (
            <button
              key={item}
              className={`category ${
                (item === 'All' && genre === '') ||
                genre === item
                  ? 'active-category'
                  : ''
              }`}
              onClick={() =>
                setGenre(item === 'All' ? '' : item)
              }
            >
              {item}
            </button>
          ))}
        </div>

        {loading && (
          <p className="empty">
            Loading your movie collection...
          </p>
        )}

        {error && (
          <p className="empty">{error}</p>
        )}

        {!loading && !error && movies.length === 0 && (
          <p className="empty">
            No movies found. Try another search.
          </p>
        )}

        {!loading && !error && movies.length > 0 && (
          <div className="movie-grid">
            {sortedMovies.map(movie => (
              <article
                className="movie-card"
                key={movie._id}
              >
                <Link
                  to={`/movie/${movie._id}`}
                  className="movie-link"
                >
                  <div className="poster">
                    <MoviePoster
                      poster={movie.poster}
                      title={movie.title}
                      onLoad={isOriginal => {
                        setPosterStatus(prev => ({
                          ...prev,
                          [movie._id]: isOriginal
                        }))
                      }}
                      onError={() => {
                        setPosterStatus(prev => ({
                          ...prev,
                          [movie._id]: false
                        }))
                      }}
                    />

                    <div className="poster-hover">
                      <span className="poster-play">
                        <Play size={22} fill="white" />
                      </span>
                    </div>
                  </div>

                  <div className="movie-info">
                    <h3>{movie.title}</h3>

                    <div>
                      <span>
                        {movie.genre || 'Uncategorized'} ·{' '}
                        {movie.release_year || 'N/A'}
                      </span>

                      <span className="rating">
                        <Star size={12} fill="currentColor" />
                        {movie.rating ?? 'N/A'}
                      </span>
                    </div>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer>
        <div className="logo">
          CINE<span>STREAM</span>
        </div>

        <p>
          Your next favourite movie is just one click away.
        </p>

        <p>
          © 2026 CineStream. All rights reserved.
        </p>
      </footer>
    </>
  )
}

// ==============================
// MY PROFILE PAGE
// ==============================

function ProfilePage() {
  const navigate = useNavigate()

  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function loadProfile() {
      try {
        const data = await getProfile()

        if (active) {
          setProfile(data.user || data.profile || data)
        }
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.detail ||
            'Unable to load your profile. Please login again.'
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadProfile()

    return () => {
      active = false
    }
  }, [])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  if (!localStorage.getItem('access_token')) {
    return (
      <main className="profile-page">
        <h2>Please login to view your profile.</h2>

        <Link
          to="/login"
          className="profile-action-btn"
        >
          Go to Login
        </Link>
      </main>
    )
  }

  if (loading) {
    return (
      <main className="profile-page">
        <p>Loading your profile...</p>
      </main>
    )
  }

  if (error) {
    return (
      <main className="profile-page">
        <p className="profile-error">{error}</p>

        <Link
          to="/login"
          className="profile-action-btn"
        >
          Login Again
        </Link>
      </main>
    )
  }

  return (
    <main className="profile-page">
      <Link to="/" className="profile-back-link">
        <Home size={17} />
        Back to Home
      </Link>

      <section className="profile-card">
        <div className="profile-banner">
          <div className="profile-avatar">
            <UserCircle size={75} />
          </div>

          <span className="profile-badge">
            CINESTREAM MEMBER
          </span>

          <h1>{profile?.username || 'Movie Lover'}</h1>

          <p>
            Welcome to your personal entertainment space.
          </p>
        </div>

        <div className="profile-details">
          <h2>Account Information</h2>

          <div className="profile-info-item">
            <div className="profile-info-icon">
              <User size={20} />
            </div>

            <div>
              <span>Username</span>
              <strong>
                {profile?.username || 'Not available'}
              </strong>
            </div>
          </div>

          <div className="profile-info-item">
            <div className="profile-info-icon">
              <Mail size={20} />
            </div>

            <div>
              <span>Email Address</span>
              <strong>
                {profile?.email || 'Not available'}
              </strong>
            </div>
          </div>

          <div className="profile-info-item">
            <div className="profile-info-icon">
              <Calendar size={20} />
            </div>

            <div>
              <span>Member Since</span>

              <strong>
                {profile?.created_at
                  ? new Date(
                      profile.created_at
                    ).toLocaleDateString()
                  : 'Member'}
              </strong>
            </div>
          </div>
        </div>

        <div className="profile-actions">
          <Link
            to="/watchlist"
            className="profile-action-btn"
          >
            <Bookmark size={18} />
            My Watchlist
          </Link>

          <Link
            to="/"
            className="profile-action-btn secondary"
          >
            <Film size={18} />
            Explore Movies
          </Link>

          <button
            onClick={handleLogout}
            className="profile-logout-btn"
          >
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </section>
    </main>
  )
}

// ==============================
// MAIN APP ROUTES
// ==============================

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/movie/:id" element={<MovieDetails />} />
      <Route path="/watchlist" element={<Watchlist />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
    </Routes>
  )
}

export default App
