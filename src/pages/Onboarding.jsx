import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, Loader2, CheckCircle, XCircle } from 'lucide-react';
import { calculateAge } from '../utils/age';
import { registerUser, loginUser, formatAuthError, checkUsernameAvailability } from '../api/auth';
import './Onboarding.css';

const AVATAR_COLORS = [
  'linear-gradient(135deg, #8b5cf6, #ec4899)',
  'linear-gradient(135deg, #06b6d4, #22d3ee)',
  'linear-gradient(135deg, #f59e0b, #fbbf24)',
  'linear-gradient(135deg, #ef4444, #f87171)',
  'linear-gradient(135deg, #10b981, #34d399)',
  'linear-gradient(135deg, #ec4899, #f472b6)',
  'linear-gradient(135deg, #3b82f6, #60a5fa)',
  'linear-gradient(135deg, #f97316, #fb923c)',
];

export default function Onboarding({ onComplete, returnTo='/' }) {
  const [, setSearchParams] = useSearchParams();
  // Always default to Sign Up first as requested
  const [isLogin, setIsLogin] = useState(returnTo !== '/');
  const [step, setStep] = useState(1);
  const [isLightMode, setIsLightMode] = useState(() => document.documentElement.classList.contains('light-theme'));

  useEffect(() => {
    const check = () => setIsLightMode(document.documentElement.classList.contains('light-theme'));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  
  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName,setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [showMature, setShowMature] = useState(false);
  const [selectedColor, setSelectedColor] = useState(0);
  const [customPfp, setCustomPfp] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // Username availability state
  const [usernameStatus, setUsernameStatus] = useState('idle'); // 'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  const [usernameMessage, setUsernameMessage] = useState('');
  const usernameCheckRef = useRef(null);

  const age = birthDate ? calculateAge(birthDate) : 0;

  // Debounced username availability check
  useEffect(() => {
    if (usernameCheckRef.current) clearTimeout(usernameCheckRef.current);

    const trimmed = username.trim();
    
    if (!trimmed || trimmed.length < 3) {
      if (trimmed.length > 0 && trimmed.length < 3) {
        setUsernameStatus('invalid');
        setUsernameMessage('Public UID must be at least 3 characters');
      } else {
        setUsernameStatus('idle');
        setUsernameMessage('');
      }
      return;
    }

    if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
      setUsernameStatus('invalid');
      setUsernameMessage('Only letters, numbers, and underscores allowed');
      return;
    }

    setUsernameStatus('checking');
    setUsernameMessage('Checking availability...');

    usernameCheckRef.current = setTimeout(async () => {
      try {
        const result = await checkUsernameAvailability(trimmed);
        if (result.available) {
          setUsernameStatus('available');
          setUsernameMessage('Username is available!');
        } else {
          setUsernameStatus('taken');
          setUsernameMessage(result.reason || 'This public UID is already taken');
        }
      } catch {
        setUsernameStatus('idle');
        setUsernameMessage('');
      }
    }, 400);

    return () => clearTimeout(usernameCheckRef.current);
  }, [username]);

  const switchToLogin = () => {
    setIsLogin(true);
    setError('');
    setStep(1);
    setSearchParams({ mode: 'login' },{state:{sharedList:returnTo}});
  };

  const switchToSignup = () => {
    setIsLogin(false);
    setError('');
    setStep(1);
    setSearchParams({ mode: 'signup' },{state:{sharedList:returnTo}});
  };

  const validateStep1 = () => {
    if (!email || !password || !displayName.trim() || !username || !birthDate) {
      setError('Please fill in all fields');
      return false;
    }
    if (username.trim().length < 3) {
      setError('Public UID must be at least 3 characters');
      return false;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username.trim())) {
      setError('Username can only contain letters, numbers, and underscores');
      return false;
    }
    if (usernameStatus === 'taken') {
      setError('This public UID is already taken. Please choose another.');
      return false;
    }
    if (usernameStatus === 'checking') {
      setError('Please wait while we check username availability.');
      return false;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return false;
    }
    setError('');
    return true;
  };

  const handleAuth = async (e) => {
    if (e) e.preventDefault();
    if (isLogin) {
      if (!email || !password) {
        setError('Please fill in both email and password');
        return;
      }
      setLoading(true);
      setError('');
      try {
        const userData = await loginUser(email, password, rememberMe);
        onComplete(userData);
        navigate(returnTo,{replace:true});
      } catch (err) {
        setError(formatAuthError(err));
      } finally {
        setLoading(false);
      }
    } else {
      if (step === 1) {
        if (validateStep1()) {
          setStep(2);
        }
      } else {
        setLoading(true);
        setError('');
        try {
          const userData = await registerUser(
            email, 
            password, 
            username.trim(), 
            birthDate, 
            age >= 18 ? showMature : false, 
            AVATAR_COLORS[selectedColor],
            customPfp, displayName.trim()
          );
          // Set persistence if remember me is true
          if (rememberMe) {
            await loginUser(email, password, true);
          }
          onComplete(userData);
          navigate(returnTo,{replace:true});
        } catch (err) {
          if (err.code === 'username/already-taken') {
            setError(err.message || 'This public UID is already taken. Please go back and choose another.');
          } else {
            setError(formatAuthError(err));
          }
        } finally {
          setLoading(false);
        }
      }
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleAuth();
  };

  const getUsernameStatusIcon = () => {
    if (usernameStatus === 'checking') return <Loader2 size={16} className="spin" style={{ color: 'var(--slate-gray)' }} />;
    if (usernameStatus === 'available') return <CheckCircle size={16} style={{ color: 'var(--status-played)' }} />;
    if (usernameStatus === 'taken' || usernameStatus === 'invalid') return <XCircle size={16} style={{ color: 'var(--arcade-crimson)' }} />;
    return null;
  };

  const getUsernameStatusColor = () => {
    if (usernameStatus === 'available') return 'var(--status-played)';
    if (usernameStatus === 'taken' || usernameStatus === 'invalid') return 'var(--arcade-crimson)';
    return 'var(--slate-gray)';
  };

  return (
    <div className="onboarding-page">
      <div className="onboarding-card">
        {/* Official Checkpoint Logo */}
        <div className="onboarding-logo">
          <img
            src={isLightMode ? "/logo_light.svg" : "/logo_dark.svg"}
            alt="Checkpoint"
            className="onboarding-logo-img"
          />
        </div>

        {isLogin ? (
          // Log In Form
          <div className="onboarding-step fade-in-up">
            <h1 className="onboarding-heading">Log In</h1>
            <p className="onboarding-subtext">Welcome back! Log in to your account</p>

            <div className="onboarding-input-group">
              <label className="onboarding-label">Email</label>
              <input 
                type="email" 
                placeholder="name@example.com"
                value={email} 
                onChange={(e) => { setEmail(e.target.value); setError(''); }} 
                onKeyDown={handleKeyDown} 
                className="onboarding-input" 
              />
            </div>
            <div className="onboarding-input-group">
              <label className="onboarding-label">Password</label>
              <input 
                type="password" 
                placeholder="••••••••"
                value={password} 
                onChange={(e) => { setPassword(e.target.value); setError(''); }} 
                onKeyDown={handleKeyDown} 
                className="onboarding-input" 
              />
            </div>
            
            <div className="onboarding-input-group" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '10px', marginTop: '12px' }}>
              <input 
                type="checkbox" 
                id="remember-me" 
                checked={rememberMe} 
                onChange={(e) => setRememberMe(e.target.checked)} 
                style={{ width: 16, height: 16, accentColor: 'var(--arcade-crimson)', cursor: 'pointer' }} 
              />
              <label htmlFor="remember-me" className="onboarding-label" style={{ marginBottom: 0, cursor: 'pointer' }}>
                Remember Me
              </label>
            </div>

            {error && <p className="onboarding-error">{error}</p>}
            
            <button 
              className="btn btn--primary btn--lg onboarding-continue" 
              onClick={handleAuth} 
              disabled={loading} 
              style={{ marginTop: 20 }}
            >
              {loading ? <Loader2 size={18} className="spin" /> : 'Log In'}
            </button>

            {/* Line divider after action button */}
            <div className="onboarding-divider">
              <span>or</span>
            </div>

            {/* Switch prompt */}
            <p className="onboarding-switch">
              Don't have an account?{' '}
              <button 
                type="button" 
                className="onboarding-switch-btn" 
                onClick={switchToSignup}
              >
                Sign Up
              </button>
            </p>
          </div>
        ) : (
          // Sign Up Form
          <>
            <div className="onboarding-steps">
              <div className={`onboarding-step-dot ${step >= 1 ? 'active' : ''}`} />
              <div className="onboarding-step-line" />
              <div className={`onboarding-step-dot ${step >= 2 ? 'active' : ''}`} />
            </div>

            {step === 1 ? (
              <div className="onboarding-step fade-in-up">
                <h1 className="onboarding-heading">Sign Up</h1>
                <p className="onboarding-subtext">Create an account to track your gaming journey</p>

                <div className="onboarding-input-group">
                  <label className="onboarding-label">Email</label>
                  <input 
                    type="email" 
                    placeholder="name@example.com"
                    value={email} 
                    onChange={(e) => { setEmail(e.target.value); setError(''); }} 
                    onKeyDown={handleKeyDown} 
                    className="onboarding-input" 
                  />
                </div>
                <div className="onboarding-input-group">
                  <label className="onboarding-label" htmlFor="signup-name">Display name</label>
                  <input id="signup-name" className="onboarding-input" maxLength={40} value={displayName} onChange={e=>setDisplayName(e.target.value)} />
                </div>
                <div className="onboarding-input-group">
                  <label className="onboarding-label">
                    Public UID
                    <span style={{ 
                      fontWeight: 400, 
                      fontSize: '0.7rem', 
                      color: 'var(--slate-gray)',
                      marginLeft: '6px'
                    }}>
                      (unique, visible to others)
                    </span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input 
                      type="text" 
                      placeholder="Choose a unique UID"
                      value={username} 
                      onChange={(e) => { setUsername(e.target.value); setError(''); }} 
                      onKeyDown={handleKeyDown} 
                      className="onboarding-input" 
                      maxLength={20}
                      style={{
                        paddingRight: '36px',
                        borderColor: usernameStatus === 'available' ? 'var(--status-played)' : 
                                     usernameStatus === 'taken' || usernameStatus === 'invalid' ? 'var(--arcade-crimson)' : 
                                     undefined
                      }}
                    />
                    <span style={{ 
                      position: 'absolute', 
                      right: '12px', 
                      top: '50%', 
                      transform: 'translateY(-50%)',
                      display: 'flex',
                      alignItems: 'center'
                    }}>
                      {getUsernameStatusIcon()}
                    </span>
                  </div>
                  {usernameMessage && (
                    <span style={{ 
                      fontSize: '0.7rem', 
                      color: getUsernameStatusColor(),
                      marginTop: '4px',
                      display: 'block',
                      fontFamily: 'var(--font-mono, monospace)'
                    }}>
                      {usernameMessage}
                    </span>
                  )}
                </div>
                <div className="onboarding-input-group">
                  <label className="onboarding-label">Password</label>
                  <input 
                    type="password" 
                    placeholder="At least 6 characters"
                    value={password} 
                    onChange={(e) => { setPassword(e.target.value); setError(''); }} 
                    onKeyDown={handleKeyDown} 
                    className="onboarding-input" 
                  />
                </div>
                
                <div className="onboarding-input-group">
                  <label className="onboarding-label">Date of Birth</label>
                  <input 
                    type="date" 
                    value={birthDate} 
                    onChange={(e) => { 
                      setBirthDate(e.target.value); 
                      if (calculateAge(e.target.value) < 18) setShowMature(false);
                      setError(''); 
                    }} 
                    className="onboarding-input" 
                    max={new Date().toISOString().split('T')[0]} 
                  />
                </div>
                
                {age >= 18 && (
                  <div className="onboarding-input-group" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '10px' }}>
                    <input 
                      type="checkbox" 
                      id="onboarding-mature" 
                      checked={showMature} 
                      onChange={(e) => setShowMature(e.target.checked)} 
                      style={{ width: 16, height: 16, accentColor: 'var(--arcade-crimson)', cursor: 'pointer' }} 
                    />
                    <label htmlFor="onboarding-mature" className="onboarding-label" style={{ marginBottom: 0, cursor: 'pointer' }}>
                      Show Mature Content (18+)
                    </label>
                  </div>
                )}

                {error && <p className="onboarding-error">{error}</p>}
                
                <button 
                  className="btn btn--primary btn--lg onboarding-continue" 
                  onClick={handleAuth} 
                  disabled={usernameStatus === 'checking'}
                  style={{ marginTop: 20 }}
                >
                  Continue <ChevronRight size={18} />
                </button>

                {/* Line divider after Continue */}
                <div className="onboarding-divider">
                  <span>or</span>
                </div>

                {/* Switch prompt */}
                <p className="onboarding-switch">
                  Already have an account?{' '}
                  <button 
                    type="button" 
                    className="onboarding-switch-btn" 
                    onClick={switchToLogin}
                  >
                    Log In
                  </button>
                </p>
              </div>
            ) : (
              <div className="onboarding-step fade-in-up">
                <h1 className="onboarding-heading">Choose your avatar</h1>
                <p className="onboarding-subtext">Pick a color or upload a custom picture</p>

                <div className="onboarding-avatar-preview">
                  <div className="onboarding-avatar-circle" style={customPfp ? { overflow: 'hidden' } : { background: AVATAR_COLORS[selectedColor] }}>
                    {customPfp ? (
                      <img src={customPfp} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <span>{username.trim()[0]?.toUpperCase() || 'U'}</span>
                    )}
                  </div>
                  <span className="onboarding-avatar-name">{displayName.trim()}</span>
                </div>

                <div className="onboarding-color-grid">
                  {AVATAR_COLORS.map((color, idx) => (
                    <button key={idx} type="button" className={`onboarding-color-btn ${selectedColor === idx ? 'active' : ''}`} style={{ background: color }} onClick={() => setSelectedColor(idx)} />
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '16px' }}>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                    <label className="btn btn--secondary btn--sm" style={{ cursor: 'pointer', margin: 0 }}>
                      📁 Upload Picture (PFP)
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            if (file.size > 2 * 1024 * 1024) {
                              setError('Image must be under 2MB');
                              return;
                            }
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setCustomPfp(reader.result);
                              setError('');
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        style={{ display: 'none' }}
                      />
                    </label>
                    {customPfp && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setCustomPfp('')}
                      >
                        Remove PFP
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Or paste direct image URL (https://...)"
                    value={customPfp?.startsWith('data:') ? '' : customPfp}
                    onChange={(e) => setCustomPfp(e.target.value)}
                    className="onboarding-input"
                    style={{ fontSize: '0.8rem', padding: '8px 12px' }}
                  />
                </div>
                
                <div className="onboarding-input-group" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '10px', marginTop: '20px' }}>
                  <input 
                    type="checkbox" 
                    id="remember-me-signup" 
                    checked={rememberMe} 
                    onChange={(e) => setRememberMe(e.target.checked)} 
                    style={{ width: 16, height: 16, accentColor: 'var(--arcade-crimson)', cursor: 'pointer' }} 
                  />
                  <label htmlFor="remember-me-signup" className="onboarding-label" style={{ marginBottom: 0, cursor: 'pointer' }}>
                    Remember Me
                  </label>
                </div>

                {error && <p className="onboarding-error">{error}</p>}

                <button className="btn btn--primary btn--lg onboarding-continue" onClick={handleAuth} disabled={loading}>
                  {loading ? <Loader2 size={18} className="spin" /> : 'Get Started'}
                </button>
                <button className="onboarding-back" onClick={() => { setStep(1); setError(''); }} disabled={loading}>
                  ← Back
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
