import { useEffect, useRef, useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import StarRating from './StarRating';
import './ReviewModal.css';

export default function ReviewModal({ game, existingReview, userRating = 0, onSubmit, onClose }) {
  const [rating, setRating] = useState(existingReview?.rating || userRating || 0);
  const [text, setText] = useState(existingReview?.text || '');
  const [spoiler, setSpoiler] = useState(existingReview?.spoiler || false);

  const dialogRef = useRef(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (rating === 0) return;

    onSubmit({
      gameName: game.name,
      gameImage: game.background_image,
      rating,
      text,
      spoiler,
    });
    onClose();
  };

  return (
    <dialog ref={dialogRef} className="review-modal" aria-labelledby="review-editor-title" onCancel={onClose} onClick={e=>{if (e.target===e.currentTarget) onClose();}}>
      <div className="review-modal-body">
        {/* Header */}
        <div className="review-modal-header">
          <div className="review-modal-game">
            {game.background_image && (
              <img src={game.background_image} alt="" className="review-modal-game-img" />
            )}
            <div>
              <h3 id="review-editor-title" className="review-modal-title">
                {existingReview ? 'Edit Review' : 'Write a Review'}
              </h3>
              <p className="review-modal-game-name">{game.name}</p>
            </div>
          </div>
          <button aria-label="Close review editor" className="review-modal-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Rating */}
          <div className="review-modal-section">
            <label className="review-modal-label">Your Rating *</label>
            <StarRating value={rating} onChange={setRating} size="lg" />
          </div>

          {/* Review text */}
          <div className="review-modal-section">
            <label htmlFor="review-text" className="review-modal-label">Your Review</label>
            <textarea maxLength={4000} id="review-text" autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What did you think of this game? (optional)"
              className="review-modal-textarea"
              rows={5}
            />
          </div>

          {/* Spoiler toggle */}
          <label className="review-modal-spoiler">
            <input
              type="checkbox"
              checked={spoiler}
              onChange={(e) => setSpoiler(e.target.checked)}
            />
            <AlertTriangle size={14} />
            <span>Contains spoilers</span>
          </label>

          {/* Actions */}
          <div className="review-modal-actions">
            <button type="button" className="btn btn--secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={rating === 0}
            >
              {existingReview ? 'Update Review' : 'Save Review'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
