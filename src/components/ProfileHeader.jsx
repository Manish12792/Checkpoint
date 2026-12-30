import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Check, CheckCircle2, Copy, Share2, ShieldCheck } from 'lucide-react';
import ProfileAvatar from './ProfileAvatar';
import { revealSelection } from '../utils/revealSelection';
import './ProfileHeader.css';

export function ProfileHeader({ profile, age, stats, children, liveAvatar = false }) {
  const [feedback, setFeedback] = useState(null);
  const joined = profile.createdAt?.toDate?.() ?? new Date(profile.createdAt);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 2000);
    return () => clearTimeout(timer);
  }, [feedback]);

  async function copy(value, message) {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(message);
    } catch {
      setFeedback('Could not copy');
    }
  }

  return (
    <header className="container profile-header">
      <div className="profile-avatar">
        <ProfileAvatar
          uid={liveAvatar ? profile.uid : undefined}
          name={profile.username || profile.displayName}
          saved={profile.avatar || profile.pfp || profile.avatarUrl}
        />
      </div>
      <div className="profile-identity">
        <div className="profile-name-row">
          <h1>{profile.displayName || profile.username}</h1>
          <div className="profile-actions">
            {children}
            <button
              type="button"
              className="profile-action profile-share"
              title="Copy profile link"
              aria-label="Copy profile link"
              onClick={() => copy(window.location.origin + '/user/' + encodeURIComponent(profile.uid), 'Link copied')}
            >
              {feedback === 'Link copied' ? <Check size={15} /> : <Share2 size={15} />}
            </button>
            <span role="status">{feedback}</span>
          </div>
        </div>
        {profile.username && (
          <button className="profile-handle" type="button" title="Copy username"
            onClick={() => copy(profile.username, 'Username copied')}>
            @{profile.username} <Copy size={12} />
          </button>
        )}
        {profile.bio && <p>{profile.bio}</p>}
        <div className="profile-details">
          {profile.createdAt && !isNaN(joined.getTime()) && (
            <span><CalendarDays size={14} /> Joined {joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span>
          )}
          {age != null && <span>Age {age}</span>}
          {profile.badge && <span><ShieldCheck size={14} />{profile.badge}</span>}
          {profile.verified && <span><CheckCircle2 size={14} />Verified Gamer</span>}
        </div>
      </div>
      <div className="profile-stats">
        {stats.map(({ label, count, to }) => {
          const stat = <><strong>{count}</strong><span>{label}</span></>;
          return to ? <Link key={label} to={to}>{stat}</Link> : <div key={label}>{stat}</div>;
        })}
      </div>
    </header>
  );
}

export function ProfileTabs({ tabs, activeTab, onChange }) {
  return (
    <nav className="stitch-profile-tabs-bar" aria-label="Profile sections">
      {tabs.map(({ id, label }) => (
        <button
          key={id}
          aria-current={activeTab === id ? 'page' : undefined}
          ref={activeTab === id ? revealSelection : null}
          type="button"
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
