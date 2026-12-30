import { useState } from 'react';
import { Star } from 'lucide-react';
import './StarRating.css';

export default function StarRating({ value = 0, onChange, size = 'md', readOnly = false }) {
  const [hover, setHover] = useState(0);
  const stars = [1, 2, 3, 4, 5];
  const sizeMap = { sm: 16, md: 22, lg: 28 };
  const iconSize = sizeMap[size] || sizeMap.md;

  const handleHalfClick = (e, starValue) => {
    if (readOnly) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const halfStar = e.detail !== 0 && x < rect.width / 2 ? starValue - 0.5 : starValue;
    onChange?.(halfStar === value ? 0 : halfStar);
  };

  const handleHover = (e, starValue) => {
    if (readOnly) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHover(e.clientX - rect.left < rect.width / 2 ? starValue - 0.5 : starValue);
  };

  const displayValue = hover || value;

  return (
    <div className={`star-rating star-rating--${size} ${readOnly ? 'star-rating--readonly' : ''}`}>
      {stars.map((star) => {
        const filled = displayValue >= star;
        const halfFilled = !filled && displayValue >= star - 0.5;

        return (
          <button
            key={star}
            className={`star-btn ${filled ? 'star-btn--filled' : ''} ${halfFilled ? 'star-btn--half' : ''}`}
            onClick={(e) => handleHalfClick(e, star)}
            onMouseEnter={(e) => handleHover(e, star)}
            onMouseMove={(e) => handleHover(e, star)}
            onMouseLeave={() => !readOnly && setHover(0)}
            disabled={readOnly}
            type="button"
            aria-label={`Rate ${star} stars`}
          >
            <div className="star-container">
              {/* Empty star (background) */}
              <Star
                size={iconSize}
                className="star-icon star-icon--empty"
                fill="var(--star-empty)"
                stroke="var(--star-empty)"
              />
              {/* Filled star (overlay) */}
              <div
                className="star-fill-mask"
                style={{ width: filled ? '100%' : halfFilled ? '50%' : '0%' }}
              >
                <Star
                  size={iconSize}
                  className="star-icon star-icon--filled"
                  fill="var(--star-filled)"
                  stroke="var(--star-filled)"
                />
              </div>
            </div>
          </button>
        );
      })}
      {value > 0 && (
        <span className="star-value">{value.toFixed(1)}</span>
      )}
    </div>
  );
}
