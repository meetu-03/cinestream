
import { useEffect, useRef, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import Hls from 'hls.js'
import {
  ArrowLeft,
  Play,
  Pause,
  Star,
  BookmarkPlus,
  Check,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Trash2,
  Send
} from 'lucide-react'

import {
  getMovie,
  addToWatchlist,
  getMovieReviews,
  submitMovieReview,
  deleteMovieReview,
  getProfile
} from './services/api'

function MovieDetails() {
  const { id } = useParams()

  const videoRef = useRef(null)
  const playerRef = useRef(null)
  const containerRef = useRef(null)

  const [movie, setMovie] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [watchlistMessage, setWatchlistMessage] = useState('')
  const [isSaved, setIsSaved] = useState(false)

  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [videoError, setVideoError] = useState('')

  // Reviews state
  const [reviews, setReviews] = useState([])
  const [averageRating, setAverageRating] = useState(0)
  const [totalReviews, setTotalReviews] = useState(0)
  const [currentUserId, setCurrentUserId] = useState(null)
  const [selectedRating, setSelectedRating] = useState(0)
  const [reviewText, setReviewText] = useState('')
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [reviewSubmitting, setReviewSubmitting] = useState(false)
  const [reviewMessage, setReviewMessage] = useState('')
  const [reviewError, setReviewError] = useState('')

  // Load movie
  useEffect(() => {
    let active = true

    async function loadMovie() {
      try {
        const data = await getMovie(id)

        if (active) {
          setMovie(data.movie || data)
        }
      } catch {
        if (active) {
          setError('Movie details could not be loaded.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadMovie()

    return () => {
      active = false
    }
  }, [id])

  // Load reviews and current user
  const loadReviews = async () => {
    try {
      setReviewsLoading(true)
      const data = await getMovieReviews(id)

      setReviews(data.reviews || [])
      setAverageRating(data.average_rating || 0)
      setTotalReviews(data.total_reviews || 0)
      setReviewError('')

      // Get logged-in user's ID
      if (localStorage.getItem('access_token')) {
        try {
          const profile = await getProfile()
          setCurrentUserId(profile.id || profile._id)
        } catch {
          setCurrentUserId(null)
        }
      } else {
        setCurrentUserId(null)
      }
    } catch (err) {
      setReviewError(
        err.response?.data?.detail || 'Unable to load reviews.'
      )
    } finally {
      setReviewsLoading(false)
    }
  }

  useEffect(() => {
    loadReviews()
  }, [id])

  // Setup MP4 / HLS streaming
  useEffect(() => {
    const video = videoRef.current
    const url = movie?.streaming_url

    if (!video || !url) return

    setVideoError('')
    setIsPlaying(false)
    setCurrentTime(0)
    setDuration(0)

    let hls

    if (url.includes('.m3u8') && Hls.isSupported()) {
      hls = new Hls()

      hls.loadSource(url)
      hls.attachMedia(video)

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          setVideoError('Unable to load this stream.')
          hls.destroy()
        }
      })
    } else if (
      url.includes('.m3u8') &&
      video.canPlayType('application/vnd.apple.mpegurl')
    ) {
      video.src = url
    } else {
      video.src = url
    }

    return () => {
      if (hls) hls.destroy()
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [movie])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const updateTime = () => setCurrentTime(video.currentTime)
    const updateDuration = () => setDuration(video.duration || 0)
    const handlePlay = () => setIsPlaying(true)
    const handlePause = () => setIsPlaying(false)
    const handleError = () => {
      setVideoError('Video could not be played. Check the streaming URL.')
    }

    video.addEventListener('timeupdate', updateTime)
    video.addEventListener('loadedmetadata', updateDuration)
    video.addEventListener('durationchange', updateDuration)
    video.addEventListener('play', handlePlay)
    video.addEventListener('pause', handlePause)
    video.addEventListener('error', handleError)

    return () => {
      video.removeEventListener('timeupdate', updateTime)
      video.removeEventListener('loadedmetadata', updateDuration)
      video.removeEventListener('durationchange', updateDuration)
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('pause', handlePause)
      video.removeEventListener('error', handleError)
    }
  }, [movie])

  const togglePlay = async () => {
    const video = videoRef.current
    if (!video) return

    if (video.paused) {
      try {
        await video.play()
        setVideoError('')
      } catch {
        setVideoError('Playback failed. Check the video URL.')
      }
    } else {
      video.pause()
    }
  }

  const handleSeek = (event) => {
    const time = Number(event.target.value)
    if (videoRef.current) {
      videoRef.current.currentTime = time
      setCurrentTime(time)
    }
  }

  const handleVolume = (event) => {
    const value = Number(event.target.value)
    if (videoRef.current) {
      videoRef.current.volume = value
      videoRef.current.muted = value === 0
      setVolume(value)
    }
  }

  const toggleFullscreen = async () => {
    const container = containerRef.current
    if (!container) return

    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
    } catch {
      setVideoError('Fullscreen is not available.')
    }
  }

  useEffect(() => {
    const handleFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }

    document.addEventListener('fullscreenchange', handleFullscreen)

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreen)
    }
  }, [])

  const formatTime = (time) => {
    if (!Number.isFinite(time)) return '00:00'

    const minutes = Math.floor(time / 60)
    const seconds = Math.floor(time % 60)

    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }

  const handleAddToWatchlist = async () => {
    try {
      setSaving(true)
      setWatchlistMessage('')

      const response = await addToWatchlist(id)

      setIsSaved(true)
      setWatchlistMessage(response.message)
    } catch (err) {
      setWatchlistMessage(
        err.response?.data?.detail || 'Unable to update watchlist.'
      )
    } finally {
      setSaving(false)
    }
  }

  // Submit or update review
  const handleSubmitReview = async (event) => {
    event.preventDefault()

    if (!localStorage.getItem('access_token')) {
      setReviewError('Please login to submit a review.')
      return
    }

    if (selectedRating < 1 || selectedRating > 5) {
      setReviewError('Please select a star rating.')
      return
    }

    if (reviewText.trim().length < 3) {
      setReviewError('Review must contain at least 3 characters.')
      return
    }

    try {
      setReviewSubmitting(true)
      setReviewError('')
      setReviewMessage('')

      const response = await submitMovieReview(id, {
        rating: selectedRating,
        review: reviewText.trim()
      })

      setReviewMessage(response.message || 'Review submitted successfully!')
      setReviewText('')
      setSelectedRating(0)

      await loadReviews()
    } catch (err) {
      setReviewError(
        err.response?.data?.detail || 'Unable to submit review.'
      )
    } finally {
      setReviewSubmitting(false)
    }
  }

  // Delete own review
  const handleDeleteReview = async () => {
    const confirmed = window.confirm('Are you sure you want to delete your review?')

    if (!confirmed) return

    try {
      setReviewError('')
      setReviewMessage('')

      const response = await deleteMovieReview(id)

      setReviewMessage(response.message || 'Review deleted successfully!')
      setReviewText('')
      setSelectedRating(0)

      await loadReviews()
    } catch (err) {
      setReviewError(
        err.response?.data?.detail || 'Unable to delete review.'
      )
    }
  }

  // Edit own review
  const handleEditReview = (review) => {
    setSelectedRating(review.rating)
    setReviewText(review.review)

    document.getElementById('review-form')?.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    })
  }

  if (loading) {
    return <main className="movie-section">Loading movie details...</main>
  }

  if (error || !movie) {
    return (
      <main className="movie-section">
        <p>{error || 'Movie not found.'}</p>
        <Link to="/">Go Home</Link>
      </main>
    )
  }

  return (
    <main className="details-page">
      <Link to="/" className="back-link">
        <ArrowLeft size={18} />
        Back to Home
      </Link>

      <section className="details-content">
        <div className="details-poster">
          <img src={movie.poster} alt={movie.title} />
        </div>

        <div className="details-info">
          <span className="section-label">CINESTREAM MOVIE</span>

          <h1>{movie.title}</h1>

          <div className="details-meta">
            <span>{movie.release_year || 'N/A'}</span>
            <span>{movie.genre || 'Uncategorized'}</span>
            <span className="rating">
              <Star size={15} fill="currentColor" />
              {movie.rating ?? 'N/A'}
            </span>
          </div>

          <h3>About this movie</h3>

          <p>{movie.description || 'No description available.'}</p>

          <button
            className="watchlist-btn"
            onClick={handleAddToWatchlist}
            disabled={saving || isSaved}
          >
            {isSaved ? <Check size={18} /> : <BookmarkPlus size={18} />}
            {saving
              ? 'Adding...'
              : isSaved
                ? 'Added to Watchlist'
                : 'Add to Watchlist'}
          </button>

          {watchlistMessage && (
            <p className="watchlist-message">{watchlistMessage}</p>
          )}
        </div>
      </section>

      {movie.streaming_url && (
        <section className="cinestream-player-section">
          <h2>Watch {movie.title}</h2>

          <div className="cinestream-player" ref={containerRef}>
            <video
              ref={videoRef}
              className="cinestream-video"
              poster={movie.poster}
              playsInline
              onClick={togglePlay}
            />

            {videoError && (
              <div className="video-error">{videoError}</div>
            )}

            {!isPlaying && !videoError && (
              <button
                className="video-center-play"
                onClick={togglePlay}
                aria-label="Play video"
              >
                <Play size={34} fill="white" />
              </button>
            )}

            <div className="video-controls">
              <button onClick={togglePlay} aria-label="Play or pause">
                {isPlaying ? <Pause /> : <Play />}
              </button>

              <span className="video-time">
                {formatTime(currentTime)}
              </span>

              <input
                className="video-seek"
                type="range"
                min="0"
                max={duration || 0}
                step="0.1"
                value={Math.min(currentTime, duration || 0)}
                onChange={handleSeek}
                aria-label="Seek video"
              />

              <span className="video-time">
                {formatTime(duration)}
              </span>

              <button
                onClick={() => {
                  const next = volume === 0 ? 1 : 0
                  if (videoRef.current) {
                    videoRef.current.volume = next
                    videoRef.current.muted = next === 0
                  }
                  setVolume(next)
                }}
                aria-label="Mute or unmute"
              >
                {volume === 0 ? <VolumeX /> : <Volume2 />}
              </button>

              <input
                className="video-volume"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={handleVolume}
                aria-label="Volume"
              />

              <button
                onClick={toggleFullscreen}
                aria-label="Toggle fullscreen"
              >
                {isFullscreen ? <Minimize /> : <Maximize />}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* RATINGS AND REVIEWS */}
      <section className="reviews-section">
        <div className="reviews-heading">
          <div>
            <span className="section-label">COMMUNITY FEEDBACK</span>
            <h2>Ratings & Reviews</h2>
          </div>

          <div className="average-rating">
            <Star size={25} fill="currentColor" />
            <strong>{Number(averageRating).toFixed(1)}</strong>
            <span>{totalReviews} reviews</span>
          </div>
        </div>

        {/* Review Form */}
        <div className="review-form-card">
          <h3>Write your review</h3>
          <p>Share your thoughts about {movie.title}</p>

          {!localStorage.getItem('access_token') ? (
            <p className="review-login-message">
              Please <Link to="/login">login</Link> to write a review.
            </p>
          ) : (
            <form id="review-form" onSubmit={handleSubmitReview}>
              <label>Your Rating</label>

              <div className="star-selector">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className={star <= selectedRating ? 'selected' : ''}
                    onClick={() => setSelectedRating(star)}
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      size={30}
                      fill={star <= selectedRating ? 'currentColor' : 'none'}
                    />
                  </button>
                ))}
              </div>

              <label htmlFor="review-text">Your Review</label>

              <textarea
                id="review-text"
                value={reviewText}
                onChange={(event) => setReviewText(event.target.value)}
                placeholder="What did you think about this movie?"
                minLength={3}
                maxLength={1000}
                rows={4}
                required
              />

              <div className="review-form-footer">
                <span>{reviewText.length}/1000 characters</span>

                <button
                  type="submit"
                  className="submit-review-btn"
                  disabled={reviewSubmitting}
                >
                  <Send size={16} />
                  {reviewSubmitting ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          )}

          {reviewMessage && (
            <p className="review-success">{reviewMessage}</p>
          )}

          {reviewError && (
            <p className="review-error">{reviewError}</p>
          )}
        </div>

        {/* Reviews List */}
        <div className="reviews-list">
          <h3>What viewers are saying</h3>

          {reviewsLoading ? (
            <p>Loading reviews...</p>
          ) : reviews.length === 0 ? (
            <div className="no-reviews">
              <Star size={35} />
              <h3>No reviews yet</h3>
              <p>Be the first to share your opinion!</p>
            </div>
          ) : (
            reviews.map((review) => {
              const isOwnReview =
                currentUserId &&
                String(currentUserId) === String(review.user_id)

              return (
                <article className="review-card" key={review.id}>
                  <div className="review-card-header">
                    <div className="review-user-avatar">
                      {(review.username || 'U').charAt(0).toUpperCase()}
                    </div>

                    <div className="review-user-info">
                      <strong>{review.username || 'User'}</strong>
                      <span>
                        {review.created_at
                          ? new Date(review.created_at).toLocaleDateString()
                          : ''}
                      </span>
                    </div>

                    <div className="review-stars">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          size={15}
                          fill={star <= review.rating ? 'currentColor' : 'none'}
                        />
                      ))}
                    </div>
                  </div>

                  <p className="review-card-text">{review.review}</p>

                  {isOwnReview && (
                    <div className="review-actions">
                      <button onClick={() => handleEditReview(review)}>
                        <Star size={15} />
                        Edit Review
                      </button>

                      <button
                        className="delete-review-btn"
                        onClick={handleDeleteReview}
                      >
                        <Trash2 size={15} />
                        Delete
                      </button>
                    </div>
                  )}
                </article>
              )
            })
          )}
        </div>
      </section>
    </main>
  )
}

export default MovieDetails
