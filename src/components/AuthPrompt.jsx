import { LogIn, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import './AuthPrompt.css';

export default function AuthPrompt({ onClose }) {
  const navigate = useNavigate();

  const goToOnboarding = () => {
    onClose();
    navigate('/onboarding');
  };

  return (
    <div className="auth-prompt-overlay" onClick={onClose}>
      <div className="auth-prompt" role="dialog" aria-modal="true" aria-labelledby="auth-prompt-title" onClick={(event) => event.stopPropagation()}>
        <button className="auth-prompt-close" onClick={onClose} aria-label="Close sign-in prompt">
          <X size={18} />
        </button>
        <div className="auth-prompt-icon"><LogIn size={22} /></div>
        <h2 id="auth-prompt-title">Sign in to save this</h2>
        <p>Create an account or log in to keep your ratings, likes, reviews, and playlist synced.</p>
        <div className="auth-prompt-actions">
          <button className="btn btn--secondary" onClick={onClose}>Maybe Later</button>
          <button className="btn btn--primary" onClick={goToOnboarding}>Sign In / Sign Up</button>
        </div>
      </div>
    </div>
  );
}