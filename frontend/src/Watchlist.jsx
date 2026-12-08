
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Star, Trash2, Bookmark } from 'lucide-react'
import { getWatchlist, removeFromWatchlist } from './services/api'

function Watchlist() {
  const [movies, setMovies] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [removingId, setRemovingId] = useState(null)

  const loadWatchlist = async () => {
    try {
      setLoading(true)
      setError('')
      const data = await getWatchlist()
      setMovies(data.movies || [])
    } catch (err) {
      setError('Unable to load your watchlist.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadWatchlist()
  }, [])

  const handleRemove = async (movieId) => {
    try {
      setRemovingId(movieId)
      await removeFromWatchlist(movieId)
      setMovies(current => current.filter(movie => movie._id !== movieId))
    } catch (err) {
      setError('Unable to remove movie from watchlist.')
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <main className="movie-section watchlist-page">
      <Link to="/" className="back-link">
        <ArrowLeft size={18} />
        Back to Home
      </Link>

      <div className="section-heading">
        <div>
          <span className="section-label">YOUR PERSONAL COLLECTION</span>
          <h2>My Watchlist</h2>
        </div>

        <span className="movie-count">
          {movies.length} Saved Movies
        </span>
      </div>

      {loading && (
        <p className="empty">Loading your watchlist...</p>
      )}

      {error && (
        <p className="empty">{error}</p>
      )}

      {!loading && !error && movies.length === 0 && (
        <div className="watchlist-empty">
          <Bookmark size={48} />
          <h3>Your watchlist is empty</h3>
          <p>Add movies you want to watch later.</p>
          <Link to="/" className="play-btn watchlist-explore">
            Explore Movies
          </Link>
        </div>
      )}

      {!loading && movies.length > 0 && (
        <div className="movie-grid">
          {movies.map(movie => (
            <article className="movie-card" key={movie._id}>
              <Link
                to={`/movie/${movie._id}`}
                className="movie-link"
              >
                <div className="poster">
                  {movie.poster && (
                    <img src={movie.poster} alt={movie.title} />
                  )}
                </div>

                <div className="movie-info">
                  <h3>{movie.title}</h3>

                  <div>
                    <span>
                      {movie.genre} · {movie.release_year || 'N/A'}
                    </span>

                    <span className="rating">
                      <Star size={12} fill="currentColor" />
                      {movie.rating ?? 'N/A'}
                    </span>
                  </div>
                </div>
              </Link>

              <button
                className="remove-watchlist-btn"
                onClick={() => handleRemove(movie._id)}
                disabled={removingId === movie._id}
              >
                <Trash2 size={15} />
                {removingId === movie._id ? 'Removing...' : 'Remove'}
              </button>
            </article>
          ))}
        </div>
      )}
    </main>
  )
}

export default Watchlist
