import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import './NotificationsMenu.css';

export function NotificationsMenu({
  notifications = [],
  unreadCount = 0,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
  onFollowBack,
  isFollowing
}) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const navigate = useNavigate();

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const formatTime = (isoString) => {
    if (!isoString) return 'recently';
    const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  const handleNotificationClick = (notif) => {
    if (!notif.read && onMarkRead) {
      onMarkRead(notif.id);
    }
    setIsOpen(false);
    if (notif.link) {
      navigate(notif.link);
    } else if (notif.fromUid) {
      navigate(`/user/${notif.fromUid}`);
    }
  };

  return (
    <div className="stitch-notif-container" ref={menuRef}>
      {/* Bell Button */}
      <button
        type="button"
        className={`stitch-notif-btn ${isOpen ? 'stitch-notif-btn--active' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        title="Friends & Activity Notifications"
        aria-label="Notifications"
        id="nav-notifications-btn"
      >
        <span className="material-symbols-outlined stitch-notif-icon">notifications</span>
        {unreadCount > 0 && (
          <span className="stitch-notif-badge font-retro-badge" id="notif-unread-count">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Popover Dropdown */}
      {isOpen && (
        <div className="stitch-notif-dropdown" id="notifications-popover">
          {/* Header */}
          <div className="stitch-notif-header">
            <div className="flex items-center gap-2">
              <span className="font-pixel text-sm text-pure-white font-bold">Notifications</span>
              {unreadCount > 0 && (
                <span className="font-retro-badge bg-arcade-crimson/20 text-arcade-crimson text-[9px] px-1.5 py-0.5 rounded">
                  {unreadCount} NEW
                </span>
              )}
            </div>

            <div className="stitch-notif-header-actions">
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="stitch-notif-text-btn font-mono"
                  onClick={onMarkAllRead}
                  title="Mark all as read"
                >
                  Mark read
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  className="stitch-notif-text-btn font-mono text-slate-gray hover:text-arcade-crimson"
                  onClick={onClearAll}
                  title="Clear all notifications"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* List */}
          <div className="stitch-notif-list custom-scrollbar">
            {notifications.length === 0 ? (
              <div className="stitch-notif-empty">
                <span className="material-symbols-outlined text-3xl text-slate-gray mb-1">notifications_off</span>
                <p className="font-pixel text-xs text-pure-white">All caught up!</p>
                <p className="font-mono text-[11px] text-slate-gray mt-1">
                  When friends follow you or log activity, notifications appear here.
                </p>
                <Link
                  to="/friends"
                  className="stitch-notif-find-btn font-pixel"
                  onClick={() => setIsOpen(false)}
                >
                  Find Friends by UID →
                </Link>
              </div>
            ) : (
              notifications.map((notif) => {
                const followingThisUser = isFollowing ? isFollowing(notif.fromUid) : false;

                return (
                  <div
                    key={notif.id}
                    className={`stitch-notif-item ${!notif.read ? 'stitch-notif-item--unread' : ''}`}
                    onClick={() => handleNotificationClick(notif)}
                  >
                    {/* User Avatar */}
                    <div className="stitch-notif-avatar-col">
                      <div className="stitch-notif-avatar">
                        {notif.fromAvatar ? (
                          <img src={notif.fromAvatar} alt={notif.fromUsername} />
                        ) : (
                          <span className="font-pixel text-xs">
                            {notif.fromUsername?.[0]?.toUpperCase() || 'U'}
                          </span>
                        )}
                      </div>
                      <span className={`stitch-notif-type-icon ${notif.type === 'follow' ? 'bg-status-playing' : 'bg-arcade-crimson'}`}>
                        <span className="material-symbols-outlined text-[10px] text-pure-white">
                          {notif.type === 'follow' ? 'person_add' : 'rate_review'}
                        </span>
                      </span>
                    </div>

                    {/* Content */}
                    <div className="stitch-notif-content">
                      <div className="stitch-notif-title-row">
                        <span className="font-pixel text-xs font-bold text-pure-white">
                          {notif.fromUsername}
                        </span>
                        <span className="font-mono text-[10px] text-slate-gray">
                          {formatTime(notif.createdAt)}
                        </span>
                      </div>
                      <p className="stitch-notif-msg font-mono text-[11px]">
                        {notif.message}
                      </p>

                      {/* Quick Follow Back action if type is follow */}
                      {notif.type === 'follow' && notif.fromUid && onFollowBack && (
                        <div className="stitch-notif-action-row" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className={`stitch-notif-follow-btn font-pixel ${followingThisUser ? 'stitch-notif-follow-btn--active' : ''}`}
                            onClick={() => onFollowBack({ uid: notif.fromUid, username: notif.fromUsername, avatar: notif.fromAvatar })}
                          >
                            <span className="material-symbols-outlined text-[12px]">
                              {followingThisUser ? 'check' : 'person_add'}
                            </span>
                            <span>{followingThisUser ? 'Following' : 'Follow Back'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Unread dot */}
                    {!notif.read && <span className="stitch-notif-dot"></span>}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="stitch-notif-footer">
            <Link
              to="/friends"
              className="stitch-notif-view-all font-pixel"
              onClick={() => setIsOpen(false)}
            >
              <span>Archivist Hub & Friends Feed</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
export default NotificationsMenu;
