import ProfileAvatar from '../components/ProfileAvatar';
import { UserPlus, PenLine, Check, ArrowRight, Bell } from 'lucide-react';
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
        aria-label="Notifications" aria-expanded={isOpen}
        id="nav-notifications-btn"
      >
        <Bell size={18} className="stitch-notif-icon" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="stitch-notif-badge" id="notif-unread-count">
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
              <span className="text-sm text-pure-white font-bold">Notifications</span>
              {unreadCount > 0 && (
                <span className="bg-accent/20 text-accent text-[9px] px-1.5 py-0.5 rounded">
                  {unreadCount} NEW
                </span>
              )}
            </div>
            <div className="stitch-notif-header-actions">
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="stitch-notif-text-btn"
                  onClick={onMarkAllRead}
                  title="Mark all as read"
                >
                  Mark read
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  className="stitch-notif-text-btn text-slate-gray hover:text-accent"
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
                <p className="text-xs text-pure-white">All caught up!</p>
                <p className="text-[11px] text-slate-gray mt-1">
                  When friends follow you or log activity, notifications appear here.
                </p>
                <Link
                  to="/friends"
                  className="stitch-notif-find-btn"
                  onClick={() => setIsOpen(false)}
                >
                  Find Friends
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
                        <ProfileAvatar uid={notif.fromUid} name={notif.fromUsername} saved={notif.fromAvatar} initialClassName="text-xs" />
                      </div>
                      <span className={`stitch-notif-type-icon ${notif.type === 'follow' ? 'bg-status-playing' : 'bg-accent'}`}>
                        {notif.type === 'follow' ? <UserPlus size={12} /> : <PenLine size={12} />}
                      </span>
                    </div>

                    {/* Content */}
                    <div className="stitch-notif-content">
                      <div className="stitch-notif-title-row">
                        <span className="text-xs font-bold text-pure-white">
                          {notif.fromUsername}
                        </span>
                        <span className="text-[10px] text-slate-gray">
                          {formatTime(notif.createdAt)}
                        </span>
                      </div>
                      <p className="stitch-notif-msg text-[11px]">
                        {notif.message}
                      </p>

                      {/* Quick Follow Back action if type is follow */}
                      {notif.type === 'follow' && notif.fromUid && onFollowBack && (
                        <div className="stitch-notif-action-row" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className={`stitch-notif-follow-btn ${followingThisUser ? 'stitch-notif-follow-btn--active' : ''}`}
                            onClick={() => onFollowBack({ uid: notif.fromUid, username: notif.fromUsername, avatar: notif.fromAvatar })}
                          >
                            {followingThisUser ? <Check size={14} /> : <UserPlus size={14} />}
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
              className="stitch-notif-view-all"
              onClick={() => setIsOpen(false)}
            >
              <span>Friends & Activity</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
export default NotificationsMenu;
